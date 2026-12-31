import { handle } from "@/lib/server/http";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { listMissingCVs } from "@/lib/server/services/missing-cv.service";

const getQueue = handle(async (req, res) => {
  const candidates = await listMissingCVs((req as AuthenticatedRequest).authUser);
  res.status(200).json({ success: true, candidates });
}, { auth: true });

export async function GET(request: Request) {
  const response = await getQueue(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
