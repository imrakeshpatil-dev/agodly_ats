import { handle } from "@/lib/server/http";
import { AppError } from "@/lib/server/middleware/error.middleware";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { authorizationService } from "@/lib/server/services/authorization.service";
import { sheetsEnabled } from "@/lib/server/services/requirement-intake/sheet-reader";
import { sheetReport, syncSheet, acknowledgeSheet } from "@/lib/server/services/requirement-intake/sheet-sync";

const route = (write: boolean) => handle(async (req, res) => {
  const { authUser } = req as AuthenticatedRequest;
  const context = await authorizationService.currentRequirementContext(authUser);
  if (!context.activeRequirementManager) throw new AppError("Management access required",403);
  if (!sheetsEnabled()) throw new AppError("Google Sheets intake disabled",409);
  if (write) {
    if (req.body?.action === "sync") await syncSheet();
    else if (req.body?.action === "review" || req.body?.action === "apply-jd") await acknowledgeSheet(authUser,req.body);
    else throw new AppError("Choose a valid action",400);
  }
  res.status(200).json({ success: true, ...await sheetReport() });
},{ auth: true });

async function respond(request: Request) {
  const response = await route(request.method === "POST")(request);
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export { respond as GET, respond as POST };
