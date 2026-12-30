import { auditMockAccess } from "@/lib/server/services/ingestion/access-audit";
import { handle, type Controller } from "@/lib/server/http";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { AppError } from "@/lib/server/middleware/error.middleware";
import { MockIngestionWorker } from "@/lib/server/services/ingestion/worker";
import { mockIngestionEnabled } from "@/lib/server/services/ingestion/mock-config";

export const dynamic = "force-dynamic";
const worker = new MockIngestionWorker();
let busy = false;
let attempts: number[] = [];

function endpoint(write: boolean) {
  const controller: Controller = async (req, res) => {
    const user = (req as AuthenticatedRequest).authUser;
    if (!mockIngestionEnabled()) throw new AppError("Mock ingestion is disabled", 404);
    if (user.id === "usr-admin" || !["CEO", "Managing Director"].includes(user.role)) throw new AppError("Executive access required", 403);
    let message = "";
    if (write) {
      attempts = attempts.filter((time) => time > Date.now() - 60_000);
      if (busy || attempts.length >= 20) throw new AppError("Please retry shortly", 429);
      busy = true;
      attempts.push(Date.now());
      try {
        const { action, key, reviewId } = req.body || {};
        if (action === "preview") {
          res.status(200).json({ success: true, preview: await worker.preview(user) });
          return;
        } else if (action === "sync") {
          const id = req.body?.previewId;
          if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) throw new AppError("Preview the inbox before syncing.", 400);
          const result = await worker.scan(user, id);
          message = result.added + " new file versions queued. Candidate imports require approval.";
        } else if (action === "scan") {
          await worker.scan(user);
          message = "Sample CVs checked. Review each new profile before importing.";
        } else if (action === "approve" || action === "dismiss") {
          message = await worker.decide(user, key, reviewId, action);
        } else throw new AppError("Unknown ingestion action", 400);
      } finally {
        busy = false;
      }
    }
    res.status(200).json({ success: true, rows: await worker.queue(user), message });
  };
  const run = handle(controller, { auth: true, audit: auditMockAccess(write ? "Inbox change" : "Review queue") });
  return async (request: Request) => {
    const result = await run(request);
    result.headers.set("Cache-Control", "private, no-store");
    return result;
  };
}

export const GET = endpoint(false);
export const POST = endpoint(true);
