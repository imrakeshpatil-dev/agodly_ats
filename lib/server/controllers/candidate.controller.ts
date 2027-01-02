import { normalizeProfileClients } from "../services/client-aliases";
import { mirrorEnabled } from "../services/drive/personal-vault";
import { backupUploads, bindOriginal, restoreOriginal } from "../services/drive/cv-backup";
import { Request, Response } from "express";
import { promises as fs } from "fs";
import path from "path";

import { isPipelineStage } from "../constants/pipeline";
import { AppError } from "../middleware/error.middleware";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import { isFounderRole } from "../services/auth.service";
import { appStateStoreService } from "../services/app-state-store.service";
import { authorizationService, type AuthorizationContext } from "../services/authorization.service";
import { candidateStoreService } from "../services/candidate-store.service";
import { preventLegacySharedSubmission } from "../services/requirement-submissions";
import { attachMissingCV } from "../services/missing-cv.service";
import { candidateResumeService } from "../services/candidate-resume.service";
import { candidateDecisionAuditService } from "../services/candidate-decision-audit.service";
import { bulkUploadService } from "../services/bulk-upload.service";
import {
  addFounderReviewRequest,
  completeFounderReview,
  isFounderReviewStage
} from "../services/founder-review.service";
import {
  classifyResumeAIError,
  parseResumeWithAIResult,
  ResumeAIParseResult
} from "../services/resumeAIParser";
import { extractTextFromDOCX, extractTextFromPDF } from "../services/resumeTextExtractor";
import { getAIProvider } from "../services/ai/aiProviderFactory";
import { CandidateInput, CandidateProfileUpdate, CandidateRecord } from "../types/candidate";
import { normalizeResumeExtraction } from "../utils/resume-normalizer";
import { resolveRuntimeDataPath } from "../utils/runtime-data";

export const listPendingDuplicates = async (req: Request, res: Response): Promise<void> => {
  const context = await getAuthorizationContext(req);
  const duplicates = await bulkUploadService.listPendingDuplicates();
  const scopedDuplicates = duplicates
    .filter((group) => authorizationService.canViewCandidate(context, group.duplicateCandidate))
    .map((group) => ({
      ...group,
      matchedCandidates: group.matchedCandidates.filter((candidate) =>
        authorizationService.canViewCandidate(context, candidate)
      )
    }))
    .filter((group) => group.matchedCandidates.length > 0);

  res.status(200).json({
    success: true,
    duplicates: scopedDuplicates
  });
};

export const listCandidates = async (req: Request, res: Response): Promise<void> => {
  const statusRaw = String(req.query.status || "ACTIVE").trim().toUpperCase();
  const status = statusRaw === "DELETED" ? "DELETED" : statusRaw === "ALL" ? "ALL" : "ACTIVE";
  const query = String(req.query.q || "").trim();
  const page = parsePositiveInt(req.query.page, 1);
  const limit = parsePositiveInt(req.query.limit, 25);
  const sortBy = String(req.query.sortBy || "createdAt").trim();
  const sortDir = String(req.query.sortDir || "desc").trim().toLowerCase() === "asc" ? "asc" : "desc";
  const context = await getAuthorizationContext(req);
  const result = await candidateStoreService.listCandidatesForContext(context, {
    status,
    query,
    page,
    limit,
    sortBy,
    sortDir
  });

  res.status(200).json({
    success: true,
    data: result
  });
};

