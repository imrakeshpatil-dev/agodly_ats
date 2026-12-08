import assert from "node:assert/strict";
import { test } from "node:test";
import { answerCandidateMatchQuestion, buildResumeEvidence, rerankWithConfiguredProviderForJobMatch } from "../lib/server/services/aiTools";
import type { AIProvider, AIStructuredRequest } from "../lib/server/services/ai/aiProvider";
import type { AuthorizationContext } from "../lib/server/services/authorization.service";
import type { CandidateRecord } from "../lib/server/types/candidate";

test("matching provides the full bounded CV when it fits", () => {
  const text = "Senior engineer. Led the migration from legacy Oracle to a cloud data platform.";
  const evidence = buildResumeEvidence({}, text, ["oracle"]);
  assert.equal(evidence.source, "CV verified");
  assert.deepEqual(evidence.excerpts, [text]);
});

test("long CV evidence includes project context found beyond the opening text", () => {
  const text = `${"Introductory experience ".repeat(300)} Led a Kubernetes migration for a banking client.`;
  const evidence = buildResumeEvidence({}, text, ["kubernetes"]);
  assert.equal(evidence.source, "CV verified");
  assert.ok(evidence.excerpts.some((excerpt) => excerpt.includes("Kubernetes migration")));
  assert.ok(evidence.excerpts.join("").length <= 6080);
});

test("profiles without CVs are identified as profile-only", () => {
  assert.deepEqual(buildResumeEvidence({}, "", ["oracle"]), { source: "Profile only", excerpts: [] });
});

test("25 candidates are scored in bounded batches and globally ranked", async () => {
  const batchSizes: number[] = [];
  const provider: AIProvider = {
    getProviderName: () => "openai",
    getModelName: () => "test",
    chat: async () => ({ content: "", toolCalls: [] }),
    healthCheck: async () => ({ provider: "openai", model: "test", status: "available", fallbackStatus: "ready", lastSuccessfulRequestAt: null }),
    generateStructuredData: async <T>(request: AIStructuredRequest<T>): Promise<T> => {
      const payload = JSON.parse(request.messages[1].content) as { candidates: { id: string }[] };
      batchSizes.push(payload.candidates.length);
      return request.validate({ scores: payload.candidates.map(({ id }) => ({ id, matchPercentage: Number(id), confidenceLabel: "Medium" })) });
    }
  };
  const ranked = Array.from({ length: 25 }, (_, index) => ({ id: String(index + 1), matchPercentage: 1, matchResumeText: "Relevant project" }));
  const result = await rerankWithConfiguredProviderForJobMatch({ jobDescription: "Engineer", requiredTerms: [], mustHaveTerms: [], minExperienceYears: null, jobLocation: "", workMode: "", ranked, topK: 3 }, provider);
  assert.deepEqual(batchSizes, [5, 5, 5, 5, 5]);
  assert.deepEqual(result?.map((row) => row.id), ["25", "24", "23"]);
});

test("partial model responses do not silently mix AI and heuristic scores", async () => {
  const provider: AIProvider = {
    getProviderName: () => "openai", getModelName: () => "test",
    chat: async () => ({ content: "", toolCalls: [] }),
    healthCheck: async () => ({ provider: "openai", model: "test", status: "available", fallbackStatus: "ready", lastSuccessfulRequestAt: null }),
    generateStructuredData: async <T>(request: AIStructuredRequest<T>): Promise<T> => request.validate({ scores: [{ id: "1", matchPercentage: 99 }] })
  };
  const ranked = [{ id: "1", matchResumeText: "A" }, { id: "2", matchResumeText: "B" }];
  const result = await rerankWithConfiguredProviderForJobMatch({ jobDescription: "Engineer", requiredTerms: [], mustHaveTerms: [], minExperienceYears: null, jobLocation: "", workMode: "", ranked, topK: 2 }, provider);
  assert.equal(result, null);
});

test("follow-up answers reload authorized CV evidence without sending contact information", async () => {
  const candidate = { id: "1", status: "ACTIVE", name: "Alex", email: "private@example.com", phone: "123", skills: ["Oracle"], parsedData: { resumeText: "Led Oracle migration." } } as unknown as CandidateRecord;
  let sent = "";
  const provider = {
    chat: async (messages: { content: string }[]) => { sent = messages[1].content; return { content: "Alex led an Oracle migration.", toolCalls: [] }; }
  } as unknown as AIProvider;
  const result = await answerCandidateMatchQuestion({ jobDescription: "Oracle engineer", question: "What has Alex done?", candidateIds: ["1"] }, {} as AuthorizationContext, { provider, loadCandidates: async () => [candidate] });
  assert.match(result, /Oracle migration/);
  assert.match(sent, /Led Oracle migration/);
  assert.doesNotMatch(sent, /private@example.com|123/);
});

test("follow-up rejects inaccessible candidates and does not call the provider", async () => {
  let called = false;
  const provider = { chat: async () => { called = true; return { content: "", toolCalls: [] }; } } as unknown as AIProvider;
  await assert.rejects(answerCandidateMatchQuestion({ jobDescription: "Oracle engineer", question: "Compare these", candidateIds: ["outside"] }, {} as AuthorizationContext, { provider, loadCandidates: async () => [] }), /not available to you/);
  assert.equal(called, false);
});

test("follow-up reports provider failure rather than returning a heuristic answer", async () => {
  const candidate = { id: "1", status: "ACTIVE", name: "Alex", skills: [], parsedData: {} } as unknown as CandidateRecord;
  const provider = { chat: async () => { throw new Error("provider failed"); } } as unknown as AIProvider;
  await assert.rejects(answerCandidateMatchQuestion({ jobDescription: "Oracle engineer", question: "Explain", candidateIds: ["1"] }, {} as AuthorizationContext, { provider, loadCandidates: async () => [candidate] }), /AI is unavailable/);
});
