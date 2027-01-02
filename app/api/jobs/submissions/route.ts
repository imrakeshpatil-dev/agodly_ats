import { handle } from "@/lib/server/http";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { listRequirementSubmissions } from "@/lib/server/services/requirement-submissions";

const list = handle(async (req, res) => {
  const submissions = await listRequirementSubmissions((req as AuthenticatedRequest).authUser);
  res.status(200).json({ success: true, submissions });
}, { auth: true });

export async function GET(request: Request) {
  const response = await list(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