export const createCandidate = async (req: Request, res: Response): Promise<void> => {
  const body = (req.body || {}) as Record<string, unknown>;
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (authUser?.role === "Viewer") {
    throw new AppError("Viewer access is read-only and cannot create candidates", 403);
  }
  const requestedRecruiter = toOptionalString(body.recruiter);
  if (!authUser) throw new AppError("Unauthorized", 401);
  const context = await authorizationService.createContext(authUser);
  const requestedOwnerUserId = toOptionalString(body.ownerUserId) || toOptionalString(body.assignedRecruiterId);
  const ownerUserId = isFounderRole(authUser.role)
    ? requestedOwnerUserId || authUser.id
    : authorizationService.canAssignCandidateOwner(context, requestedOwnerUserId || authUser.id)
      ? requestedOwnerUserId || authUser.id
      : authUser.id;
  const recruiter = !isFounderRole(authUser.role)
    ? authUser.name || authUser.email || "Unassigned"
    : requestedRecruiter || authUser?.name || authUser?.email || "Unassigned";
  const now = new Date().toISOString();
  const requestedStage = toOptionalString(body.stage) || "Identified";
  if (!isPipelineStage(requestedStage)) {
    throw new AppError("Invalid candidate pipeline stage", 400);
  }
  await normalizeProfileClients(body.parsedData);
  if (requestedStage === "Onboarded") {
    await assertDeploymentClient(toOptionalObject(body.parsedData));
  }

  const candidateInput: CandidateInput = {
    ownerUserId,
    uploadedByUserId: authUser.id,
    assignedRecruiterId: ownerUserId,
    name: toOptionalString(body.name) || "Unknown Candidate",
    email: toOptionalString(body.email) || "",
    phone: toOptionalString(body.phone) || "",
    recruiter,
    stage: requestedStage,
    jobId: toOptionalString(body.jobId) || "",
    currentRole: toOptionalString(body.currentRole) || "",
    skills: toOptionalStringArray(body.skills) || [],
    experienceYears: toOptionalNumber(body.experienceYears) ?? null,
    profileSummary: toOptionalString(body.profileSummary) || "",
    keywords: toOptionalStringArray(body.keywords) || [],
    location: toOptionalString(body.location) || "",
    education: toOptionalString(body.education) || "",
    currentCompany: toOptionalString(body.currentCompany) || "",
    resumeUrl: toOptionalString(body.resumeUrl) || "",
    parsedData: {
      ...(toOptionalObject(body.parsedData) || {}),
      uploadedBy: authUser?.name || recruiter,
      uploadedByUserId: authUser?.id || "",
      uploadedAt: now,
      origin: toOptionalString(body.resumeUrl) ? "RESUME_UPLOAD" : "MANUAL_ENTRY"
    },
    parsingStatus: toOptionalParsingStatus(body.parsingStatus) || "COMPLETED",
    source: toOptionalString(body.source) || "Manual Entry"
  };

  if (mirrorEnabled()) {
    // Only server-side upload handlers may associate a file with a profile.
    candidateInput.resumeUrl = "";
    const data = candidateInput.parsedData || {};
    data.origin = "MANUAL_ENTRY";
    for (const field of ["originalResume","resumeVersions","originalOwnerUserId","cvChecksum"]) delete data[field];
  }
  if (!candidateInput.name.trim()) {
    throw new AppError("Candidate name is required", 400);
  }

  await checkSharedSubmissionPatch("", candidateInput.stage, candidateInput.jobId, candidateInput.parsedData);

  const matches = await candidateStoreService.findPotentialMatches(candidateInput);
  if (matches.length) {
    res.status(409).json({
      success: false,
      error: {
        message: "Potential duplicate candidate found",
        code: "DUPLICATE_CANDIDATE"
      },
      duplicates: isFounderRole(authUser.role) ? matches : []
    });
    return;
  }

  const uniqueResult = await candidateStoreService.addActiveCandidateIfUnique(candidateInput);
  if (!uniqueResult.candidate) {
    res.status(409).json({
      success: false,
      error: {
        message: "Potential duplicate candidate found",
        code: "DUPLICATE_CANDIDATE"
      },
      duplicates: isFounderRole(authUser.role) ? uniqueResult.matches : []
    });
    return;
  }
  const candidate = uniqueResult.candidate;

  res.status(201).json({
    success: true,
    candidate,
    duplicateWarning: null
  });
};

export const getCandidate = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const context = await getAuthorizationContext(req);
  const candidate = await getCandidateOrDeny(req, context, candidateId, "candidate-read");

  res.status(200).json({
    success: true,
    candidate
  });
};

