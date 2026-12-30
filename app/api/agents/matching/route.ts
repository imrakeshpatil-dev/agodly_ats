import { auditMockAccess } from "@/lib/server/services/ingestion/access-audit";
import { randomUUID } from "node:crypto";
import { handle, type Controller } from "@/lib/server/http";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { AppError } from "@/lib/server/middleware/error.middleware";
import { mockIngestionEnabled } from "@/lib/server/services/ingestion/mock-config";
import { authorizationService } from "@/lib/server/services/authorization.service";
import { candidateStoreService } from "@/lib/server/services/candidate-store.service";
import { cvParserService } from "@/lib/server/services/cv-parser.service";
import { prisma } from "@/lib/server/services/prisma.service";
import { parseRequirements } from "@/lib/server/services/matching/requirements";
import { screenCandidates } from "@/lib/server/services/matching/screen";

export const dynamic = "force-dynamic";

const search: Controller = async (req, res) => {
  if (!mockIngestionEnabled()) throw new AppError("Local matching is disabled", 404);
  const user = (req as AuthenticatedRequest).authUser;
  const marker = await prisma.runtimeState.findUnique({ where: { key: "mock-ingestion:sandbox" } });
  const state = await prisma.runtimeState.findUnique({ where: { key: "app-state" } });
  const users = (state?.value as { users?: Record<string, unknown>[] })?.users || [];
  if (marker?.value !== "synthetic-only-v1" || user.id === "usr-admin" ||
    !["CEO", "Managing Director", "Recruiter", "TA Manager"].includes(user.role) ||
    !users.some(u => u.id === user.id && u.email === user.email && u.role === user.role && u.status === "Active")) {
    throw new AppError("Active demo account required", 403);
  }
  const audit = async (action: string, count: number) => prisma.runtimeState.create({ data: {
    key: "mock-matching:audit:" + randomUUID(),
    value: { action, userId: user.id, count, at: new Date().toISOString() }
  } });
  const context = authorizationService.contextFromUsers(user, users);
  const canSeeRate = authorizationService.canViewRevenue(context);
  let query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (req.file) {
    const { buffer, originalname } = req.file;
    const ext = originalname.split(".").pop()?.toLowerCase();
    if (!buffer.length || buffer.length > 1024 * 1024 || !["pdf", "docx", "txt"].includes(ext || "")) {
      throw new AppError("Use a PDF, DOCX or TXT job description up to 1 MB.", 400);
    }
    try {
      const text = ext === "txt" ? buffer.toString("utf8") :
        await cvParserService.readLocalDocument(buffer, ext === "pdf" ? "pdf" : "docx");
      if (typeof text !== "string" || !text.trim() || text.includes("\0") || text.length > 12000) throw new Error();
      query = text.trim();
    } catch { throw new AppError("Could not read this JD. Paste the text instead.", 400); }
    await audit("Read sample JD", 1);
    res.status(200).json({ success: true, query });
    return;
  }
  const requirements = parseRequirements(query, String(req.body?.rubric ?? "standard"), canSeeRate);
  const records = await candidateStoreService.getActiveCandidatesForContext(context);
  if (canSeeRate) {
    const stored = await prisma.runtimeState.findUnique({ where: { key: "mock-matching:rates" } });
    const rates = stored?.value as Record<string, number> | undefined;
    for (const row of records) {
      const contractRate = rates?.[row.id];
      if (typeof contractRate !== "number") continue;
      row.parsedData = { ...row.parsedData, terms: { ...(row.parsedData?.terms as object), contractRate } };
    }
  }
  const result = screenCandidates(records, requirements, canSeeRate);
  await audit("Search CVs", result.matches.length);
  res.status(200).json({ success: true, ...result });
};

const run = handle(search, { auth: true, audit: auditMockAccess("CV matching") });
export async function POST(request: Request) {
  const response = await run(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
