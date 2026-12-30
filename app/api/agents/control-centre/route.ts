import { auditMockAccess } from "@/lib/server/services/ingestion/access-audit";
import { handle } from "@/lib/server/http";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { AppError } from "@/lib/server/middleware/error.middleware";
import { mockIngestionEnabled } from "@/lib/server/services/ingestion/mock-config";
import { controlCentre } from "@/lib/server/services/ingestion/control-centre";

export const dynamic = "force-dynamic";

const run = handle(async (req, res) => {
  const user = (req as AuthenticatedRequest).authUser;
  if (!mockIngestionEnabled()) throw new AppError("Local control centre is disabled", 404);
  if (user.id === "usr-admin" || !["CEO", "Managing Director"].includes(user.role)) {
    throw new AppError("Executive access required", 403);
  }
  res.status(200).json({ success: true, data: await controlCentre(user) });
}, { auth: true, audit: auditMockAccess("Control centre") });

export async function GET(request: Request) {
  const response = await run(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