export const downloadCandidateResume = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const context = await getAuthorizationContext(req);
  const candidate = await getCandidateOrDeny(req, context, candidateId, "candidate-resume");

  const resumeUrl = String(candidate.resumeUrl || "").trim();
  if (!resumeUrl) {
    throw new AppError("Original resume file is not available for this candidate", 404);
  }

  const resumesDir = path.resolve(resolveRuntimeDataPath("resumes"));
  const absolutePath = path.resolve(process.cwd(), resumeUrl);
  if (!absolutePath.startsWith(`${resumesDir}${path.sep}`) && absolutePath !== resumesDir) {
    throw new AppError("Resume path is outside the allowed storage directory", 403);
  }

  try {
    await fs.access(absolutePath);
  } catch {
    const recovered = await restoreOriginal(candidate.id,path.basename(absolutePath));
    if (recovered) {
      res.setHeader("Cache-Control","private, no-store");
      res.setHeader("Content-Type","application/octet-stream");
      res.setHeader("X-Content-Type-Options","nosniff");
      res.setHeader("Content-Disposition","attachment; filename*=UTF-8''" + encodeURIComponent(getOriginalResumeFileName(candidate)).replace(/'/g,"%27"));
      res.send(recovered);
      return;
    }
    throw new AppError("Stored resume file was not found", 404);
  }

  res.download(absolutePath, getOriginalResumeFileName(candidate));
};

export const attachCandidateResume = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  const file = req.file as Express.Multer.File | undefined;
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (!candidateId) throw new AppError("Candidate id is required", 400);
  if (!file) throw new AppError("CV file is required", 400);
  if (!authUser) throw new AppError("Unauthorized", 401);

  if (req.body?.missingOnly === "true") {
    const attachment = await attachMissingCV(authUser, candidateId, file);
    res.status(200).json({ success: true, attachment });
    return;
  }

  const context = await getAuthorizationContext(req);
  const candidate = await getCandidateOrDeny(req, context, candidateId, "candidate-resume-upload");
  await assertCanMutateCandidate(req, candidate);

  await backupUploads(authUser,[file],"profile",undefined,candidate.id);
  const patch = await candidateResumeService.storeAndBuildPatch(candidate, file, {
    id: authUser.id,
    name: authUser.name,
    email: authUser.email
  });
  if (patch.resumeUrl) await bindOriginal(candidate.id,path.basename(patch.resumeUrl),file.buffer);
  const updated = await candidateStoreService.updateCandidateProfile(candidateId, patch);

  res.status(200).json({ success: true, candidate: updated });
};

export const mergeDuplicate = async (req: Request, res: Response): Promise<void> => {
  const { primaryCandidateId, duplicateCandidateId } = req.body as {
    primaryCandidateId?: string;
    duplicateCandidateId?: string;
  };

  if (!primaryCandidateId || !duplicateCandidateId) {
    throw new AppError("primaryCandidateId and duplicateCandidateId are required", 400);
  }

  const context = await getAuthorizationContext(req);
  const primaryCandidate = await getCandidateOrDeny(req, context, primaryCandidateId, "candidate-merge");
  const duplicateCandidate = await getCandidateOrDeny(req, context, duplicateCandidateId, "candidate-merge");
  await assertCanMutateCandidate(req, primaryCandidate);
  await assertCanMutateCandidate(req, duplicateCandidate);

  const mergedCandidate = await bulkUploadService.mergeDuplicate(primaryCandidateId, duplicateCandidateId);

  res.status(200).json({
    success: true,
    mergedCandidate
  });
};

export const ignoreDuplicate = async (req: Request, res: Response): Promise<void> => {
  const duplicateCandidateId = String(req.params.id || "").trim();
  if (!duplicateCandidateId) {
    throw new AppError("Duplicate candidate id is required", 400);
  }

  const context = await getAuthorizationContext(req);
  const duplicateCandidate = await getCandidateOrDeny(req, context, duplicateCandidateId, "candidate-duplicate-ignore");
  await assertCanMutateCandidate(req, duplicateCandidate);

  const ignoredCandidate = await bulkUploadService.ignoreDuplicate(duplicateCandidateId);

  res.status(200).json({
    success: true,
    ignoredCandidate
  });
};

