import { handle } from "@/lib/server/http";
import { AppError } from "@/lib/server/middleware/error.middleware";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { authorizationService } from "@/lib/server/services/authorization.service";
import { prisma } from "@/lib/server/services/prisma.service";

const source = handle(async (req, res) => {
  const { authUser } = req as AuthenticatedRequest;
  const context = await authorizationService.currentRequirementContext(authUser);
  if (!context.activeRequirementManager) throw new AppError("Management access is required", 403);
  const rows = await prisma.requirementEmailSource.findMany({
    where: { jobId: req.params.id },
    orderBy: { createdAt: "asc" },
    take: 12,
    select: { mailbox: true, folder: true, sender: true, subject: true, messageId: true, receivedAt: true, status: true }
  });
  res.status(200).json({ success: true, sources: rows });
}, { auth: true });

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const response = await source(request, context);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
