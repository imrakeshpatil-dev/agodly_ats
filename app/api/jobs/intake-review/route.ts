import { handle } from "@/lib/server/http";
import { AppError } from "@/lib/server/middleware/error.middleware";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { authorizationService } from "@/lib/server/services/authorization.service";
import { prisma } from "@/lib/server/services/prisma.service";

const list = handle(async (req, res) => {
  const { authUser } = req as AuthenticatedRequest;
  const context = await authorizationService.currentRequirementContext(authUser);
  if (!context.activeRequirementManager) throw new AppError("Management access is required", 403);
  const [total, messages] = await Promise.all([
    prisma.requirementEmailSource.count({ where: { status: "REVIEW" } }),
    prisma.requirementEmailSource.findMany({
      where: { status: "REVIEW" },
      take: 30,
      orderBy: { receivedAt: "desc" },
      select: { sender: true, subject: true, mailbox: true, folder: true, receivedAt: true, reason: true, messageId: true }
    })
  ]);
  res.status(200).json({ success: true, total, messages });
}, { auth: true });

export async function GET(request: Request) {
  const response = await list(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
