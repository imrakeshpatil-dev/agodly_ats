import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { test } from "node:test";

const source = readFileSync("app.js", "utf8");
function take(name: string): string {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `Missing ${name}`);
  const end = source.indexOf("\nfunction ", start + 1);
  return source.slice(start, end < 0 ? undefined : end);
}

const helpers = ["getFinanceDateParts", "getFinanceTodayISO", "getFinanceMonthKey", "getFinanceMonthLabel", "getFinanceMonthBounds", "getFinancePeriod", "getFinanceCurrentMonthKey", "getPreviousFinanceMonthKey", "getPreviousFinanceQuarterKey", "getFinanceMonthKeyOffset", "getFinanceQuarterMonthKeys", "isFinanceEntryInPeriod", "getAnalyticsPeriodBounds", "getFinanceComparisonPeriods", "matchesAnalyticsLifecycle", "calculateGrowth", "formatGrowth", "getAnalyticsDate", "isAnalyticsDateInPeriod", "getRecruitingCandidateEvents"].map(take).join("\n");
const context = createContext({ Intl, Date, Map, Set, Number, String, Object, Array, Math, Boolean, console, getPlacementRecognitionDate: (placement: { date?: string }) => placement.date || "" });
runInContext(helpers, context);

test("financial periods use April to March and include the final contract day", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(context.getAnalyticsPeriodBounds("fq:2026:4", "2027-01-05"))), { startDate: "2027-01-01", endDate: "2027-03-31" });
  const row = { engagementType: "Contractual", contractStatus: "Closed", billingEnabled: true, startDate: "2026-08-15", endDate: "2026-09-30" };
  const september = { startDate: "2026-09-01", endDate: "2026-09-30" };
  const october = { startDate: "2026-10-01", endDate: "2026-10-31" };
  assert.equal(context.matchesAnalyticsLifecycle(row, "Active", "period", september), true);
  assert.equal(context.matchesAnalyticsLifecycle(row, "Closed", "today", september), true);
  assert.equal(context.matchesAnalyticsLifecycle(row, "Closed", "period", september), true);
  assert.equal(context.matchesAnalyticsLifecycle(row, "Active", "period", october), false);
  assert.equal(context.matchesAnalyticsLifecycle(row, "Closed", "period", october), false);
  assert.equal(context.matchesAnalyticsLifecycle({ engagementType: "FTE" }, "Active", "period", september), false);
});

test("growth requires a real nonzero comparison rather than showing zero percent", () => {
  assert.equal(context.calculateGrowth(100, null), null);
  assert.equal(context.calculateGrowth(100, 0), null);
  assert.equal(context.formatGrowth(null), "No comparison available");
  assert.equal(context.formatGrowth(context.calculateGrowth(120, 100)), "+20%");
});

test("growth compares completed periods anchored to the selected history", () => {
  const historical = context.getFinanceComparisonPeriods("fm:2026-09", "2026-12-09");
  assert.equal(historical.monthKey, "2026-09");
  assert.equal(historical.previousMonthKey, "2026-08");
  assert.equal(historical.quarterKey, "fq:2026:2");
  assert.equal(historical.previousQuarterKey, "fq:2026:1");
  assert.equal(historical.previousYearQuarterKey, "fq:2025:2");
  const current = context.getFinanceComparisonPeriods("current-month", "2026-12-09");
  assert.equal(current.monthKey, "2026-11");
  assert.equal(current.quarterKey, "fq:2026:2");
  const q4 = context.getFinanceComparisonPeriods("fq:2025:4", "2026-12-09");
  assert.equal(q4.monthKey, "2026-03");
  assert.equal(q4.quarterKey, "fq:2025:4");
});

test("refresh preserves billing status, actual billable start and saved zero worked days", () => {
  const testContext = createContext({});
  runInContext(`${take("normalizeMoneyValue")}\n${take("normalizePlacements")}`, testContext);
  const [placement] = testContext.normalizePlacements([{ id: "p1", candidateId: "c1", projectStartDate: "2026-09-01", billableStartDate: "2026-09-14", billingStatus: "Not Started", actualWorkedDaysByMonth: [{ monthKey: "2026-09", workedDays: 0, savedAt: "2026-10-01", savedBy: "MD" }] }]);
  assert.equal(placement.billableStartDate, "2026-09-14");
  assert.equal(placement.billingStatus, "Not Started");
  assert.equal(placement.actualWorkedDaysByMonth[0].workedDays, 0);
  assert.equal(placement.date, "");
});

test("recruiting events use dated activity, not a candidate's current stage", () => {
  const bounds = { startDate: "2026-09-01", endDate: "2026-09-30" };
  const candidate = { id: "c1", createdAt: "2026-08-01", stage: "Onboarded", parsedData: { stageHistory: [{ newStage: "Submitted", timestamp: "2026-09-10T10:00:00Z" }, { newStage: "Offer", timestamp: "2026-10-01T10:00:00Z" }] } };
  const events = context.getRecruitingCandidateEvents(candidate, [{ candidateId: "c1", scheduledAt: "2026-09-15" }], { date: "2026-09-20" }, bounds);
  assert.equal(events.added, false);
  assert.equal(events.submitted, true);
  assert.equal(events.offers, false);
  assert.equal(events.interviews, 1);
  assert.equal(events.joined, true);
});

