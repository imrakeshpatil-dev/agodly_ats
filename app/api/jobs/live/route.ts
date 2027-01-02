import { createHash } from "node:crypto";
import { authenticateRequest, errorResponse } from "@/lib/server/http";
import { authorizationService } from "@/lib/server/services/authorization.service";
import { prisma } from "@/lib/server/services/prisma.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let session;
  try {
    session = await authenticateRequest(request);
  } catch (error) {
    return errorResponse(error);
  }
  if (!session) return new Response(null, { status: 401 });
  let context = await authorizationService.currentRequirementContext(session.user);
  if (!context.activeRecruitmentMember && !context.activeRequirementManager) {
    return new Response(null, { status: 403 });
  }

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop = (_close = true) => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let stopped = false;
      let lastRevision: string | undefined;
      let ticks = 0;
      stop = (close = true) => {
        if (stopped) return;
        stopped = true;
        if (timer) clearTimeout(timer);
        request.signal.removeEventListener("abort", abort);
        if (close) controller.close();
      };
      const publish = async () => {
        if (stopped) return;
        try {
          if (ticks > 0) {
            // Stop an open stream before publishing another revision after a role change.
            const current = await authenticateRequest(request);
            if (current && ticks % 5 === 0) context = await authorizationService.currentRequirementContext(current.user);
            if (!current || (!context.activeRecruitmentMember && !context.activeRequirementManager)) {
              if (!stopped) controller.enqueue(encoder.encode("event: access\ndata: revoked\n\n"));
              stop();
              return;
            }
          }
          const rows = await prisma.job.findMany({
            where: {
              visibilityScope: "RECRUITMENT_TEAM",
              ...(context.activeRequirementManager ? {} : {
                OR: [{ approvedAt: { not: null }, status: { not: "DRAFT" } }, { createdByUserId: session.user.id }]
              })
            },
            select: { id: true, updatedAt: true, status: true },
            orderBy: { id: "asc" }
          });
          const ledger = await prisma.requirementSubmission.aggregate({
            where: { submittedByUserId: session.user.id },
            _count: true, _max: { submittedAt: true }
          });
          const revision = createHash("sha256").update(JSON.stringify([rows, ledger])).digest("hex");
          if (stopped) return;
          if (revision !== lastRevision) {
            lastRevision = revision;
            controller.enqueue(encoder.encode("event: requirements\ndata: " + revision + "\n\n"));
          } else if (ticks % 5 === 0) {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
          }
          ticks += 1;
          if (ticks >= 30) stop(); // Bound connection lifetime even if the browser disappears.
          else timer = setTimeout(() => void publish(), 2000);
        } catch {
          stop();
        }
      };
      function abort() { stop(); }
      request.signal.addEventListener("abort", abort, { once: true });
      if (request.signal.aborted) stop();
      else void publish();
    },
    cancel() { stop(false); }
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no"
  } });
}