export const updateCandidateProfile = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const body = (req.body || {}) as Record<string, unknown>;

  const patch: CandidateProfileUpdate = {
    ownerUserId: toOptionalNullableString(body.ownerUserId),
    assignedRecruiterId: toOptionalNullableString(body.assignedRecruiterId),
    name: toOptionalString(body.name),
    email: toOptionalString(body.email),
    phone: toOptionalString(body.phone),
    recruiter: toOptionalString(body.recruiter),
    stage: toOptionalString(body.stage),
    jobId: toOptionalString(body.jobId),
    currentRole: toOptionalString(body.currentRole),
    skills: toOptionalStringArray(body.skills),
    experienceYears: toOptionalNumber(body.experienceYears),
    profileSummary: toOptionalString(body.profileSummary),
    keywords: toOptionalStringArray(body.keywords),
    location: toOptionalString(body.location),
    education: toOptionalString(body.education),
    currentCompany: toOptionalString(body.currentCompany),
    resumeUrl: toOptionalString(body.resumeUrl),
    parsedData: toOptionalObject(body.parsedData),
    parsingStatus: toOptionalParsingStatus(body.parsingStatus),
    source: toOptionalString(body.source)
  };

  Object.keys(patch).forEach((key) => {
    const typedKey = key as keyof CandidateProfileUpdate;
    if (patch[typedKey] === undefined) {
      delete patch[typedKey];
    }
  });

  if (!Object.keys(patch).length) {
    throw new AppError("At least one profile field is required", 400);
  }

  const accessContext = await getAuthorizationContext(req);
  const existingCandidate = await getCandidateOrDeny(req, accessContext, candidateId, "candidate-update");
  const context = await assertCanMutateCandidate(req, existingCandidate);
  if (patch.stage !== undefined && !isPipelineStage(patch.stage)) {
    throw new AppError("Invalid candidate pipeline stage", 400);
  }
  await normalizeProfileClients(patch.parsedData);
  if (patch.stage === "Onboarded" && patch.stage !== existingCandidate.stage) {
    await assertDeploymentClient(patch.parsedData ?? existingCandidate.parsedData);
  }
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (mirrorEnabled()) {
    delete patch.resumeUrl;
    if (patch.parsedData) {
      for (const field of ["originalResume","resumeVersions","originalOwnerUserId","cvChecksum"]) {
        delete patch.parsedData[field];
        if (existingCandidate.parsedData?.[field] !== undefined) patch.parsedData[field] = existingCandidate.parsedData[field];
      }
    }
  }
  if (mirrorEnabled() && authUser && existingCandidate.parsedData?.originalOwnerUserId) {
    const meta = existingCandidate.parsedData;
    if (patch.ownerUserId !== undefined && patch.ownerUserId !== existingCandidate.ownerUserId) {
      throw new AppError("Sourcing ownership is permanent. Change the assignment instead.", 409);
    }
    delete patch.resumeUrl;
    const updated = { ...meta, ...patch.parsedData };
    for (const field of ["originalOwnerUserId","originalResume","resumeText","resumeVersions","sourcingEvents","cvChecksum","assignmentHistory","fieldEvidence","legacySource"]) {
      updated[field] = meta[field];
    }
    const at = new Date().toISOString();
    if (patch.assignedRecruiterId !== undefined && patch.assignedRecruiterId !== existingCandidate.assignedRecruiterId) {
      updated.assignmentHistory = [...(Array.isArray(meta.assignmentHistory) ? meta.assignmentHistory : []),
        { by:authUser.id, from:existingCandidate.assignedRecruiterId, to:patch.assignedRecruiterId, at }];
    }
    const evidence = { ...meta.fieldEvidence as Record<string,unknown> };
    for (const field of ["name","email","phone","skills","experienceYears","currentRole","location","education","currentCompany"] as const) {
      if (patch[field] !== undefined && JSON.stringify(patch[field]) !== JSON.stringify(existingCandidate[field])) {
        evidence[field] = { by:authUser.id, source:"Recruiter", verified:true, value:patch[field], at };
      }
    }
    patch.parsedData = { ...updated, fieldEvidence:evidence };
  }
  const targetOwnerId = patch.assignedRecruiterId ?? patch.ownerUserId;
  const changesOwnership =
    (patch.ownerUserId !== undefined && normalizeIdentity(patch.ownerUserId) !== normalizeIdentity(existingCandidate.ownerUserId)) ||
    (patch.assignedRecruiterId !== undefined && normalizeIdentity(patch.assignedRecruiterId) !== normalizeIdentity(existingCandidate.assignedRecruiterId)) ||
    (patch.recruiter !== undefined && normalizeIdentity(patch.recruiter) !== normalizeIdentity(existingCandidate.recruiter));
  if (changesOwnership && authUser?.role === "Recruiter") {
    await denyCandidateAccess(req, existingCandidate, "candidate-ownership-change");
  }
  if (changesOwnership && !authorizationService.canAssignCandidateOwner(context, targetOwnerId || existingCandidate.ownerUserId)) {
    await denyCandidateAccess(req, existingCandidate, "candidate-ownership-change");
  }
  if (changesOwnership && authUser) {
    void authorizationService.logSecurityEvent({
      userId: authUser.id,
      endpoint: requestEndpoint(req),
      entityType: "candidate-ownership-change",
      entityId: existingCandidate.id
    });
  }

  if (
    patch.stage !== undefined &&
    patch.stage !== existingCandidate.stage &&
    isFounderReviewStage(patch.stage) &&
    authUser
  ) {
    patch.parsedData = addFounderReviewRequest(patch.parsedData ?? existingCandidate.parsedData, {
      candidateId: existingCandidate.id,
      stage: patch.stage,
      previousStage: existingCandidate.stage,
      actor: authUser
    });
  }

  const previouslySubmitted = new Set(getSubmissionJobIds(existingCandidate.parsedData));
  const nextStage = patch.stage || existingCandidate.stage;
  const nextJob = patch.jobId ?? existingCandidate.jobId;
  const linkedStageJob = REQUIREMENT_SUBMISSION_STAGES.has(nextStage) &&
    (nextStage !== existingCandidate.stage || nextJob !== existingCandidate.jobId) ? nextJob : undefined;
  const changedSubmissionJobs = getSubmissionJobIds(patch.parsedData).filter(id => !previouslySubmitted.has(id));
  if (linkedStageJob) changedSubmissionJobs.push(linkedStageJob);
  await preventLegacySharedSubmission(candidateId, changedSubmissionJobs, nextStage === "Submitted" ? linkedStageJob : undefined);

  const candidate = await candidateStoreService.updateCandidateProfile(candidateId, patch);
  if (authUser) {
    await candidateDecisionAuditService.recordCandidateUpdate({
      existing: existingCandidate,
      updated: candidate,
      patch,
      actor: authUser
    });
  }

  res.status(200).json({
    success: true,
    candidate
  });
};