test("job and client filters do not attribute unlinked historical stage events", () => {
  const bounds = { startDate: "2026-09-01", endDate: "2026-09-30" };
  const candidate = { id: "c1", parsedData: { stageHistory: [
    { newStage: "Submitted", movementDate: "2026-09-10", jobId: "job1", clientId: "client1" },
    { newStage: "Offer", movementDate: "2026-09-11" }
  ] } };
  const matching = context.getRecruitingCandidateEvents(candidate, [], null, bounds, { jobId: "job1", clientId: "client1" });
  const otherClient = context.getRecruitingCandidateEvents(candidate, [], null, bounds, { jobId: "job1", clientId: "client2" });
  assert.equal(matching.submitted, true);
  assert.equal(matching.offers, false);
  assert.equal(otherClient.submitted, false);
});

test("stage history refresh retains recorded event dates and associations", () => {
  const testContext = createContext({ PIPELINE_STAGES: ["Submitted"], uid: () => "new" });
  runInContext(take("normalizeStageHistory"), testContext);
  const [event] = testContext.normalizeStageHistory([{ id: "s1", newStage: "Submitted", movementDate: "2026-09-10", jobId: "job1", clientId: "client1" }]);
  assert.equal(event.movementDate, "2026-09-10");
  assert.equal(event.jobId, "job1");
  assert.equal(event.clientId, "client1");
  assert.equal(event.timestamp, "");
});

test("all financial history remains selected when the filter is re-rendered", () => {
  const testContext = createContext({ ui: { revenue: { period: "all", clientId: "all", recruiter: "all", team: "all", candidateId: "all", placementType: "all", contractStatus: "all", statusBasis: "today", issue: "all" } }, state: { clients: [], candidates: [] }, findById: () => null, escapeHtml: String });
  runInContext(take("renderFinanceFilters"), testContext);
  const html = testContext.renderFinanceFilters({ selectedPeriodLabel: "All financial history", scopeRows: [], periodOptions: { financialYears: [], quarters: [], months: [] } });
  assert.match(html, /<option value="all" selected>All financial history<\/option>/);
});

test("data quality identifies a client reference that no longer exists", () => {
  const testContext = createContext({
    state: { clients: [], placements: [] },
    findById: (items: { id: string }[], id: string) => items.find((item) => item.id === id),
    getAnalyticsPeriodBounds: () => ({ endDate: "2026-09-30" }),
    getFinanceMonthsBetween: () => [],
    getPlacementFinanceRate: () => ({ revenue: 100 })
  });
  runInContext(take("getPlacementFinanceIssues"), testContext);
  const issues = testContext.getPlacementFinanceIssues({ candidateId: "c1", clientId: "deleted-client", plannedStartDate: "2026-09-01", engagementType: "FTE", placement: { oneTimeCost: 0 } }, "current-month", "2026-09-30");
  assert.equal(issues.includes("client"), true);
  assert.equal(issues.includes("delivery cost"), false);
});

