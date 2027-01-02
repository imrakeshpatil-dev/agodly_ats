import { handle } from "@/lib/server/http";
import { AppError } from "@/lib/server/middleware/error.middleware";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { recordRequirementSubmission } from "@/lib/server/services/requirement-submissions";

export const POST = handle(async (req, res) => {
  const candidateId = typeof req.body?.candidateId === "string" ? req.body.candidateId.trim() : "";
  if (!candidateId || candidateId.length > 150) throw new AppError("Choose a candidate", 400);
  const submission = await recordRequirementSubmission((req as AuthenticatedRequest).authUser, req.params.id, candidateId);
  res.status(201).json({ success: true, submission });
}, { auth: true });