export const listCandidateDecisionTimeline = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) throw new AppError("Candidate id is required", 400);

  const context = await getAuthorizationContext(req);
  await getCandidateOrDeny(req, context, candidateId, "candidate-decision-timeline");
  const events = await candidateDecisionAuditService.listForCandidate(candidateId);

  res.status(200).json({ success: true, data: { events } });
};

export const submitFounderCandidateReview = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  const reviewId = String(req.body?.reviewId || "").trim();
  const rating = Number(req.body?.rating);
  const notes = String(req.body?.notes || "").trim();
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;

  if (!candidateId || !reviewId) throw new AppError("Candidate id and review id are required", 400);
  if (!authUser) throw new AppError("Unauthorized", 401);
  if (authUser.role !== "CEO" && authUser.role !== "Managing Director") {
    throw new AppError("Only the CEO or Managing Director can rate submitted candidates", 403);
  }
  if (!Number.isFinite(rating) || rating < 1 || rating > 10) {
    throw new AppError("Candidate rating must be between 1 and 10", 400);
  }

  const context = await authorizationService.createContext(authUser);
  const candidate = await getCandidateOrDeny(req, context, candidateId, "candidate-founder-review");
  const completed = completeFounderReview(candidate.parsedData, {
    reviewId,
    rating,
    notes,
    actor: authUser
  });
  if (!completed.review) {
    throw new AppError("Pending founder review was not found or was already completed", 409);
  }

  const updated = await candidateStoreService.updateCandidateProfile(candidate.id, {
    parsedData: completed.parsedData
  });
  await candidateDecisionAuditService.recordFounderReview({
    candidate: updated,
    actor: authUser,
    rating,
    notes,
    reviewId
  });

  res.status(200).json({
    success: true,
    candidate: updated,
    review: completed.review
  });
};