test("finance ledger and editor share the same filtered historical scope", () => {
  const closed = { placementId: "p1", candidateId: "c1", candidateName: "A", clientId: "client1", clientName: "Client 1", recruiter: "TA 1", team: "Team 1", jobTitle: "Engineer", engagementType: "Contractual", contractStatus: "Closed", billingEnabled: true, isOnboarded: true, startDate: "2026-08-01", endDate: "2026-09-30", placement: { id: "p1", candidateId: "c1", clientId: "client1", recruiter: "TA 1", revenue: 100, cost: 60 } };
  const other = { ...closed, placementId: "p2", candidateId: "c2", candidateName: "B", clientId: "client2", clientName: "Client 2", placement: { id: "p2", candidateId: "c2", clientId: "client2", recruiter: "TA 1", revenue: 200, cost: 100 } };
  const entry = (row: typeof closed, revenue: number, cost: number) => ({ ...row, revenue, cost, margin: revenue - cost, monthKey: "2026-09", monthLabel: "Sep 2026", quarterKey: "fq:2026:2", quarterLabel: "FY 2026–27 · Q2", financialYearStart: 2026, recognitionDate: "2026-09-01", order: 24321 });
  const state = { placements: [closed.placement, other.placement], candidates: [{ id: "c1", name: "A", stage: "Onboarded" }, { id: "c2", name: "B", stage: "Onboarded" }], clients: [{ id: "client1", name: "Client 1" }, { id: "client2", name: "Client 2" }], jobs: [] };
  const testContext = createContext({ ...context, state, ui: { search: "", revenue: { period: "fm:2026-09", clientId: "client1", recruiter: "all", team: "all", candidateId: "all", placementType: "Contractual", contractStatus: "Active", statusBasis: "period", issue: "all" } }, buildFinanceLedger: () => [entry(closed, 100, 60), entry(other, 200, 100)], getFinancePlacementScopeRows: () => [closed, other], getPlacementFinanceIssues: () => [], getMonthlyRunRateForecast: () => ({}), getPlacementFinanceRate: () => ({ revenue: 0 }), getFinancePeriodLabel: () => "September", isCandidateDeleted: () => false, canCurrentUserAccessCandidate: () => true, findPlacementForCandidate: (id: string) => id === "c1" ? closed.placement : other.placement, findById: (rows: { id: string }[], id: string) => rows.find((row) => row.id === id), getPlacementEngagementType: () => "Contractual", getPlacementRevenue: (placement: { revenue: number }) => placement.revenue, calculatePlacementCost: (placement: { cost: number }) => placement.cost, getPlacementBillingStatusValue: () => "Active", isContractBillingEnabled: () => true, getPlacementFinanceStartDate: () => "2026-08-01", getFinanceContractStatus: () => "Closed" });
  runInContext(`${helpers}\n${take("getFinanceContext")}\n${take("getOnboardedRevenueRows")}`, testContext);
  const finance = testContext.getFinanceContext({ asOf: "2026-12-09" });
  assert.equal(finance.total.revenue, 100);
  assert.equal(finance.total.cost, 60);
  assert.equal(finance.clients.length, 1);
  assert.equal(finance.placements.length, 1);
  assert.equal(testContext.getOnboardedRevenueRows(finance).length, 1);
  assert.equal(testContext.getOnboardedRevenueRows(finance)[0].candidateId, "c1");
});

test("finance edits and worked days target the selected placement when a candidate has two", () => {
  const candidate = { id: "c1", name: "A", stage: "Onboarded", recruiter: "TA" };
  const first = { id: "p1", candidateId: "c1", clientId: "client1", engagementType: "Contractual", revenue: 100, monthlyRevenue: 100, cost: 60, monthlyCost: 60, projectStartDate: "2026-09-01", actualWorkedDaysByMonth: [] as unknown[] };
  const second = { id: "p2", candidateId: "c1", clientId: "client2", engagementType: "Contractual", revenue: 200, monthlyRevenue: 200, cost: 100, monthlyCost: 100, projectStartDate: "2026-09-01", actualWorkedDaysByMonth: [] as { monthKey: string; workedDays: number }[] };
  const state = { candidates: [candidate], placements: [first, second], clients: [{ id: "client1" }, { id: "client2" }], jobs: [] };
  const values: Record<string, string> = { revenue: "300", cost: "120", projectStartDate: "2026-09-01", projectEndDate: "", clientId: "client2", billingStatus: "Active", billableStartDate: "2026-09-01" };
  const inputs = Object.entries(values).map(([field, value]) => ({ value, dataset: { financeField: field, candidateId: "c1" }, closest: () => ({ dataset: { financePlacementId: "p2" } }) }));
  const testContext = createContext({ state, el: { sectionContainer: { querySelectorAll: () => inputs } }, financeEditDrafts: new Map(), financeWorkdayDrafts: new Map(), canCurrentUserAccessExecutiveFinance: () => true, findById: (rows: { id: string }[], id: string) => rows.find((row) => row.id === id), findPlacementForCandidate: () => first, getPlacementEngagementType: () => "Contractual", getPlacementBillingStatusValue: () => "Active", getFinanceTodayISO: () => "2026-09-30", getContractWorkdayContext: () => ({ eligibleWorkingDays: 10 }), getFinanceMonthLabel: () => "Sep 2026", formatCurrency: String, getCurrentUser: () => ({ name: "MD" }), recordActivity: () => {}, saveAndRender: () => {}, alert: (message: string) => { throw new Error(message); }, todayISO: () => "2026-09-30", uid: () => "new" });
  runInContext(["findFinanceInput", "getFinanceEditDraftValue", "setFinanceEditDraftValue", "clearFinanceEditDraft", "normalizeMoneyValue", "financeWorkdayDraftKey", "getFinanceWorkdayDraftValue", "setFinanceWorkdayDraftValue", "clearFinanceWorkdayDraft", "savePlacementFinanceRow", "saveContractWorkdays"].map(take).join("\n"), testContext);
  testContext.savePlacementFinanceRow("c1", "p2");
  assert.equal(first.monthlyRevenue, 100);
  assert.equal(second.monthlyRevenue, 300);
  assert.equal(second.monthlyCost, 120);
  testContext.setFinanceWorkdayDraftValue("p2", "2026-09", "7");
  testContext.saveContractWorkdays("c1", "2026-09", "p2");
  assert.equal(first.actualWorkedDaysByMonth.length, 0);
  assert.equal(second.actualWorkedDaysByMonth[0].workedDays, 7);
});