export const softDeleteCandidate = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const confirmationToken = String(req.body?.confirmationToken || "").trim().toUpperCase();
  if (confirmationToken !== "DELETE") {
    throw new AppError('confirmationToken must be "DELETE"', 400);
  }

  const context = await getAuthorizationContext(req);
  const existingCandidate = await getCandidateOrDeny(req, context, candidateId, "candidate-delete");
  await assertCanMutateCandidate(req, existingCandidate);

  const candidate = await candidateStoreService.softDeleteCandidate(candidateId);

  res.status(200).json({
    success: true,
    candidate
  });
};

export const restoreCandidate = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const context = await getAuthorizationContext(req);
  const existingCandidate = await getCandidateOrDeny(req, context, candidateId, "candidate-restore");
  await assertCanMutateCandidate(req, existingCandidate);

  const candidate = await candidateStoreService.restoreCandidate(candidateId);

  res.status(200).json({
    success: true,
    candidate
  });
};

export const permanentlyDeleteCandidate = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (!authUser || !["CEO", "Managing Director"].includes(authUser.role)) {
    throw new AppError("Only the CEO or Managing Director can permanently erase candidate data", 403);
  }

  const context = await getAuthorizationContext(req);
  const existingCandidate = await getCandidateOrDeny(req, context, candidateId, "candidate-permanent-delete");
  await assertCanMutateCandidate(req, existingCandidate);

  if (existingCandidate.status !== "DELETED") {
    throw new AppError("Move the candidate to Deleted Candidates before permanently erasing it", 400);
  }

  const confirmationName = String(req.body?.confirmationName || "").trim();
  if (confirmationName !== existingCandidate.name) {
    throw new AppError("Type the exact candidate name to confirm permanent erasure", 400);
  }

  const references = await appStateStoreService.removeCandidateReferences(candidateId);
  const auditEvents = await candidateDecisionAuditService.permanentlyDeleteForCandidate(candidateId);
  const resumeFiles = await candidateResumeService.permanentlyDeleteCandidateFiles(existingCandidate);
  await candidateStoreService.permanentlyDeleteCandidate(candidateId);

  res.status(200).json({
    success: true,
    removed: { ...references, auditEvents, resumeFiles }
  });
};

export const reparseCandidateWithAI = async (req: Request, res: Response): Promise<void> => {
  const candidateId = String(req.params.id || "").trim();
  if (!candidateId) {
    throw new AppError("Candidate id is required", 400);
  }

  const context = await getAuthorizationContext(req);
  const candidate = await getCandidateOrDeny(req, context, candidateId, "candidate-ai-reparse");
  await assertCanMutateCandidate(req, candidate);

  const resumeText = await resolveCandidateResumeText(candidate);
  if (!resumeText) {
    throw new AppError(
      "No resume text found for this candidate. Re-upload CV while backend is connected, then retry AI re-parse.",
      400
    );
  }

  const result = await parseResumeWithAIResult(resumeText, getAIProvider("complex"));
  const patch = buildPatchFromAiResult(result, candidate, resumeText);
  const updated = await candidateStoreService.updateCandidateProfile(candidateId, patch);

  res.status(200).json({
    success: true,
    candidate: updated
  });
};

export const reparseCandidatesBatchWithAI = async (req: Request, res: Response): Promise<void> => {
  const candidateIds = Array.isArray(req.body?.candidateIds)
    ? req.body.candidateIds.map((item: unknown) => String(item || "").trim()).filter(Boolean)
    : [];
  const onlyFailed = Boolean(req.body?.onlyFailed);
  const limit = Math.min(Math.max(parsePositiveInt(req.body?.limit, 25), 1), 200);
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;

  if (!authUser) throw new AppError("Unauthorized", 401);
  const context = await authorizationService.createContext(authUser);
  const accessible = (await candidateStoreService.getCandidatesForContext(context)).filter((candidate) =>
    authorizationService.canEditCandidate(context, candidate)
  );
  const pool = candidateIds.length
    ? accessible.filter((candidate) => candidateIds.includes(candidate.id))
    : accessible.filter((candidate) => (onlyFailed ? candidate.parsingStatus === "FAILED" : candidate.status === "ACTIVE"));

  const target = pool.slice(0, limit);
  const results: Array<Record<string, unknown>> = [];
  let successCount = 0;
  let failedCount = 0;

  for (const candidate of target) {
    try {
      const resumeText = await resolveCandidateResumeText(candidate);
      if (!resumeText) {
        results.push({
          candidateId: candidate.id,
          name: candidate.name,
          status: "skipped",
          reason: "No resume text available"
        });
        continue;
      }

      const result = await parseResumeWithAIResult(resumeText, getAIProvider("complex"));
      const patch = buildPatchFromAiResult(result, candidate, resumeText);
      const updated = await candidateStoreService.updateCandidateProfile(candidate.id, patch);
      successCount += 1;
      results.push({
        candidateId: candidate.id,
        name: candidate.name,
        status: "updated",
        parsingStatus: updated.parsingStatus
      });
    } catch (error) {
      failedCount += 1;
      results.push({
        candidateId: candidate.id,
        name: candidate.name,
        status: "failed",
        reason: classifyResumeAIError(error)
      });
    }
  }

  res.status(200).json({
    success: true,
    summary: {
      requested: target.length,
      updated: successCount,
      failed: failedCount
    },
    results
  });
};

const toOptionalString = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  return String(value);
};

const toOptionalNullableString = (value: unknown): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || String(value).trim() === "") return null;
  return String(value).trim();
};

const normalizeIdentity = (value: unknown): string => String(value || "").trim().toLowerCase();

const toOptionalStringArray = (value: unknown): string[] | undefined => {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter((item) => item.trim().length > 0);
  }
  return String(value)
    .split(/[|,;/]+/g)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
};

const toOptionalNumber = (value: unknown): number | null | undefined => {
  if (value === undefined || value === null) return undefined;
  const raw = String(value).trim();
  if (!raw) return null;

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new AppError("experienceYears must be a valid number", 400);
  }
  return parsed;
};

const toOptionalObject = (value: unknown): Record<string, unknown> | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new AppError("parsedData must be a JSON object", 400);
  }
  return value as Record<string, unknown>;
};

const assertDeploymentClient = async (parsedData: Record<string, unknown> | null | undefined): Promise<void> => {
  const deployment = parsedData?.deployment;
  const clientId = deployment && typeof deployment === "object" && !Array.isArray(deployment)
    ? String((deployment as Record<string, unknown>).clientId || "").trim()
    : "";

  if (!clientId) {
    throw new AppError("A deployment client is required before onboarding a candidate", 400);
  }

  const clients = await appStateStoreService.getClients();
  if (!clients.some((client) => String(client.id || "").trim() === clientId)) {
    throw new AppError("The deployment client must be an active organisation client", 400);
  }
};

const toOptionalParsingStatus = (value: unknown): "PENDING" | "COMPLETED" | "FAILED" | undefined => {
  if (value === undefined || value === null) return undefined;
  const normalized = String(value).trim().toUpperCase();
  if (normalized === "PENDING" || normalized === "COMPLETED" || normalized === "FAILED") {
    return normalized;
  }
  throw new AppError("parsingStatus must be one of PENDING, COMPLETED, FAILED", 400);
};

function getSubmissionJobIds(data: Record<string, unknown> | null | undefined): string[] {
  const records = data?.submissions;
  if (!Array.isArray(records)) return [];
  return records.map(record => typeof record?.jobId === "string" ? record.jobId.trim() : "").filter(Boolean);
}

const REQUIREMENT_SUBMISSION_STAGES = new Set(["Submitted", "Client Review", "Interview", "Offer", "Onboarded"]);

async function checkSharedSubmissionPatch(
  candidateId: string, stage: string, jobId: string, data: Record<string, unknown> | null | undefined
) {
  const jobs = getSubmissionJobIds(data);
  if (jobId && REQUIREMENT_SUBMISSION_STAGES.has(stage)) jobs.push(jobId);
  await preventLegacySharedSubmission(candidateId, jobs, stage === "Submitted" ? jobId : undefined);
}

const getOriginalResumeFileName = (candidate: CandidateRecord): string => {
  const parsedData = candidate.parsedData || {};
  const originalResume = parsedData.originalResume;
  if (originalResume && typeof originalResume === "object" && !Array.isArray(originalResume)) {
    const fileName = String((originalResume as Record<string, unknown>).fileName || "").trim();
    if (fileName) return fileName;
  }

  return path.basename(String(candidate.resumeUrl || "resume"));
};

const parsePositiveInt = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
};

const getAuthorizationContext = async (req: Request): Promise<AuthorizationContext> => {
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (!authUser) throw new AppError("Unauthorized", 401);
  return authorizationService.createContext(authUser);
};

const assertCanMutateCandidate = async (
  req: Request,
  candidate: CandidateRecord
): Promise<AuthorizationContext> => {
  const context = await getAuthorizationContext(req);
  if (authorizationService.canEditCandidate(context, candidate)) return context;
  return denyCandidateAccess(req, candidate, "candidate-edit");
};

const denyCandidateAccess = async (
  req: Request,
  candidate: CandidateRecord,
  entityType: string
): Promise<never> => {
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (authUser) {
    await authorizationService.logUnauthorizedAccess({
      userId: authUser.id,
      endpoint: requestEndpoint(req),
      entityType,
      entityId: candidate.id
    });
  }
  throw new AppError("You do not have access to this candidate", 403);
};

const getCandidateOrDeny = async (
  req: Request,
  context: AuthorizationContext,
  candidateId: string,
  entityType: string
): Promise<CandidateRecord> => {
  const candidate = await candidateStoreService.getCandidateForContext(context, candidateId);
  if (!candidate) return denyCandidateLookup(req, candidateId, entityType);
  return candidate;
};

const denyCandidateLookup = async (
  req: Request,
  candidateId: string,
  entityType: string
): Promise<never> => {
  const authUser = (req as Partial<AuthenticatedRequest>).authUser;
  if (authUser) {
    await authorizationService.logUnauthorizedAccess({
      userId: authUser.id,
      endpoint: requestEndpoint(req),
      entityType,
      entityId: candidateId
    });
  }
  throw new AppError("Candidate not found", 404);
};

const requestEndpoint = (req: Request): string =>
  String((req as Request & { originalUrl?: string; path?: string }).originalUrl ||
    (req as Request & { path?: string }).path ||
    "candidate-api");

const resolveCandidateResumeText = async (candidate: CandidateRecord): Promise<string> => {
  const parsedData = candidate.parsedData || {};
  const parsedText = getFirstNonEmptyString([
    parsedData.resumeText,
    parsedData.resumeTextFull,
    parsedData.rawResumeText,
    parsedData.text
  ]);
  if (parsedText) return parsedText.slice(0, 40000);

  const resumeUrl = String(candidate.resumeUrl || "").trim();
  if (!resumeUrl) return "";

  const absolutePath = path.resolve(process.cwd(), resumeUrl);
  const extension = path.extname(absolutePath).toLowerCase();

  if (extension === ".pdf") {
    return extractTextFromPDF(absolutePath);
  }

  if (extension === ".docx") {
    return extractTextFromDOCX(absolutePath);
  }

  return "";
};

const getFirstNonEmptyString = (values: unknown[]): string => {
  for (const value of values) {
    const candidate = String(value || "").trim();
    if (candidate) return candidate;
  }
  return "";
};

const buildPatchFromAiResult = (
  result: ResumeAIParseResult,
  existing: CandidateRecord,
  resumeText: string
): CandidateProfileUpdate => {
  const parsed = result.data;
  const normalized = normalizeResumeExtraction(parsed, resumeText);
  return {
    name: normalized.fullName || existing.name,
    email: normalized.email || existing.email,
    phone: normalized.phone || existing.phone,
    location: normalized.location || existing.location,
    currentRole: normalized.currentRole || existing.currentRole,
    currentCompany: normalized.currentCompany || existing.currentCompany,
    skills: normalized.skills.length ? normalized.skills : existing.skills,
    experienceYears: normalized.totalExperienceYears ?? existing.experienceYears,
    education: normalized.education.length ? normalized.education.join(" | ") : existing.education,
    profileSummary: normalized.profileSummary || existing.profileSummary,
    keywords: normalized.keywords.length ? normalized.keywords : existing.keywords,
    parsingStatus: "COMPLETED",
    parsedData: {
      ...(existing.parsedData || {}),
      parser: "AI_REPARSE",
      ...result.metadata,
      reparsedAt: new Date().toISOString(),
      resumeText: resumeText.slice(0, 40000),
      resumeExtraction: {
        ...normalized,
        parser: "AI_REPARSE",
        ...result.metadata,
        status: "COMPLETED",
        parsedAt: new Date().toISOString()
      }
    }
  };
};
