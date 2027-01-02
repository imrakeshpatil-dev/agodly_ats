const STORAGE_KEY = "agodly_ats_frontend_state_v2";
const API_BASE_KEY = "agodly_ats_api_base";
const CURRENT_USER_ID_KEY = "agodly_ats_current_user_id";
const AUTH_TOKEN_KEY = "agodly_ats_auth_token";
const AUTH_USER_KEY = "agodly_ats_auth_user";
const CANDIDATE_VIEWS_KEY = "agodly_ats_candidate_views_v1";
const UI_DENSITY_KEY = "agodly_ats_ui_density_v1";
const AGODLY_EMAIL_DOMAIN = "@agodly.com";
const RUNTIME_API_BASE =
  typeof window !== "undefined" && typeof window.AGODLY_API_BASE === "string"
    ? String(window.AGODLY_API_BASE).trim()
    : "";
const DEFAULT_API_BASE =
  RUNTIME_API_BASE && /^https?:\/\//.test(RUNTIME_API_BASE)
    ? RUNTIME_API_BASE
    : typeof window !== "undefined" && /^https?:\/\//.test(String(window.location.origin || ""))
      ? window.location.origin
    : "http://localhost:4000";
const API_ROUTES = {
  authLogin: "/api/auth/login",
  authLogout: "/api/auth/logout",
  authMe: "/api/auth/me",
  authPassword: "/api/auth/password",
  readiness: "/ready",
  diagnostics: "/api/diagnostics",
  bootstrap: "/api/bootstrap",
  bootstrapSync: "/api/bootstrap/sync",
  parseBulkUpload: "/api/bulk-upload/parse",
  listCandidates: "/api/candidates",
  createCandidate: "/api/candidates",
  getCandidate: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}`,
  candidateDecisionTimeline: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}/decision-timeline`,
  candidateResume: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}/resume`,
  listDuplicates: "/api/candidates/duplicates",
  mergeDuplicate: "/api/candidates/merge",
  ignoreDuplicate: (duplicateId) => `/api/candidates/duplicates/${encodeURIComponent(duplicateId)}/ignore`,
  updateCandidate: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}`,
  reparseCandidate: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}/reparse-ai`,
  deleteCandidate: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}/delete`,
  permanentlyDeleteCandidate: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}`,
  restoreCandidate: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}/restore`,
  aiChat: "/api/ai/chat",
  aiFeedback: "/api/ai/feedback",
  aiMatchScore: "/api/ai/match-score",
  jobs: "/api/jobs",
  job: (jobId) => `/api/jobs/${encodeURIComponent(jobId)}`,
  jobStatus: (jobId) => `/api/jobs/${encodeURIComponent(jobId)}/status`,
  jobArchive: (jobId) => `/api/jobs/${encodeURIComponent(jobId)}/archive`,
  jobDuplicate: (jobId) => `/api/jobs/${encodeURIComponent(jobId)}/duplicate`,
  jobCandidatePool: (jobId) => `/api/jobs/${encodeURIComponent(jobId)}/candidate-pool`,
  founderReview: (candidateId) => `/api/candidates/${encodeURIComponent(candidateId)}/founder-review`,
  jobInsights: "/api/jobs/insights",
  insightCandidatePool: "/api/jobs/insights/candidate-pool"
};
const BULK_MAX_FILE_SIZE = 10 * 1024 * 1024;
const BULK_ALLOWED_EXTENSIONS = new Set(["csv", "xlsx", "pdf", "doc", "docx"]);
const BULK_CV_EXTENSIONS = new Set(["pdf", "doc", "docx"]);
const SHARED_STATE_REFRESH_INTERVAL_MS = 15_000;
let pipelineDragState = null;
const financeEditDrafts = new Map();
const financeWorkdayDrafts = new Map();

const PIPELINE_STAGES = ["Identified", "Qualified", "Submitted", "Client Review", "Interview", "Offer", "Onboarded", "On Hold", "Pool", "Dropped"];
// These are board-only views. The durable candidate stage remains "Onboarded" so
// a contractual placement can move between active and closed automatically from
// its saved end date, without rewriting candidate history.
const PIPELINE_BOARD_STAGES = ["Identified", "Qualified", "Submitted", "Client Review", "Interview", "Offer", "FTE Onboarded", "Scheduled Onboarding", "Active Onboarded", "Contract Closed", "On Hold", "Pool", "Dropped"];
const PIPELINE_DISPOSITION_STAGES = new Set(["On Hold", "Pool"]);
const PIPELINE_INACTIVE_STAGES = new Set(["Onboarded", "On Hold", "Pool", "Dropped"]);
const PIPELINE_PROGRESS_RANK = new Map([
  ["Identified", 0],
  ["Qualified", 1],
  ["Submitted", 2],
  ["Client Review", 3],
  ["Interview", 4],
  ["Offer", 5],
  ["Onboarded", 6],
  ["Dropped", 7]
]);
const CLOSURE_TYPE_OPTIONS = ["FTE", "Contractual"];
const TRACKING_STATUS_OPTIONS = ["Not Screened", "Screened", "Rejected", "Submitted", "Interview", "Offer", "Onboarded", "On Hold", "Pool", "Dropped"];
const JOB_TYPE_OPTIONS = ["FTE", "C2C", "C2H"];
const BILLING_RATE_TYPE_OPTIONS = ["Monthly", "Hourly"];
const DEFAULT_JOB_FILTERS = { search: "", statusFilter: "active", clientFilter: "all" };
const JOB_STATUS_OPTIONS = ["DRAFT", "ACTIVE", "PAUSED", "ON_HOLD", "FILLED", "CLOSED", "CANCELLED", "ARCHIVED"];
const JOB_PRIORITY_OPTIONS = ["CRITICAL", "HIGH", "NORMAL", "LOW"];
const JOB_TIME_ZONE_OPTIONS = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC"
];
const AI_SKILL_CATALOG = [
  "typescript",
  "javascript",
  "node.js",
  "node",
  "react",
  "next.js",
  "nextjs",
  "python",
  "java",
  "spring",
  "django",
  "aws",
  "azure",
  "gcp",
  "docker",
  "kubernetes",
  "terraform",
  "postgresql",
  "mysql",
  "mongodb",
  "redis",
  "graphql",
  "rest",
  "salesforce",
  "mulesoft",
  "data cloud",
  "cpq",
  "apex",
  "lightning",
  "soql",
  "qa",
  "testing",
  "automation",
  "selenium",
  "cypress",
  "playwright",
  "java",
  "spring boot",
  "angular",
  "vue",
  "php",
  "laravel",
  "dotnet",
  ".net",
  "c#",
  "c++",
  "sap",
  "oracle",
  "etl",
  "power bi",
  "tableau",
  "ci/cd",
  "devops",
  "microservices",
  "recruitment",
  "talent acquisition",
  "sourcing",
  "stakeholder management",
  "communication",
  "figma",
  "design systems",
  "user research"
];
const FILENAME_SKILL_HINTS = [
  "Salesforce",
  "Mulesoft",
  "Data Cloud",
  "CPQ",
  "Apex",
  "Lightning",
  "SOQL",
  "Node.js",
  "React",
  "Next.js",
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "Spring Boot",
  "AWS",
  "Azure",
  "GCP",
  "Docker",
  "Kubernetes",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST",
  "QA",
  "Testing",
  "Automation",
  "Selenium",
  "Cypress",
  "Playwright",
  "DevOps",
  "Data Engineering",
  "ETL",
  "Power BI",
  "Tableau",
  "SAP",
  "Oracle",
  "Angular",
  "Vue",
  "PHP",
  "Laravel",
  ".NET",
  "C#",
  "C++"
];
const ROLE_HINTS = [
  "software engineer",
  "backend engineer",
  "frontend engineer",
  "full stack engineer",
  "devops engineer",
  "data engineer",
  "qa engineer",
  "sre",
  "product manager",
  "project manager",
  "business analyst",
  "technical recruiter",
  "recruiter",
  "talent acquisition specialist",
  "sourcer",
  "designer",
  "ux designer",
  "ui designer",
  "data scientist",
  "machine learning engineer"
];
const LOCAL_QUERY_STOP_WORDS = new Set([
  "find",
  "search",
  "show",
  "list",
  "get",
  "candidate",
  "candidates",
  "profile",
  "profiles",
  "talent",
  "with",
  "from",
  "for",
  "and",
  "the",
  "that",
  "who",
  "having",
  "experience",
  "years",
  "year"
]);
const INDIA_CITY_OPTIONS = [
  "Bengaluru",
  "Hyderabad",
  "Pune",
  "Mumbai",
  "Delhi NCR",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
  "Gurugram",
  "Noida"
];

const STAGE_BADGE = {
  Identified: "blue",
  Qualified: "purple",
  Submitted: "yellow",
  "Client Review": "yellow",
  Interview: "blue",
  Offer: "purple",
  Onboarded: "green",
  "On Hold": "yellow",
  Pool: "blue",
  Dropped: "red"
};

const BD_ROLES = new Set(["BD Manager", "BD Executive"]);
const BD_SECTIONS = ["bd", "bd-pipeline", "bd-clients", "bd-tasks", "bd-requirements", "bd-delivery", "bd-agreements", "bd-performance", "bd-analytics"];
const bdModules = {
  bd: "AgodlyBD",
  "bd-insights": "AgodlyBDInsights",
  "bd-assist": "AgodlyBDAssist",
  "bd-performance": "AgodlyBDPerformance",
  "bd-agreements": "AgodlyBDAgreements",
  "bd-analytics": "AgodlyBDAnalytics"
};
const bdScripts = new Map();
let bdView;
let bdAccountId = "";
const USER_ROLE_OPTIONS = ["CEO", "Managing Director", "Admin", "TA Manager", "Recruiter", "Viewer", ...BD_ROLES];
const FOUNDER_ROLES = new Set(["CEO", "Managing Director", "Admin"]);
const RECRUITING_ROLES = new Set(["TA Manager", "Recruiter"]);
const READ_ONLY_ROLES = new Set(["Viewer"]);
const USER_CREATOR_ROLES = FOUNDER_ROLES;

const SECTION_CONFIG = {
  bd: { title: "Business Development" },
  "bd-pipeline": { title: "Sales pipeline" },
  "bd-clients": { title: "Client accounts" },
  "bd-tasks": { title: "Tasks & meetings" },
  "bd-requirements": { title: "Requirements" },
  "bd-delivery": { title: "Delivery" },
  "bd-agreements": { title: "Agreements & renewals" },
  "bd-performance": { title: "Targets & performance" },
  "bd-analytics": { title: "Business analytics" },
  dashboard: { title: "Dashboard", entity: null },
  candidates: { title: "Candidates", entity: "candidates" },
  "candidate-pool": { title: "Candidate Pool", entity: null },
  clients: { title: "Clients", entity: "clients" },
  jobs: { title: "Jobs", entity: "jobs" },
  pipeline: { title: "Pipeline", entity: null },
  interviews: { title: "Interviews", entity: "interviews" },
  "bulk-upload": { title: "Bulk Upload", entity: null },
  users: { title: "Users", entity: "users" },
  "team-dashboard": { title: "Team Dashboard", entity: null },
  "ai-agents": { title: "AI Agents", entity: null },
  diagnostics: { title: "Diagnostics", entity: null },
  revenue: { title: "Revenue", entity: null },
  "recruiter-performance": { title: "Recruiter Performance", entity: null },
  leaderboard: { title: "Leaderboard", entity: null },
  "activity-log": { title: "Activity Log", entity: null }
};

const FORM_SCHEMAS = {
  candidates: [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "email", label: "Email", type: "email", required: true },
    { name: "phone", label: "Phone", type: "text", required: true },
    { name: "currentRole", label: "Current Role", type: "text", required: true },
    { name: "experienceYears", label: "Total Experience (Years)", type: "number", required: true },
    { name: "location", label: "Location", type: "text", required: true },
    { name: "currentCompany", label: "Current Company", type: "text", required: false },
    { name: "skills", label: "Skills (comma separated)", type: "text", required: true },
    { name: "source", label: "Source", type: "text", required: true },
    { name: "recruiter", label: "Recruiter", type: "text", required: true },
    { name: "stage", label: "Stage", type: "select", options: PIPELINE_STAGES, required: true },
    { name: "jobId", label: "Target Job ID", type: "text", required: false }
  ],
  clients: [
    { name: "name", label: "Client Name", type: "text", required: true },
    { name: "industry", label: "Industry", type: "text", required: true },
    { name: "owner", label: "Owner", type: "text", required: true }
  ],
  jobs: [
    { name: "title", label: "Job Title", type: "text", required: true },
    { name: "clientId", label: "Client ID", type: "text", required: true },
    { name: "location", label: "Location", type: "text", required: true },
    { name: "status", label: "Status", type: "select", options: ["Open", "Paused", "Closed"], required: true },
    { name: "openings", label: "Openings", type: "number", required: true },
    { name: "requiredSkills", label: "Required Skills (comma separated)", type: "text", required: true }
  ],
  interviews: [
    { name: "candidateId", label: "Candidate ID", type: "text", required: true },
    { name: "jobId", label: "Job ID", type: "text", required: true },
    { name: "round", label: "Round", type: "select", options: ["L1", "L2", "L3", "Client"], required: true },
    { name: "scheduledAt", label: "Scheduled At", type: "date", required: true },
    { name: "status", label: "Status", type: "select", options: ["Scheduled", "Completed", "Cancelled"], required: true }
  ],
  users: [
    { name: "name", label: "Full Name", type: "text", required: true },
    {
      name: "email",
      label: "Agodly Email",
      type: "email",
      required: true,
      placeholder: "name@agodly.com",
      pattern: "^[^\\s@]+@agodly\\.com$",
      title: "Use an @agodly.com company email address"
    },
    {
      name: "password",
      label: "Password",
      type: "password",
      required: true,
      minLength: 8,
      autocomplete: "new-password",
      placeholder: "Minimum 8 characters"
    },
    { name: "phone", label: "Phone", type: "text", required: true },
    {
      name: "role",
      label: "Role",
      type: "select",
      options: USER_ROLE_OPTIONS,
      required: true
    },
    { name: "status", label: "Status", type: "select", options: ["Active", "Inactive"], required: true },
    { name: "team", label: "Team", type: "text", required: false },
    { name: "managerId", label: "Reports to", type: "manager-select", required: false },
    { name: "monthlyTarget", label: "Monthly Candidate Target", type: "number", required: false },
    { name: "revenueTarget", label: "Monthly Revenue Target (INR)", type: "number", required: false }
  ]
};

const ui = {
  activeSection: "dashboard",
  search: "",
  period: "all",
  pipelineFilter: "all",
  pipelineRecruiterFilter: "all",
  pipelineJobFilter: "all",
  agents: null,
  mockIngestion: null,
  mockSearch: null,
  intake: null,
  cvFolder: null,
  missingCVs: null,
  clientAliases: [],
  requirementsLiveStatus: "Connecting…",
  requirementSubmitting: false,
  driveBackup: false,
  driveCounts: null,
  driveDiscoveryEnabled: false,
  drivePreview: { loading: false, folders: null, error: "" },
  aiMatch: {
    prompt: "",
    jdText: "",
    keywordText: "",
    isLoading: false,
    lastResponse: null,
    lastInteractionId: "",
    conversationId: "",
    chatHistory: [],
    currentMatches: []
  },
  candidates: {
    view: "active",
    selectedId: "",
    editDraft: null,
    reparseInProgress: false,
    resumeUploadInProgress: false,
    isLoading: false,
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
    sortBy: "createdAt",
    sortDir: "desc",
    pageRows: [],
    activeCount: 0,
    deletedCount: 0,
    lastQueryKey: "",
    inFlightQueryKey: "",
    inlineEdit: false,
    selectedIds: [],
    qualityFilter: "all",
    workQueue: "all",
    bulkField: "stage",
    bulkValue: "",
    savedViews: [],
    noteDraft: "",
    undoStack: [],
    decisionTimelineByCandidateId: {},
    decisionTimelineLoading: {}
  },
  candidatePool: {
    skill: "all",
    role: "all",
    source: "all",
    location: "all",
    expMin: "",
    expMax: ""
  },
  jobs: {
    mode: "list",
    createStep: 1,
    ...DEFAULT_JOB_FILTERS,
    draft: createJobDraft(),
    insights: null,
    insightsLoading: false,
    insightsError: "",
    auditJobId: "",
    auditEntries: [],
    auditLoading: false,
    isSaving: false,
    aiShortlistJobId: "",
    aiShortlistLoading: false,
    aiShortlist: null,
    jdMatch: { jobDescription: "", followUp: "", question: "", refinements: [], conversation: [], results: null, explanation: "", error: "", loading: false }
  },
  revenue: {
    period: "current-month",
    clientId: "all",
    recruiter: "all",
    team: "all",
    candidateId: "all",
    placementType: "all",
    contractStatus: "all",
    statusBasis: "today",
    issue: "all",
    view: "overview"
  },
  performance: { period: "current-month", team: "all", recruiter: "all", clientId: "all", jobId: "all", stage: "all" },
  bulkUpload: {
    isProcessing: false,
    isPreviewing: false,
    pendingImportFiles: [],
    preview: null
  },
  users: {
    selectedId: "",
    editDraft: null,
    resetPassword: ""
  },
  notifications: {
    open: false,
    submittingReviewId: "",
    drafts: {}
  },
  bootstrapLoaded: false,
  bootstrapError: "",
  backendSyncInFlight: false,
  backendSyncTimerId: 0,
  sharedStateRefreshTimerId: 0,
  isHydratingFromBackend: false,
  duplicateSyncInFlight: false,
  lastDuplicateSyncAt: 0,
  diagnostics: {
    isLoading: false,
    error: "",
    data: null,
    lastLoadedAt: ""
  },
  api: {
    base: localStorage.getItem(API_BASE_KEY) || DEFAULT_API_BASE,
    connected: false,
    message: "Checking backend..."
  }
};

const el = {};

function refreshElementRefs() {
  Object.assign(el, {
    layout: document.getElementById("layout"),
    sidebar: document.getElementById("sidebar"),
    sidebarToggle: document.getElementById("sidebarToggle"),
    mobileMenuBtn: document.getElementById("mobileMenuBtn"),
    navButtons: Array.from(document.querySelectorAll(".nav-btn")),

    pageTitle: document.getElementById("pageTitle"),
    searchInput: document.getElementById("searchInput"),
    densityControl: document.getElementById("densityControl"),
    periodFilter: document.getElementById("periodFilter"),
    newRecordBtn: document.getElementById("newRecordBtn"),
    notificationCenter: document.getElementById("notificationCenter"),

    apiDot: document.getElementById("apiDot"),
    apiStatus: document.getElementById("apiStatus"),
    apiBaseText: document.getElementById("apiBaseText"),
    usageCandidates: document.getElementById("usageCandidates"),

    sectionContainer: document.getElementById("sectionContainer"),
    authRoot: document.getElementById("authRoot"),
    modalRoot: document.getElementById("modalRoot"),

    recordDialog: document.getElementById("recordDialog"),
    recordForm: document.getElementById("recordForm"),
    recordDialogTitle: document.getElementById("recordDialogTitle"),
    recordFields: document.getElementById("recordFields"),
    dialogCancelBtn: document.getElementById("dialogCancelBtn"),

    candidateProfileDialog: document.getElementById("candidateProfileDialog"),
    candidateProfileTitle: document.getElementById("candidateProfileTitle"),
    candidateProfileContent: document.getElementById("candidateProfileContent"),
    candidateProfileCloseBtn: document.getElementById("candidateProfileCloseBtn"),
    currentUserName: document.getElementById("currentUserName"),
    currentUserEmail: document.getElementById("currentUserEmail"),
    changePasswordBtn: document.getElementById("changePasswordBtn"),
    logoutBtn: document.getElementById("logoutBtn"),
    loginScreen: document.getElementById("loginScreen"),
    loginForm: document.getElementById("loginForm"),
    loginEmail: document.getElementById("loginEmail"),
    loginPassword: document.getElementById("loginPassword"),
    loginError: document.getElementById("loginError"),
    loginSubmitBtn: document.getElementById("loginSubmitBtn")
  });
}

refreshElementRefs();

function ensureLoginScreenMounted() {
  if (document.getElementById("loginScreen")) {
    refreshElementRefs();
    return;
  }

  const target = document.getElementById("authRoot") || document.body;
  target.insertAdjacentHTML(
    "beforeend",
    `
      <section class="login-screen" id="loginScreen" aria-label="Login">
        <div class="login-card card shadow-lg">
          <div class="brand-mark login-brand">A</div>
          <p class="login-eyebrow">Recruitment Copilot</p>
          <h2>Sign in to Agodly ATS</h2>
          <p class="login-copy">Use your company credentials to access candidates, jobs, AI matching, and team dashboards.</p>
          <form id="loginForm" class="login-form needs-validation">
            <label>
              <span>Email</span>
              <input id="loginEmail" type="email" autocomplete="email" placeholder="you@agodly.com" required />
            </label>
            <label>
              <span>Password</span>
              <input id="loginPassword" type="password" autocomplete="current-password" placeholder="Password" required />
            </label>
            <p class="login-error" id="loginError"></p>
            <button class="tool-btn primary btn" id="loginSubmitBtn" type="submit">Sign In</button>
          </form>
        </div>
      </section>
    `
  );
  refreshElementRefs();
  el.loginForm?.addEventListener("submit", onLoginSubmit);
}

function unmountLoginScreen() {
  document.getElementById("loginScreen")?.remove();
  refreshElementRefs();
}

function ensureRecordDialogMounted() {
  if (!document.getElementById("recordDialog")) {
    const target = document.getElementById("modalRoot") || document.body;
    target.insertAdjacentHTML(
      "beforeend",
      `
        <dialog id="recordDialog">
          <form id="recordForm">
            <h3 id="recordDialogTitle">New Record</h3>
            <div id="recordFields" class="dialog-fields"></div>
            <div class="dialog-actions">
              <button class="tool-btn" type="button" id="dialogCancelBtn">Cancel</button>
              <button class="tool-btn primary" type="submit">Save</button>
            </div>
          </form>
        </dialog>
      `
    );
  }

  refreshElementRefs();
  el.dialogCancelBtn?.addEventListener("click", closeRecordDialog, { once: true });
  el.recordForm?.addEventListener("submit", onSubmitRecord, { once: false });
}

function closeRecordDialog() {
  if (el.recordDialog?.open) el.recordDialog.close();
  document.getElementById("recordDialog")?.remove();
  refreshElementRefs();
}

function ensureCandidateProfileDialogMounted() {
  if (!document.getElementById("candidateProfileDialog")) {
    const target = document.getElementById("modalRoot") || document.body;
    target.insertAdjacentHTML(
      "beforeend",
      `
        <dialog id="candidateProfileDialog">
          <article class="profile-dialog-inner">
            <header class="profile-dialog-head">
              <h3 id="candidateProfileTitle">Candidate Profile</h3>
              <button class="tool-btn" type="button" id="candidateProfileCloseBtn">Close</button>
            </header>
            <div id="candidateProfileContent"></div>
          </article>
        </dialog>
      `
    );
  }

  refreshElementRefs();
  el.candidateProfileCloseBtn?.addEventListener("click", closeCandidateProfileDialog, { once: true });
}

function closeCandidateProfileDialog() {
  if (el.candidateProfileDialog?.open) el.candidateProfileDialog.close();
  document.getElementById("candidateProfileDialog")?.remove();
  refreshElementRefs();
}

let state = emptyState();
let auth = loadAuthState();

initialize();

function initialize() {
  ui.candidates.savedViews = loadCandidateViews();
  applyWorkspaceDensity(localStorage.getItem(UI_DENSITY_KEY));
  applySharedCandidateViewFromUrl();
  bindEvents();
  render();
  checkBackendHealth();
  startSharedStateRefresh();
}

function bindEvents() {
  window.addEventListener("focus", () => {
    void refreshSharedStateFromBackendIfIdle();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refreshSharedStateFromBackendIfIdle();
  });

  el.sidebarToggle?.addEventListener("click", () => {
    el.layout?.classList.toggle("sidebar-collapsed");
  });

  el.mobileMenuBtn?.addEventListener("click", () => {
    el.layout?.classList.toggle("sidebar-open");
  });

  el.navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const section = button.dataset.section;
      if (!section) return;
      goToSection(section);
      el.layout?.classList.remove("sidebar-open");
    });
  });

  el.searchInput?.addEventListener("input", (event) => {
    ui.search = event.target.value.trim().toLowerCase();
    if (ui.activeSection === "candidates") {
      ui.candidates.page = 1;
      ui.candidates.selectedId = "";
      ui.candidates.editDraft = null;
      ui.candidates.inFlightQueryKey = "";
      ui.candidates.lastQueryKey = "";
    }
    renderSection();
  });

  el.periodFilter?.addEventListener("change", (event) => {
    ui.period = event.target.value;
    if (ui.activeSection === "candidates") {
      ui.candidates.page = 1;
      ui.candidates.inFlightQueryKey = "";
      ui.candidates.lastQueryKey = "";
    }
    renderSection();
  });

  el.densityControl?.addEventListener("change", (event) => {
    applyWorkspaceDensity(event.target.value, true);
  });

  el.newRecordBtn?.addEventListener("click", openCreateDialog);
  el.notificationCenter?.addEventListener("click", onNotificationClick);
  el.notificationCenter?.addEventListener("input", onNotificationInput);
  el.notificationCenter?.addEventListener("change", onNotificationInput);
  el.logoutBtn?.addEventListener("click", logoutCurrentUser);
  el.changePasswordBtn?.addEventListener("click", () => {
    openCurrentUserPasswordPanel();
  });
  el.sectionContainer?.addEventListener("click", onSectionClick);
  el.sectionContainer?.addEventListener("toggle", (event) => {
    if (event.target.matches?.("details[data-cv-detail]") && event.target.isConnected && ui.mockSearch) {
      const key = event.target.dataset.cvDetail;
      if (event.target.open) ui.mockSearch.open.add(key);
      else ui.mockSearch.open.delete(key);
    }
    if (event.target.matches?.("details[data-mock-review]") && event.target.isConnected && ui.mockIngestion) {
      const expanded = ui.mockIngestion.expanded ||= new Set();
      if (event.target.open) expanded.add(event.target.dataset.mockReview);
      else expanded.delete(event.target.dataset.mockReview);
      return;
    }
    if (!event.target.matches?.("details[data-drive-folder]") || !event.target.isConnected) return;
    const index = Number(event.target.dataset.driveFolder);
    const expanded = ui.drivePreview.expanded ||= new Set();
    if (event.target.open) expanded.add(index);
    else expanded.delete(index);
  }, true);
  el.sectionContainer?.addEventListener("change", onSectionChange);
  el.sectionContainer?.addEventListener("input", onSectionInput);
  el.sectionContainer?.addEventListener("keydown", onSectionKeydown);
  el.sectionContainer?.addEventListener("wheel", onSectionWheel, { passive: false });
  el.sectionContainer?.addEventListener("pointerdown", onSectionPointerDown);
  el.sectionContainer?.addEventListener("pointermove", onSectionPointerMove);
  el.sectionContainer?.addEventListener("pointerup", endPipelinePointerScroll);
  el.sectionContainer?.addEventListener("pointercancel", endPipelinePointerScroll);
  el.sectionContainer?.addEventListener("dragover", onSectionDragOver);
  el.sectionContainer?.addEventListener("dragleave", onSectionDragLeave);
  el.sectionContainer?.addEventListener("drop", onSectionDrop);
}

function applyWorkspaceDensity(value, persist = false) {
  const density = value === "compact" ? "compact" : "comfortable";
  document.documentElement.dataset.density = density;
  if (el.densityControl) el.densityControl.value = density;
  if (persist) localStorage.setItem(UI_DENSITY_KEY, density);
}

function onSectionClick(event) {
  const actionNode = event.target.closest("[data-action]");
  if (!actionNode) return;

  const action = actionNode.dataset.action;
  if (action === "open-requirement-submit") {
    openRequirementSubmission(actionNode.dataset.jobId, actionNode.dataset.candidateId || "");
    return;
  }
  if (action === "approve-requirement") {
    const { jobId, choice, revision, jobRevision } = actionNode.dataset;
    const decision = choice ? { choice, revision } : undefined;
    if (actionNode.closest(".job-approval-editor")) {
      if (jobId === ui.jobs.draft.id) void submitJobDraft("ACTIVE", decision);
    } else {
      const job = findById(state.jobs, jobId);
      if (job && canApproveDraft(job) && job.updatedAt === jobRevision) {
        void saveSharedJob(job, true, decision);
      } else renderSection();
    }
    return;
  }
  if (action === "missing-cv-refresh") return void loadMissingCVs();
  if (action === "missing-cv-attach") return void attachMissingCandidateCV();
  if (action === "missing-cv-cancel") {
    if (ui.missingCVs && !ui.missingCVs.saving) ui.missingCVs.selection = null;
    return renderSection();
  }
  if (action.startsWith("repository-")) return repositoryAction(action.slice(11));
  if (action.startsWith("folder-")) return recruiterFolderAction(action.slice(7));
  if (action.startsWith("agent-")) return agentAction(action.slice(6), actionNode);
  if (ui.mockSearch && action.startsWith("cv-")) return mockSearchAction(action.slice(3), actionNode);

  if (["mock-scan", "mock-refresh", "mock-approve", "mock-dismiss"].includes(action)) {
    void runMockIngestion(action.slice(5), actionNode.dataset.key);
    return;
  }

  if (action === "preview-drive-uploads" || action === "sync-drive-uploads") {
    void loadDrivePreview(action === "sync-drive-uploads");
    return;
  }

  if (action === "go-section") {
    goToSection(actionNode.dataset.section || "dashboard");
    return;
  }

  if (action === "retry-bootstrap") {
    ui.bootstrapError = "";
    void checkBackendHealth();
    renderSection();
    return;
  }

  if (action === "reload-diagnostics") {
    ui.diagnostics.data = null;
    ui.diagnostics.error = "";
    void loadDiagnostics();
    renderSection();
    return;
  }

  if (action === "open-pipeline-stage") {
    if (!getAllowedSectionsForCurrentUser().has("pipeline")) {
      alert("Your role does not have access to this section.");
      return;
    }
    ui.activeSection = "pipeline";
    ui.pipelineFilter = actionNode.dataset.stage || "all";
    render();
    return;
  }

  if (action === "open-candidate-work-queue") {
    ui.activeSection = "candidates";
    ui.candidates.view = "active";
    ui.candidates.workQueue = actionNode.dataset.queue || "all";
    ui.candidates.qualityFilter = "all";
    ui.candidates.page = 1;
    render();
    return;
  }

  if (action === "open-daily-candidate") {
    const candidate = findCandidateByIdAnywhere(actionNode.dataset.candidateId);
    if (!candidate) return;
    ui.activeSection = "candidates";
    ui.candidates.view = "active";
    ui.candidates.workQueue = "all";
    ui.candidates.selectedId = candidate.id;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    void loadCandidateDecisionTimeline(candidate.id);
    render();
    focusCandidateSidePanel();
    return;
  }

  if (action === "clear-pipeline-filter") {
    ui.pipelineFilter = "all";
    ui.pipelineRecruiterFilter = "all";
    ui.pipelineJobFilter = "all";
    renderSection();
    return;
  }

  if (action === "clear-job-filters" || action === "show-all-jobs") {
    ui.search = "";
    if (el.searchInput) el.searchInput.value = "";
    Object.assign(ui.jobs, DEFAULT_JOB_FILTERS);
    if (action === "show-all-jobs") ui.jobs.statusFilter = "all";
    renderSection();
    return;
  }

  if (action === "clear-finance-filters") {
    ui.revenue = { period: "current-month", clientId: "all", recruiter: "all", team: "all", candidateId: "all", placementType: "all", contractStatus: "all", statusBasis: "today", issue: "all", view: ui.revenue.view };
    ui.search = "";
    if (el.searchInput) el.searchInput.value = "";
    renderSection();
    return;
  }

  if (action === "finance-view") {
    const view = actionNode.dataset.view;
    if (["overview", "forecast", "ledger", "quality"].includes(view)) ui.revenue.view = view;
    renderSection();
    return;
  }

  if (action === "open-all-onboarded-finance") {
    ui.revenue = { period: "all", clientId: "all", recruiter: "all", team: "all", candidateId: "all", placementType: "all", contractStatus: "all", statusBasis: "today", issue: "all", view: "ledger" };
    ui.search = "";
    if (el.searchInput) el.searchInput.value = "";
    renderSection();
    return;
  }

  if (action === "clear-performance-filters") {
    ui.performance = { period: "current-month", team: "all", recruiter: "all", clientId: "all", jobId: "all", stage: "all" };
    ui.search = "";
    if (el.searchInput) el.searchInput.value = "";
    renderSection();
    return;
  }

  if (action === "pipeline-scroll") {
    scrollPipelineBoard(actionNode.dataset.direction || "right");
    return;
  }

  if (action === "toggle-user-status") {
    void toggleUserAccessStatus(actionNode.dataset.userId || "");
    return;
  }

  if (action === "delete-user") {
    void archiveUserAccount(actionNode.dataset.userId || "");
    return;
  }

  if (action === "open-user-editor") {
    openUserEditor(actionNode.dataset.userId || "");
    return;
  }

  if (action === "close-user-editor") {
    closeUserEditor();
    return;
  }

  if (action === "save-user-profile") {
    void saveUserProfileEdits();
    return;
  }

  if (action === "reset-user-password") {
    void resetManagedUserPassword();
    return;
  }

  if (action === "save-ta-targets") {
    saveTaTargetRow(actionNode.dataset.userId || "");
    return;
  }

  if (action === "save-placement-finance") {
    savePlacementFinanceRow(actionNode.dataset.candidateId || "", actionNode.dataset.placementId || "");
    return;
  }

  if (action === "save-contract-workdays") {
    saveContractWorkdays(actionNode.dataset.candidateId || "", actionNode.dataset.monthKey || "", actionNode.dataset.placementId || "");
    return;
  }

  if (action === "open-bulk-picker") {
    openBulkPicker("all");
    return;
  }

  if (action === "open-bulk-cv-picker") {
    openBulkPicker("cv");
    return;
  }

  if (action === "open-bulk-csv-picker") {
    openBulkPicker("csv");
    return;
  }

  if (action === "open-bulk-spreadsheet-picker") {
    document.getElementById("bulkUploadSpreadsheetInput")?.click();
    return;
  }

  if (action === "confirm-bulk-import") {
    const files = [...(ui.bulkUpload.pendingImportFiles || [])];
    ui.bulkUpload.preview = null;
    ui.bulkUpload.pendingImportFiles = [];
    void handleBulkUploadFiles(files);
    return;
  }

  if (action === "cancel-bulk-import") {
    ui.bulkUpload.preview = null;
    ui.bulkUpload.pendingImportFiles = [];
    renderSection();
    return;
  }

  if (action === "download-bulk-template") {
    downloadBulkTemplate();
    return;
  }

  if (action === "merge-duplicate") {
    const primaryId = actionNode.dataset.primaryId;
    const duplicateId = actionNode.dataset.duplicateId;
    if (!primaryId || !duplicateId) return;
    void mergeDuplicateCandidate(primaryId, duplicateId);
    return;
  }

  if (action === "ignore-duplicate") {
    const duplicateId = actionNode.dataset.duplicateId;
    if (!duplicateId) return;
    void ignoreDuplicateCandidate(duplicateId);
    return;
  }

  if (action === "run-my-llm") {
    void submitMyLlmPrompt();
    return;
  }

  if (action === "run-ai-match-mini") {
    void submitAiMatchMiniForm();
    return;
  }

  if (action === "myllm-feedback") {
    const helpfulValue = String(actionNode.dataset.helpful || "").toLowerCase();
    const helpful = helpfulValue === "true";
    void submitMyLlmFeedback(helpful);
    return;
  }

  if (action === "open-candidate-profile") {
    const candidateId = actionNode.dataset.candidateId;
    if (!candidateId) return;
    openCandidateProfileDialog(candidateId);
    return;
  }

  if (action === "candidate-select") {
    const candidateId = String(actionNode.dataset.candidateId || "");
    const selected = new Set(ui.candidates.selectedIds || []);
    actionNode.checked ? selected.add(candidateId) : selected.delete(candidateId);
    ui.candidates.selectedIds = [...selected];
    renderSection();
    return;
  }

  if (action === "candidate-select-page") {
    const view = ui.candidates.view === "deleted" ? "deleted" : "active";
    const page = getCandidateWorkspacePage(view);
    const selected = new Set(ui.candidates.selectedIds || []);
    page.rows.forEach((candidate) => actionNode.checked ? selected.add(candidate.id) : selected.delete(candidate.id));
    ui.candidates.selectedIds = [...selected];
    renderSection();
    return;
  }

  if (action === "candidate-quality-filter") {
    ui.candidates.qualityFilter = String(actionNode.dataset.filter || "all");
    ui.candidates.page = 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    renderSection();
    return;
  }

  if (action === "toggle-candidate-grid-edit") {
    ui.candidates.inlineEdit = !ui.candidates.inlineEdit;
    renderSection();
    return;
  }

  if (action === "undo-candidate-grid-edit") {
    void undoLastCandidateGridEdit();
    return;
  }

  if (action === "clear-candidate-selection") {
    ui.candidates.selectedIds = [];
    renderSection();
    return;
  }

  if (action === "apply-candidate-bulk") {
    void applyCandidateBulkUpdate();
    return;
  }

  if (action === "export-selected-candidates") {
    exportSelectedCandidatesCsv();
    return;
  }

  if (action === "save-candidate-view") {
    const name = window.prompt("Name this candidate view:", "My working view");
    if (!name?.trim()) return;
    const savedView = currentCandidateViewSnapshot(name);
    ui.candidates.savedViews = [savedView, ...ui.candidates.savedViews].slice(0, 20);
    localStorage.setItem(CANDIDATE_VIEWS_KEY, JSON.stringify(ui.candidates.savedViews));
    renderSection();
    return;
  }

  if (action === "share-candidate-view") {
    const sharedView = currentCandidateViewSnapshot("Shared candidate view");
    const url = new URL(window.location.href);
    url.hash = `candidate-view=${encodeCandidateView(sharedView)}`;
    void copyTextToClipboard(url.toString(), "Shareable candidate view link copied.");
    return;
  }

  if (action === "add-candidate-note") {
    void addCandidateCollaborationNote();
    return;
  }

  if (action === "reload-candidate-decision-timeline") {
    void loadCandidateDecisionTimeline(actionNode.dataset.candidateId || ui.candidates.selectedId, true);
    return;
  }

  if (action === "email-candidate") {
    openCandidateEmailTemplate();
    return;
  }

  if (action === "download-followup-calendar") {
    downloadCandidateFollowUpCalendar();
    return;
  }

  if (action === "open-candidate-sidepanel") {
    const candidateId = actionNode.dataset.candidateId;
    const candidate = findCandidateByIdAnywhere(candidateId);
    if (!candidate) return;
    ui.candidates.selectedId = candidate.id;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    void loadCandidateDecisionTimeline(candidate.id);
    renderSection();
    focusCandidateSidePanel();
    return;
  }

  if (action === "open-candidate-from-pool") {
    const candidateId = actionNode.dataset.candidateId;
    const candidate = findCandidateByIdAnywhere(candidateId);
    if (!candidate) return;
    ui.activeSection = "candidates";
    ui.candidates.view = isCandidateDeleted(candidate) ? "deleted" : "active";
    ui.candidates.selectedId = candidate.id;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    void loadCandidateDecisionTimeline(candidate.id);
    ui.candidates.page = 1;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    render();
    focusCandidateSidePanel();
    return;
  }

  if (action === "edit-candidate") {
    const candidateId = actionNode.dataset.candidateId;
    const candidate = findCandidateByIdAnywhere(candidateId);
    if (!candidate) return;
    ui.candidates.selectedId = candidate.id;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    void loadCandidateDecisionTimeline(candidate.id);
    renderSection();
    focusCandidateSidePanel();
    return;
  }

  if (action === "delete-candidate") {
    const candidateId = actionNode.dataset.candidateId;
    if (!candidateId) return;
    void deleteCandidateRecord(candidateId);
    return;
  }

  if (action === "permanently-delete-candidate") {
    const candidateId = actionNode.dataset.candidateId;
    if (!candidateId) return;
    void permanentlyDeleteCandidateRecord(candidateId);
    return;
  }

  if (action === "restore-candidate") {
    const candidateId = actionNode.dataset.candidateId;
    if (!candidateId) return;
    void restoreCandidateRecord(candidateId);
    return;
  }

  if (action === "candidates-view") {
    const nextView = String(actionNode.dataset.view || "active").toLowerCase();
    ui.candidates.view = nextView === "deleted" ? "deleted" : "active";
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    ui.candidates.page = 1;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    renderSection();
    return;
  }

  if (action === "candidates-page-prev") {
    if (ui.candidates.page <= 1) return;
    ui.candidates.page -= 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    renderSection();
    return;
  }

  if (action === "candidates-page-next") {
    if (ui.candidates.page >= getCandidateMaxPageForCurrentView()) return;
    ui.candidates.page += 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    renderSection();
    return;
  }

  if (action === "close-candidate-sidepanel") {
    closeCandidateSidePanel();
    return;
  }

  if (action === "reset-candidate-profile") {
    const candidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
    if (!candidate) return;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    renderSection();
    return;
  }

  if (action === "save-candidate-profile") {
    void saveCandidateProfileDraft();
    return;
  }

  if (action === "download-candidate-json") {
    exportSelectedCandidateProfile();
    return;
  }

  if (action === "preview-candidate-profile") {
    openSelectedCandidateProfilePreview();
    return;
  }

  if (action === "apply-resume-extraction") {
    applySelectedResumeExtractionToDraft();
    return;
  }

  if (action === "preview-candidate-resume") {
    void previewSelectedCandidateResume();
    return;
  }

  if (action === "copy-linkedin-url") {
    copySelectedCandidateLinkedIn();
    return;
  }

  if (action === "copy-resume-link") {
    copySelectedCandidateResumeLink();
    return;
  }

  if (action === "download-candidate-resume") {
    void downloadSelectedCandidateResume();
    return;
  }

  if (action === "reparse-candidate-ai") {
    void reparseCandidateProfileWithAI();
    return;
  }

  if (action === "reset-candidate-pool-filters") {
    ui.candidatePool.skill = "all";
    ui.candidatePool.role = "all";
    ui.candidatePool.source = "all";
    ui.candidatePool.location = "all";
    ui.candidatePool.expMin = "";
    ui.candidatePool.expMax = "";
    renderSection();
    return;
  }

  if (action === "create-job") {
    ui.jobs.mode = "create";
    ui.jobs.createStep = 1;
    ui.jobs.draft = createJobDraft();
    renderSection();
    return;
  }

  if (action === "back-to-jobs" || action === "cancel-job-edit") {
    ui.jobs.mode = "list";
    ui.jobs.createStep = 1;
    ui.jobs.draft = createJobDraft();
    renderSection();
    return;
  }

  if (action === "autofill-job-from-jd") {
    ui.jobs.draft = autofillJobFromJd(ui.jobs.draft);
    ui.jobs.createStep = 2;
    renderSection();
    return;
  }

  if (action === "job-create-next") {
    const step = Number(actionNode.dataset.step || ui.jobs.createStep || 1);
    if (step === 1) {
      const jdText = String(ui.jobs.draft.jdText || "").trim();
      if (!jdText) {
        alert("Paste a job description first, or choose Continue manually.");
        return;
      }
      ui.jobs.draft = autofillJobFromJd(ui.jobs.draft);
      ui.jobs.createStep = 2;
    } else if (step === 2) {
      ui.jobs.createStep = 3;
    }
    renderSection();
    return;
  }

  if (action === "job-create-back") {
    if (ui.jobs.draft.conflict) ui.jobs.draft.conflict = null;
    ui.jobs.createStep = Math.max(1, Number(ui.jobs.createStep || 1) - 1);
    renderSection();
    return;
  }

  if (action === "job-create-manual") {
    ui.jobs.createStep = 2;
    renderSection();
    return;
  }

  if (action === "create-client-inline") {
    const role = normalizeUserRole(getCurrentUser()?.role);
    if (!canCurrentUserAccessFounderWorkspace() && role !== "TA Manager") {
      alert("Only founders and TA Managers can create clients.");
      return;
    }
    const name = prompt("Client name");
    if (!name || !name.trim()) return;
    const cleanName = name.trim();
    const existing = resolveClientName(cleanName);
    if (existing) {
      selectJobClient(existing);
      return;
    }
    const created = {
      id: uid("cli"),
      name: cleanName,
      industry: "General",
      owner: "Admin User",
      createdAt: todayISO()
    };
    state.clients.push(created);
    ui.jobs.draft.clientId = created.id;
    recordActivity("client", `Client created: ${cleanName}`);
    saveAndRender();
    return;
  }

  if (action === "resolve-draft-conflict") {
    const draft = ui.jobs.draft;
    if (draft.conflict) {
      const { latest, edits, overlapping } = draft.conflict;
      if (actionNode.dataset.choice === "latest") overlapping.forEach(key => delete edits[key]);
      adoptUpdatedDraft(latest, edits);
      renderSection();
    }
    return;
  }
  if (action === "save-job-draft") {
    void submitJobDraft("DRAFT");
    return;
  }

  if (action === "edit-job") {
    if (ui.jobs.pendingJob) return;
    const jobId = actionNode.dataset.jobId;
    const job = findById(state.jobs, jobId);
    if (!job) return;
    ui.jobs.draft = createJobDraft(job);
    ui.jobs.draft.original = job;
    ui.jobs.mode = "create";
    ui.jobs.createStep = 2;
    if (ui.activeSection === "jobs") renderSection();
    else goToSection("jobs");
    document.querySelector(".jobs-create-header")?.scrollIntoView({ block: "start" });
    return;
  }

  if (action === "run-job-ai-shortlist") {
    void runJobAiShortlist(actionNode.dataset.jobId || "");
    return;
  }

  if (action === "run-jd-candidate-match") {
    void runJdCandidateMatch(false);
    return;
  }

  if (action === "refine-jd-candidate-match") {
    void runJdCandidateMatch(true);
    return;
  }

  if (action === "question-jd-candidates") {
    void askJdCandidateQuestion();
    return;
  }

  if (action === "clear-jd-candidate-match") {
    if (ui.jobs.jdMatch.loading) return;
    ui.jobs.jdMatch = { jobDescription: "", followUp: "", question: "", refinements: [], conversation: [], results: null, explanation: "", error: "", loading: false };
    renderSection();
    return;
  }

  if (action === "open-job-shortlist-candidate") {
    const candidate = findCandidateByIdAnywhere(actionNode.dataset.candidateId);
    if (!candidate) return;
    ui.activeSection = "candidates";
    ui.candidates.selectedId = candidate.id;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    void loadCandidateDecisionTimeline(candidate.id);
    render();
    focusCandidateSidePanel();
    return;
  }

  if (action === "record-job-shortlist-decision") {
    void recordJobShortlistDecision({
      candidateId: actionNode.dataset.candidateId || "",
      jobId: actionNode.dataset.jobId || "",
      decision: actionNode.dataset.decision || ""
    });
    return;
  }

  if (action === "duplicate-job") {
    void duplicateJobViaApi(actionNode.dataset.jobId || "");
    return;
  }

  if (action === "archive-job") {
    void archiveJobViaApi(actionNode.dataset.jobId || "");
    return;
  }

  if (action === "delete-job-permanently") {
    void permanentlyDeleteJobViaApi(actionNode.dataset.jobId || "");
    return;
  }

  if (action === "build-job-candidate-pool") {
    void createCandidatePoolFromJob(actionNode.dataset.jobId || "");
    return;
  }

  if (action === "build-insight-candidate-pool") {
    void createCandidatePoolFromInsight(actionNode.dataset.insightKey || "");
    return;
  }

  if (action === "refresh-job-insights") {
    invalidateJobInsights();
    void loadJobInsights();
    return;
  }

  if (action === "sheet-toggle" && ui.jobs.sheetReview) {
    ui.jobs.sheetReview.expanded = !ui.jobs.sheetReview.expanded;
    renderSection();
    return;
  }
  if (action === "sheet-retry") {
    void refreshRequirementSheet();
    return;
  }
  if (action === "sheet-sync") {
    void refreshRequirementSheet({ action: "sync" });
    return;
  }
  if (action === "inspect-sheet-change") {
    showSheetReview(actionNode.dataset.jobId);
    return;
  }
  if (action === "sheet-review" || action === "sheet-apply-jd") {
    const view = ui.jobs.sheetReview;
    const item = view?.data?.items.find(row => row.id === actionNode.dataset.reqId);
    if (!item || view.loading || item.revision !== actionNode.dataset.revision ||
        item.jobRevision !== actionNode.dataset.jobRevision || !canManageRequirements()) return;
    const apply = action === "sheet-apply-jd";
    if (apply && !item.canApplyJd) return;
    const message = apply ? "Replace the JD in draft " + item.id + " with the sheet text shown? The draft will still need approval."
      : "Keep the current ATS values for " + item.id + " and mark the changes reviewed? No sheet text will be copied.";
    if (confirm(message)) {
      void refreshRequirementSheet({ action: apply ? "apply-jd" : "review", id: item.id, revision: item.revision, jobRevision: item.jobRevision });
    }
    return;
  }
  if (action === "open-titan-intake-review") {
    void loadTitanIntakeReview();
    return;
  }
  if (action === "close-titan-intake-review") {
    ui.jobs.titanReview = null;
    renderSection();
    return;
  }
  if (action === "view-job-audit") {
    void loadJobAudit(actionNode.dataset.jobId || "");
    return;
  }

  if (action === "close-job-audit") {
    ui.jobs.auditJobId = "";
    ui.jobs.auditEntries = [];
    renderSection();
    return;
  }

  if (action === "add-job-location") {
    addJobLocationFromInput();
    return;
  }

  if (action === "remove-job-location") {
    const location = actionNode.dataset.location || "";
    ui.jobs.draft.locations = (ui.jobs.draft.locations || []).filter((item) => String(item).toLowerCase() !== location.toLowerCase());
    renderSection();
    return;
  }

  if (action === "add-job-timezone") {
    addJobTimeZoneFromInput();
    return;
  }

  if (action === "remove-job-timezone") {
    const timeZone = actionNode.dataset.timeZone || "";
    ui.jobs.draft.supportedTimeZones = (ui.jobs.draft.supportedTimeZones || []).filter((item) => String(item) !== timeZone);
    renderSection();
    return;
  }

  if (action === "add-job-skill") {
    const skillType = actionNode.dataset.skillType;
    if (!skillType) return;
    addJobSkillFromInput(skillType);
    return;
  }

  if (action === "remove-job-skill") {
    const skillType = actionNode.dataset.skillType;
    const skill = actionNode.dataset.skill;
    if (!skillType || !skill) return;
    removeJobSkill(skillType, skill);
    renderSection();
  }
}

function onSectionChange(event) {
  if (event.target.matches("[data-missing-cv-file]")) {
    const queue = ui.missingCVs;
    const candidate = queue?.rows?.find(row => row.id === event.target.dataset.missingCvFile);
    const file = event.target.files?.[0];
    if (!candidate || !file || queue.saving) return;
    queue.error = "";
    queue.message = "";
    queue.selection = null;
    if (!/\.(pdf|docx)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
      queue.error = "Choose a PDF or DOCX CV up to 10 MB.";
    } else {
      queue.selection = { candidate, file };
    }
    return renderSection();
  }
  if (event.target.matches("#recruiterFolder")) return previewRecruiterFolder(event.target.files);
  if (event.target.matches("[data-folder-file]") && ui.cvFolder && !ui.cvFolder.batch) {
    const i=Number(event.target.dataset.folderFile);
    if (event.target.checked) ui.cvFolder.excluded.delete(i);
    else ui.cvFolder.excluded.add(i);
    const container=event.target.closest(".folder-files");
    const top=container.scrollTop;
    renderSection();
    const replacement=document.querySelector(".folder-files");
    if (replacement) replacement.scrollTop=top;
    return;
  }
  if (ui.agents && event.target.matches("[data-agent-filter]")) {
    const field = event.target.dataset.agentFilter;
    if (["uploader", "status", "group", "attention"].includes(field)) ui.agents[field] = event.target.value;
    ui.agents.limit = 20;
    renderSection();
    return;
  }
  if (ui.mockSearch && event.target.matches("[data-agent-skill]")) {
    const skill = event.target.value;
    if (!skill || ui.mockSearch.loading) return;
    ui.mockSearch.query = (ui.mockSearch.query.trim() + "\nMandatory: " + skill).trim();
    ui.mockSearch.data = null;
    ui.mockSearch.error = "";
    renderSection();
    return;
  }
  if (ui.mockSearch && event.target.matches("[data-cv-file]")) {
    if (event.target.files?.[0]) void runMockSearch(event.target.files[0]);
    return;
  }
  if (ui.mockSearch && event.target.matches("[data-cv-rubric]")) {
    ui.mockSearch.rubric = event.target.value;
    ui.mockSearch.data = null;
    renderSection();
    return;
  }
  if (event.target.matches("[data-finance-workdays]")) {
    setFinanceWorkdayDraftValue(event.target.dataset.placementId || event.target.dataset.candidateId, event.target.dataset.monthKey, event.target.value);
    return;
  }

  if (event.target.matches("[data-finance-field]")) {
    setFinanceEditDraftValue(event.target.closest("[data-finance-placement-id]")?.dataset.financePlacementId || event.target.dataset.candidateId, event.target.dataset.financeField, event.target.value);
    return;
  }

  if (event.target.matches("#bulkUploadSpreadsheetInput")) {
    void previewBulkImport(event.target.files);
    event.target.value = "";
    return;
  }

  if (
    event.target.matches("#bulkUploadInput") ||
    event.target.matches("#bulkUploadCvInput") ||
    event.target.matches("#bulkUploadCsvInput")
  ) {
    handleBulkUploadFiles(event.target.files);
    event.target.value = "";
    return;
  }

  if (event.target.matches("[data-action='pipeline-filter']")) {
    ui.pipelineFilter = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='pipeline-recruiter-filter']")) {
    ui.pipelineRecruiterFilter = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='pipeline-job-filter']")) {
    ui.pipelineJobFilter = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-pool-skill']")) {
    ui.candidatePool.skill = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-pool-role']")) {
    ui.candidatePool.role = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-pool-source']")) {
    ui.candidatePool.source = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-pool-location']")) {
    ui.candidatePool.location = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidates-sort-by']")) {
    ui.candidates.sortBy = normalizeCandidateSortBy(event.target.value);
    ui.candidates.page = 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidates-sort-dir']")) {
    ui.candidates.sortDir = normalizeCandidateSortDir(event.target.value);
    ui.candidates.page = 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidates-page-size']")) {
    ui.candidates.limit = normalizeCandidatePageSize(event.target.value);
    ui.candidates.page = 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidates-work-queue']")) {
    ui.candidates.workQueue = event.target.value || "all";
    ui.candidates.page = 1;
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-saved-view']")) {
    const savedView = ui.candidates.savedViews.find((item) => item.id === event.target.value);
    if (savedView) applyCandidateView(savedView);
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-bulk-field']")) {
    ui.candidates.bulkField = event.target.value || "jobId";
    ui.candidates.bulkValue = "";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-bulk-value']")) {
    ui.candidates.bulkValue = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='candidate-quick-field']")) {
    const candidateId = event.target.dataset.candidateId;
    const field = event.target.dataset.field;
    if (candidateId && field) void quickUpdateCandidate(candidateId, field, event.target.value);
    return;
  }

  if (event.target.matches("[data-action='move-stage']")) {
    const candidateId = event.target.dataset.candidateId;
    const nextStage = event.target.value;
    const candidate = findCandidateByIdAnywhere(candidateId);
    if (candidate) event.target.value = candidate.stage;
    openStageMovementDialog(candidateId, nextStage);
    return;
  }

  if (event.target.matches("[data-action='candidate-profile-field']")) {
    if (!ui.candidates.editDraft) return;
    const field = event.target.dataset.field;
    if (!field) return;
    ui.candidates.editDraft[field] = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='candidate-resume-file']")) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void uploadSelectedCandidateResume(file);
    return;
  }

  if (event.target.matches("[data-action='user-profile-field']")) {
    if (!ui.users.editDraft) return;
    const field = event.target.dataset.field;
    if (!field) return;
    ui.users.editDraft[field] = event.target.value;
    if (field === "role") {
      const draft = ui.users.editDraft;
      const current = findById(state.users, ui.users.selectedId);
      if (current && !isEligibleReportingManager(findById(state.users, draft.managerId), current.id, draft.role)) draft.managerId = "";
      const fieldNode = document.getElementById("user_managerId")?.closest(".dialog-field");
      if (fieldNode && current) fieldNode.outerHTML = userManagerSelectField(draft, current);
    }
    return;
  }

  if (event.target.matches("[data-action='user-reset-password']")) {
    ui.users.resetPassword = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='jobs-status-filter']")) {
    ui.jobs.statusFilter = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='finance-period-filter']")) {
    ui.revenue.period = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='finance-client-filter']")) {
    ui.revenue.clientId = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='finance-recruiter-filter']")) {
    ui.revenue.recruiter = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='finance-candidate-filter']")) {
    ui.revenue.candidateId = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='finance-contract-status-filter']")) {
    ui.revenue.contractStatus = event.target.value || "all";
    renderSection();
    return;
  }

  if (event.target.matches("[data-finance-filter]")) {
    const field = event.target.dataset.financeFilter;
    if (["team", "placementType", "statusBasis", "issue"].includes(field)) ui.revenue[field] = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-performance-filter]")) {
    const field = event.target.dataset.performanceFilter;
    if (["period", "team", "recruiter", "clientId", "jobId", "stage"].includes(field)) ui.performance[field] = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='jobs-client-filter']")) {
    ui.jobs.clientFilter = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='job-status-change']")) {
    const jobId = event.target.dataset.jobId || "";
    const status = event.target.value;
    void changeJobStatusViaApi(jobId, status);
    return;
  }

  if (event.target.matches("[data-action='job-client']")) {
    selectJobClient(jobClientSelection(event.target.value));
    return;
  }

  if (event.target.matches("[data-action='job-assigned-recruiter']")) {
    ui.jobs.draft.assignedRecruiterId = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-primary-timezone']")) {
    ui.jobs.draft.primaryTimeZone = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-supported-timezone-entry']")) {
    ui.jobs.draft.timeZoneEntry = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-remote-scope']")) {
    ui.jobs.draft.remoteScope = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-priority']")) {
    ui.jobs.draft.priority = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-visibility-scope']")) {
    ui.jobs.draft.visibilityScope = event.target.value === "ORGANIZATION" ? "ORGANIZATION" : "DIRECT_TEAM";
    return;
  }

  if (event.target.matches("[data-action='job-work-mode']")) {
    ui.jobs.draft.workMode = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='job-type']")) {
    ui.jobs.draft.jobType = normalizeJobType(event.target.value);
    ui.jobs.draft.billingRateType = normalizeBillingRateType(ui.jobs.draft.billingRateType);
    return;
  }

  if (event.target.matches("[data-action='job-billing-rate-type']")) {
    ui.jobs.draft.billingRateType = normalizeBillingRateType(event.target.value);
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='job-currency']")) {
    ui.jobs.draft.currency = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-ctc-not-disclosed']")) {
    ui.jobs.draft.ctcNotDisclosed = event.target.checked;
    if (event.target.checked) {
      ui.jobs.draft.ctcMin = "";
      ui.jobs.draft.ctcMax = "";
    }
    renderSection();
  }
}

function onSectionInput(event) {
  if (ui.mockSearch && event.target.matches("[data-cv-query]")) {
    ui.mockSearch.query = event.target.value;
    ui.mockSearch.data = null;
    ui.mockSearch.error = "";
    document.querySelector("[data-cv-results]")?.replaceChildren();
    return;
  }
  if (event.target.matches("[data-jd-match-input]")) {
    const field = event.target.dataset.jdMatchInput;
    if (["jobDescription", "followUp", "question"].includes(field)) ui.jobs.jdMatch[field] = event.target.value;
    return;
  }

  if (event.target.matches("[data-finance-workdays]")) {
    setFinanceWorkdayDraftValue(event.target.dataset.placementId || event.target.dataset.candidateId, event.target.dataset.monthKey, event.target.value);
    return;
  }

  if (event.target.matches("[data-finance-field]")) {
    setFinanceEditDraftValue(event.target.closest("[data-finance-placement-id]")?.dataset.financePlacementId || event.target.dataset.candidateId, event.target.dataset.financeField, event.target.value);
    return;
  }

  if (event.target.matches("[data-action='candidate-note-draft']")) {
    ui.candidates.noteDraft = event.target.value;
    return;
  }

  if (event.target.matches("#aiMatchJdInput")) {
    ui.aiMatch.jdText = event.target.value;
    return;
  }

  if (event.target.matches("#aiMatchKeywordsInput")) {
    ui.aiMatch.keywordText = event.target.value;
    return;
  }

  if (event.target.matches("#myLlmPrompt")) {
    ui.aiMatch.prompt = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='candidate-pool-exp-min']")) {
    ui.candidatePool.expMin = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='candidate-pool-exp-max']")) {
    ui.candidatePool.expMax = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='jobs-search']")) {
    ui.jobs.search = event.target.value;
    renderSection();
    return;
  }

  if (event.target.matches("[data-action='job-jd-text']")) {
    ui.jobs.draft.jdText = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-title']")) {
    ui.jobs.draft.title = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-location-entry']")) {
    ui.jobs.draft.locationEntry = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-country']")) {
    ui.jobs.draft.country = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-state']")) {
    ui.jobs.draft.state = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-city']")) {
    ui.jobs.draft.city = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-working-hours']")) {
    ui.jobs.draft.workingHours = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-timezone-overlap']")) {
    ui.jobs.draft.minTimeZoneOverlap = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-openings']")) {
    ui.jobs.draft.openings = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-exp-min']")) {
    ui.jobs.draft.expMin = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-exp-max']")) {
    ui.jobs.draft.expMax = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-ctc-min']")) {
    ui.jobs.draft.ctcMin = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-ctc-max']")) {
    ui.jobs.draft.ctcMax = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-rate-min']")) {
    ui.jobs.draft.rateMin = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='job-rate-max']")) {
    ui.jobs.draft.rateMax = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='candidate-profile-field']")) {
    if (!ui.candidates.editDraft) return;
    const field = event.target.dataset.field;
    if (!field) return;
    ui.candidates.editDraft[field] = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='user-profile-field']")) {
    if (!ui.users.editDraft) return;
    const field = event.target.dataset.field;
    if (!field) return;
    ui.users.editDraft[field] = event.target.value;
    return;
  }

  if (event.target.matches("[data-action='user-reset-password']")) {
    ui.users.resetPassword = event.target.value;
    return;
  }
}

function onSectionKeydown(event) {
  if (event.target.matches("[data-action='message-draft']") && event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    void sendMessagingMessage();
    return;
  }
  if (event.key === "Escape" && ui.activeSection === "candidates" && ui.candidates.selectedId) {
    event.preventDefault();
    closeCandidateSidePanel();
    return;
  }

  if (event.target.matches(".pipeline-board") && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
    event.preventDefault();
    scrollPipelineBoard(event.key === "ArrowLeft" ? "left" : "right");
    return;
  }

  if (event.target.matches("[data-dropzone='bulk-upload']")) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openBulkPicker("all");
    return;
  }

  if (event.target.matches("#aiMatchJdInput") || event.target.matches("#aiMatchKeywordsInput")) {
    if (!(event.key === "Enter" && (event.metaKey || event.ctrlKey))) return;
    event.preventDefault();
    void submitAiMatchMiniForm();
    return;
  }

  if (event.target.matches("#myLlmPrompt")) {
    if (!(event.key === "Enter" && (event.metaKey || event.ctrlKey))) return;
    event.preventDefault();
    void submitMyLlmPrompt();
    return;
  }

  if (event.target.matches("[data-action='open-candidate-sidepanel']")) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const candidateId = event.target.dataset.candidateId;
    const candidate = findCandidateByIdAnywhere(candidateId);
    if (!candidate) return;
    ui.candidates.selectedId = candidate.id;
    ui.candidates.editDraft = candidateDraftFromRecord(candidate);
    void loadCandidateDecisionTimeline(candidate.id);
    renderSection();
    focusCandidateSidePanel();
    return;
  }

  if (event.target.matches("[data-action='job-location-entry']") && event.key === "Enter") {
    event.preventDefault();
    addJobLocationFromInput();
    return;
  }

  if (!event.target.matches("[data-action='job-skill-input']")) return;
  if (event.key !== "Enter") return;
  event.preventDefault();
  const skillType = event.target.dataset.skillType;
  if (!skillType) return;
  addJobSkillFromInput(skillType);
}

function scrollPipelineBoard(direction) {
  const board = el.sectionContainer?.querySelector(".pipeline-board");
  if (!board) return;
  const step = Math.max(280, Math.round(board.clientWidth * 0.78));
  board.scrollBy({ left: direction === "left" ? -step : step, behavior: "smooth" });
  board.focus({ preventScroll: true });
}

function onSectionWheel(event) {
  const board = event.target.closest(".pipeline-board");
  if (!board || board.scrollWidth <= board.clientWidth) return;

  const horizontalIntent = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
  const overScrollableColumn = Boolean(event.target.closest(".pipeline-col"));
  if (!horizontalIntent && overScrollableColumn) return;

  const delta = horizontalIntent && event.deltaX ? event.deltaX : event.deltaY;
  if (!delta) return;
  event.preventDefault();
  board.scrollLeft += delta;
}

function onSectionPointerDown(event) {
  if (event.button !== 0) return;
  const board = event.target.closest(".pipeline-board");
  if (!board || board.scrollWidth <= board.clientWidth) return;
  if (event.target.closest("button, a, input, select, textarea, .pipeline-item")) return;

  pipelineDragState = {
    board,
    pointerId: event.pointerId,
    startX: event.clientX,
    startScrollLeft: board.scrollLeft
  };
  board.setPointerCapture?.(event.pointerId);
  board.classList.add("is-dragging");
}

function onSectionPointerMove(event) {
  if (!pipelineDragState || pipelineDragState.pointerId !== event.pointerId) return;
  const distance = event.clientX - pipelineDragState.startX;
  if (Math.abs(distance) > 3) event.preventDefault();
  pipelineDragState.board.scrollLeft = pipelineDragState.startScrollLeft - distance;
}

function endPipelinePointerScroll(event) {
  if (!pipelineDragState || pipelineDragState.pointerId !== event.pointerId) return;
  pipelineDragState.board.releasePointerCapture?.(event.pointerId);
  pipelineDragState.board.classList.remove("is-dragging");
  pipelineDragState = null;
}

function onSectionDragOver(event) {
  const dropzone = event.target.closest("[data-dropzone='bulk-upload']");
  if (!dropzone) return;
  event.preventDefault();
  dropzone.classList.add("is-dragover");
}

function onSectionDragLeave(event) {
  const dropzone = event.target.closest("[data-dropzone='bulk-upload']");
  if (!dropzone) return;

  const relatedTarget = event.relatedTarget;
  if (relatedTarget && dropzone.contains(relatedTarget)) return;
  dropzone.classList.remove("is-dragover");
}

function onSectionDrop(event) {
  const dropzone = event.target.closest("[data-dropzone='bulk-upload']");
  if (!dropzone) return;
  event.preventDefault();
  dropzone.classList.remove("is-dragover");
  handleBulkUploadFiles(event.dataTransfer?.files);
}

function render(options = {}) {
  const scrollSnapshot = options.preserveScroll ? captureWorkspaceScrollState() : null;
  enforceActiveSectionAccess();
  renderNav();
  renderToolbar();
  renderSection();
  renderNotificationCenter();
  renderApiStatus();
  renderCurrentUserCard();
  renderLoginState();
  el.usageCandidates.textContent = String(getVisibleCandidateCount());
  if (scrollSnapshot) {
    window.requestAnimationFrame(() => restoreWorkspaceScrollState(scrollSnapshot));
  }
}

function captureWorkspaceScrollState() {
  const selectors = [".table-wrap", ".candidate-side-panel", ".pipeline-board", ".pipeline-col", "[data-scroll-preserve]"];
  const nested = selectors.flatMap((selector) =>
    Array.from(document.querySelectorAll(selector)).map((node, index) => ({
      selector,
      index,
      top: node.scrollTop,
      left: node.scrollLeft
    }))
  );

  return { windowX: window.scrollX, windowY: window.scrollY, nested };
}

function restoreWorkspaceScrollState(snapshot) {
  if (!snapshot) return;
  window.scrollTo({ left: snapshot.windowX, top: snapshot.windowY, behavior: "instant" });
  snapshot.nested.forEach((position) => {
    const node = document.querySelectorAll(position.selector)?.[position.index];
    if (!node) return;
    node.scrollLeft = position.left;
    node.scrollTop = position.top;
  });
}

function renderNotificationCenter() {
  if (!el.notificationCenter) return;
  el.notificationCenter.hidden = BD_SECTIONS.includes(ui.activeSection);
  if (!isAuthenticated() || el.notificationCenter.hidden) {
    el.notificationCenter.innerHTML = "";
    return;
  }

  const notifications = getPendingFounderReviewNotifications();
  const canRate = canCurrentUserSubmitFounderReview();
  const isOpen = Boolean(ui.notifications.open);

  el.notificationCenter.classList.toggle("is-open", isOpen);
  el.notificationCenter.innerHTML = `
    <button
      class="notification-bell ${notifications.length ? "has-alerts" : ""}"
      type="button"
      data-notification-action="toggle"
      aria-label="${notifications.length ? `${notifications.length} candidate ratings pending` : "No candidate ratings pending"}"
      aria-expanded="${isOpen ? "true" : "false"}"
    >
      <span aria-hidden="true">🔔</span>
      ${notifications.length ? `<strong>${notifications.length > 99 ? "99+" : notifications.length}</strong>` : ""}
    </button>
    ${
      isOpen
        ? `<section class="notification-panel" role="dialog" aria-label="Founder candidate rating actions">
            <header class="notification-panel-head">
              <div>
                <p class="jobs-eyebrow">Action centre</p>
                <h2>Candidate ratings</h2>
              </div>
              <button class="ghost-icon" type="button" data-notification-action="close" aria-label="Close notifications">×</button>
            </header>
            <p class="notification-summary">${notifications.length} candidate${notifications.length === 1 ? " requires" : "s require"} CEO/MD review.</p>
            <div class="notification-list" data-scroll-preserve>
              ${
                notifications.length
                  ? notifications.map((item) => renderFounderReviewNotification(item, canRate)).join("")
                  : `<div class="notification-empty"><strong>All caught up</strong><span>No submitted candidate is waiting for a founder rating.</span></div>`
              }
            </div>
          </section>`
        : ""
    }
  `;
}

function renderFounderReviewNotification(item, canRate) {
  const draft = ui.notifications.drafts[item.review.id] || { rating: "", notes: "" };
  const job = findById(state.jobs, item.candidate.jobId);
  const isSubmitting = ui.notifications.submittingReviewId === item.review.id;

  return `
    <article class="notification-card">
      <div class="notification-card-head">
        <div>
          <strong>${escapeHtml(item.candidate.name || "Candidate")}</strong>
          <span>${escapeHtml(job?.title || item.candidate.currentRole || "Unassigned role")}</span>
        </div>
        <span class="notification-stage">${escapeHtml(item.review.stage)}</span>
      </div>
      <p>Moved by ${escapeHtml(item.review.requestedBy?.name || item.candidate.recruiter || "Recruiter")} · ${escapeHtml(formatShortDate(item.review.requestedAt))}</p>
      <button class="notification-link" type="button" data-notification-action="open-candidate" data-candidate-id="${escapeHtml(item.candidate.id)}">View candidate profile</button>
      ${
        canRate
          ? `<div class="notification-rating-grid">
              <label>
                <span>CEO/MD rating *</span>
                <select data-notification-field="rating" data-review-id="${escapeHtml(item.review.id)}">
                  <option value="">Select 1–10</option>
                  ${Array.from({ length: 10 }, (_, index) => index + 1)
                    .map((rating) => `<option value="${rating}" ${String(draft.rating) === String(rating) ? "selected" : ""}>${rating}/10</option>`)
                    .join("")}
                </select>
              </label>
              <label>
                <span>Review note</span>
                <textarea rows="2" maxlength="500" data-notification-field="notes" data-review-id="${escapeHtml(item.review.id)}" placeholder="Strengths, risks, or next action">${escapeHtml(draft.notes || "")}</textarea>
              </label>
              <button class="tool-btn primary" type="button" data-notification-action="submit-rating" data-review-id="${escapeHtml(item.review.id)}" data-candidate-id="${escapeHtml(item.candidate.id)}" ${isSubmitting ? "disabled" : ""}>
                ${isSubmitting ? "Saving…" : "Submit rating"}
              </button>
            </div>`
          : `<p class="notification-awaiting">CEO or Managing Director rating is pending.</p>`
      }
    </article>
  `;
}

function getPendingFounderReviewNotifications() {
  return state.candidates
    .filter((candidate) => !isCandidateDeleted(candidate))
    .flatMap((candidate) =>
      getCandidateFounderReviewRequests(candidate)
        .filter((review) => review.status === "PENDING")
        .map((review) => ({ candidate, review }))
    )
    .sort((left, right) => right.review.requestedAt.localeCompare(left.review.requestedAt));
}

function getCandidateFounderReviewRequests(candidate) {
  const parsedData = candidate?.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? candidate.parsedData
    : {};
  return (Array.isArray(parsedData.founderReviewRequests) ? parsedData.founderReviewRequests : [])
    .filter((item) => item && typeof item === "object" && item.id)
    .map((item) => ({
      ...item,
      id: String(item.id),
      candidateId: String(item.candidateId || candidate.id),
      stage: String(item.stage || candidate.stage || "Submitted"),
      status: String(item.status || "PENDING").toUpperCase() === "COMPLETED" ? "COMPLETED" : "PENDING",
      requestedAt: String(item.requestedAt || candidate.updatedAt || candidate.createdAt || ""),
      requestedBy: item.requestedBy && typeof item.requestedBy === "object" ? item.requestedBy : {}
    }));
}

function canCurrentUserSubmitFounderReview() {
  const role = normalizeUserRole(getCurrentUser()?.role);
  return role === "CEO" || role === "Managing Director";
}

function onNotificationInput(event) {
  const field = event.target.dataset.notificationField;
  const reviewId = String(event.target.dataset.reviewId || "");
  if (!field || !reviewId) return;
  const current = ui.notifications.drafts[reviewId] || { rating: "", notes: "" };
  ui.notifications.drafts[reviewId] = { ...current, [field]: event.target.value };
}

function onNotificationClick(event) {
  const actionNode = event.target.closest("[data-notification-action]");
  if (!actionNode) return;
  const action = actionNode.dataset.notificationAction;

  if (action === "toggle") {
    ui.notifications.open = !ui.notifications.open;
    renderNotificationCenter();
    return;
  }
  if (action === "close") {
    ui.notifications.open = false;
    renderNotificationCenter();
    return;
  }
  if (action === "open-candidate") {
    openCandidateFromNotification(actionNode.dataset.candidateId);
    return;
  }
  if (action === "submit-rating") {
    void submitFounderReviewRating(actionNode.dataset.candidateId, actionNode.dataset.reviewId);
  }
}

function openCandidateFromNotification(candidateId) {
  const candidate = findCandidateByIdAnywhere(candidateId);
  if (!candidate) return;
  ui.activeSection = "candidates";
  ui.candidates.view = isCandidateDeleted(candidate) ? "deleted" : "active";
  ui.candidates.selectedId = candidate.id;
  ui.candidates.editDraft = candidateDraftFromRecord(candidate);
  void loadCandidateDecisionTimeline(candidate.id);
  ui.notifications.open = false;
  render();
  focusCandidateSidePanel();
}

async function submitFounderReviewRating(candidateId, reviewId) {
  if (!canCurrentUserSubmitFounderReview()) {
    alert("Only the CEO or Managing Director can submit candidate ratings.");
    return;
  }
  const draft = ui.notifications.drafts[reviewId] || {};
  const rating = Number(draft.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 10) {
    alert("Select a candidate rating between 1 and 10.");
    return;
  }

  ui.notifications.submittingReviewId = reviewId;
  renderNotificationCenter();
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.founderReview(candidateId)), {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ reviewId, rating, notes: String(draft.notes || "").trim() })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      throw new Error(payload?.error?.message || "Candidate rating could not be saved.");
    }

    const updated = mapApiCandidateToLocal(payload.candidate);
    upsertCandidateInState(updated);
    invalidateCandidateDecisionTimeline(updated.id);
    delete ui.notifications.drafts[reviewId];
    recordActivity("candidate", `Founder rating completed for ${updated.name}: ${rating}/10`, {
      action: "candidate.founder-rating",
      candidateId: updated.id,
      reviewId,
      rating
    });
    saveAndRender();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Candidate rating could not be saved.");
  } finally {
    ui.notifications.submittingReviewId = "";
    renderNotificationCenter();
  }
}

function renderCurrentUserCard() {
  const currentUser = getCurrentUser();
  if (!el.currentUserName || !el.currentUserEmail) return;
  el.currentUserName.textContent = currentUser ? `${currentUser.name} (${currentUser.role})` : "No active user";
  el.currentUserEmail.textContent = currentUser ? currentUser.email : "CEO / Managing Director required";
}

function renderNav() {
  const allowedSections = getAllowedSectionsForCurrentUser();
  el.navButtons.forEach((button) => {
    const section = String(button.dataset.section || "");
    const isAllowed = allowedSections.has(section);
    button.classList.toggle("is-hidden-by-role", !isAllowed);
    button.classList.toggle("is-active", isAllowed && section === ui.activeSection);
  });
}

function enforceActiveSectionAccess() {
  if (!isAuthenticated()) return;
  const allowedSections = getAllowedSectionsForCurrentUser();
  if (!allowedSections.has(ui.activeSection)) {
    ui.activeSection = BD_ROLES.has(auth.user?.role) ? "bd" : "dashboard";
  }
}

function getAllowedSectionsForCurrentUser() {
  if (!isAuthenticated()) {
    return new Set(["dashboard"]);
  }

  const founderSections = new Set([
    "dashboard",
    "candidates",
    "candidate-pool",
    "clients",
    "jobs",
    "pipeline",
    "interviews",
    "bulk-upload",
    "users",
    "team-dashboard",
    "diagnostics",
    "recruiter-performance",
    "leaderboard",
    "activity-log"
  ]);
  const recruiterSections = new Set([
    "dashboard",
    "candidates",
    "candidate-pool",
    "jobs",
    "pipeline",
    "interviews",
    "bulk-upload",
    "recruiter-performance"
  ]);
  const managerSections = new Set([
    ...recruiterSections,
    "clients",
    "team-dashboard",
    "leaderboard",
    "activity-log"
  ]);
  const viewerSections = new Set([
    "dashboard",
    "candidates",
    "candidate-pool",
    "jobs",
    "pipeline",
    "interviews",
    "recruiter-performance"
  ]);

  const role = normalizeUserRole(getCurrentUser()?.role);
  if (BD_ROLES.has(role)) return new Set(BD_SECTIONS);
  if (ui.agents && canOpenAgentCentre()) founderSections.add("ai-agents");
  if (canCurrentUserAccessExecutiveFinance()) return new Set([...founderSections, "revenue", ...BD_SECTIONS]);
  if (canCurrentUserAccessFounderWorkspace()) return founderSections;
  if (READ_ONLY_ROLES.has(role)) return viewerSections;
  if (role === "TA Manager") return managerSections;
  return recruiterSections;
}

function renderToolbar() {
  const config = SECTION_CONFIG[ui.activeSection];
  el.pageTitle.textContent = config.title;
  const business = BD_SECTIONS.includes(ui.activeSection);
  el.layout?.classList.toggle("bd-open", business);
  el.searchInput.hidden = business || ui.activeSection === "ai-agents";
  if (el.periodFilter) el.periodFilter.hidden = business || ["ai-agents", "revenue", "recruiter-performance", "leaderboard", "team-dashboard"].includes(ui.activeSection);
  el.searchInput.placeholder = canCurrentUserAccessFounderWorkspace()
    ? "Search candidates, jobs, clients"
    : "Search my candidates and assigned jobs";

  if (ui.activeSection === "jobs") {
    const canCreateJob = canCurrentUserWriteRecords();
    el.newRecordBtn.hidden = !canCreateJob;
    el.newRecordBtn.disabled = !canCreateJob;
    el.newRecordBtn.textContent = "Create Job";
    return;
  }

  const schema = FORM_SCHEMAS[config.entity || ""];
  const addable = Boolean(schema) && canCurrentUserWriteRecords() && (config.entity !== "users" || canCurrentUserManageUsers());

  el.newRecordBtn.hidden = !addable;
  el.newRecordBtn.disabled = !addable;
  el.newRecordBtn.textContent = addable ? `Add ${singularLabel(config.title)}` : "Create";
}

// Load this workspace only after access checks. Never persist the BD
// snapshot or its contacts to the legacy browser-state cache.
function loadBDModule(key) {
  const name = bdModules[key];
  if (window[name]) return Promise.resolve(window[name]);
  if (!bdScripts.has(key)) {
    const script = document.createElement("script");
    script.src = "/" + key + ".js";
    const ready = new Promise((resolve, reject) => {
      script.onload = () => window[name] ? resolve(window[name]) : reject();
      script.onerror = reject;
    });
    bdScripts.set(key, ready.catch(error => {
      bdScripts.delete(key);
      script.remove();
      throw error;
    }));
    document.head.appendChild(script);
  }
  return bdScripts.get(key);
}

function leaveBDWorkspace() {
  bdView?.module?.unmount();
  bdView = undefined;
  bdAccountId = "";
}

function openBDWorkspace(section) {
  const session = auth.token;
  const root = el.sectionContainer;
  if (bdView?.session === session && bdView.section === section && bdView.role === auth.user.role) return;
  const accountId = section === "bd-agreements" ? bdAccountId : "";
  leaveBDWorkspace();
  const view = { session, section, role: auth.user.role };
  bdView = view;
  const current = () => bdView === view && session === auth.token && isAuthenticated() && section === ui.activeSection;
  const navigate = (target, id = "") => {
    if (!current()) return;
    if (target === "revenue") {
      if (!canCurrentUserAccessExecutiveFinance() || !id) return;
      ui.revenue = { period: "fytd", clientId: id, recruiter: "all", team: "all", candidateId: "all", placementType: "all", contractStatus: "all", statusBasis: "today", issue: "all", view: "overview" };
      ui.search = "";
      if (el.searchInput) el.searchInput.value = "";
    }
    bdAccountId = target === "bd-agreements" ? id : "";
    goToSection(target);
  };
  // Reuse the same recognized totals as Revenue. No financial data passes
  // through the BD endpoint, reports, stored snapshots or target calculations.
  function clientContribution(id) {
    if (!current() || !canCurrentUserAccessExecutiveFinance() || !id) return null;
    const finance = getFinanceContext({ period: "fytd", ignoreFilters: true });
    const row = finance.clients.find(client => client.key === id);
    return {
      label: finance.selectedPeriodLabel,
      revenue: formatCurrency(row?.revenue ?? 0),
      share: finance.total.revenue ? formatPercent(row?.revenueShare ?? 0) : "—",
      margin: formatCurrency(row?.margin ?? 0)
    };
  }
  async function request(body) {
    if (!current()) throw new Error("Session changed.");
    const response = await fetch(buildApiUrl("/api/bd"), {
      method: body ? "POST" : "GET",
      headers: getAuthHeaders({ Accept: "application/json", "Content-Type": "application/json" }),
      cache: "no-store",
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json().catch(() => null);
    if (!current()) throw new Error("Session changed.");
    if (response.status === 401) {
      void logoutCurrentUser();
      throw new Error("Sign in again.");
    }
    if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || "Could not load Business Development.");
    return payload.data;
  }
  const key = bdModules[section] ? section : "bd";
  root.textContent = "Loading Business Development…";
  // Load the overview's achievement card independently. The main workspace
  // stays usable if a supplementary chart is temporarily unavailable.
  const overview = section === "bd" ? loadBDModule("bd-performance").catch(() => null) : null;
  const insights = ["bd", "bd-analytics"].includes(key) ? loadBDModule("bd-insights").catch(() => null) : null;
  const assist = key === "bd" ? loadBDModule("bd-assist").catch(() => null) : null;
  Promise.all([loadBDModule(key), overview, insights, assist]).then(([module]) => {
    if (!current()) return;
    view.module = module;
    return module.mount({ root, section, user: auth.user, request, navigate, accountId,
      clientContribution: canCurrentUserAccessExecutiveFinance() ? clientContribution : null });
  }).catch(() => {
    if (!current()) return;
    leaveBDWorkspace();
    root.textContent = "Could not load Business Development. Select the section again to retry.";
  });
}

function renderSection() {
  if (isAuthenticated() && BD_SECTIONS.includes(ui.activeSection)) {
    el.sectionContainer.classList.remove("analytics-portal");
    return openBDWorkspace(ui.activeSection);
  }
  leaveBDWorkspace();
  const analyticsSections = new Set(["revenue", "recruiter-performance", "leaderboard", "team-dashboard"]);
  el.sectionContainer?.classList.toggle("analytics-portal", isAuthenticated() && analyticsSections.has(ui.activeSection));
  if (!isAuthenticated()) {
    el.sectionContainer.innerHTML = renderAuthGuardSection();
    return;
  }

  const section = ui.activeSection;

  if (section === "dashboard") {
    el.sectionContainer.innerHTML = renderDashboardSection();
    return;
  }

  if (section === "candidates") {
    if (ui.api.connected) {
      void ensureCandidatesPageLoaded();
    }
    el.sectionContainer.innerHTML = renderCandidatesSection();
    return;
  }

  if (section === "candidate-pool") {
    el.sectionContainer.innerHTML = renderCandidatePoolSection();
    return;
  }

  if (section === "clients") {
    el.sectionContainer.innerHTML = renderClientsSection();
    return;
  }

  if (section === "jobs") {
    el.sectionContainer.innerHTML = renderJobsSection();
    return;
  }

  if (section === "pipeline") {
    el.sectionContainer.innerHTML = renderPipelineSection();
    return;
  }

  if (section === "interviews") {
    el.sectionContainer.innerHTML = renderInterviewsSection();
    return;
  }

  if (section === "bulk-upload") {
    if (ui.api.connected && ui.driveBackup && !ui.missingCVs) void loadMissingCVs();
    if (ui.api.connected) {
      void refreshPendingDuplicatesFromBackend();
    }
    el.sectionContainer.innerHTML = renderBulkUploadSection();
    return;
  }

  if (section === "users") {
    el.sectionContainer.innerHTML = renderUsersSection();
    return;
  }

  if (section === "team-dashboard") {
    el.sectionContainer.innerHTML = renderRecruitingAnalyticsSection("team");
    return;
  }

  if (section === "ai-agents") {
    if (canOpenAgentCentre() && !ui.agents.data && !ui.agents.error && !ui.agents.loading) void loadAgentCentre();
    el.sectionContainer.innerHTML = renderAgentCentre();
    return;
  }

  if (section === "diagnostics") {
    void loadDiagnostics();
    el.sectionContainer.innerHTML = renderDiagnosticsSection();
    return;
  }

  if (section === "revenue") {
    el.sectionContainer.innerHTML = renderRevenueSection();
    return;
  }

  if (section === "recruiter-performance") {
    el.sectionContainer.innerHTML = renderRecruitingAnalyticsSection("recruiter");
    return;
  }

  if (section === "leaderboard") {
    el.sectionContainer.innerHTML = renderRecruitingAnalyticsSection("leaderboard");
    return;
  }

  el.sectionContainer.innerHTML = renderActivityLogSection();
}

function renderAuthGuardSection() {
  return `
    <section class="panel auth-guard-panel container-fluid">
      <div class="row align-items-center g-4">
        <div class="col-12 col-lg-7">
          <p class="eyebrow">Secure workspace</p>
          <h2>Login required to view Agodly ATS data</h2>
          <p class="panel-subtitle">
            Candidate records, revenue, uploads, and team dashboards stay hidden until your session is verified by the backend.
          </p>
        </div>
        <div class="col-12 col-lg-5">
          <div class="auth-guard-card">
            <strong>Protected access</strong>
            <span>CEO / Managing Director: full workspace</span>
            <span>Recruiter: assigned candidates and jobs</span>
            <span>All API data calls require a valid token</span>
          </div>
        </div>
      </div>
    </section>
  `;
}

function goToSection(section) {
  const target = String(section || "dashboard");
  if (!getAllowedSectionsForCurrentUser().has(target)) {
    alert("Your role does not have access to this section.");
    return;
  }
  if (target === "ai-agents" && canOpenAgentCentre()) {
    ui.agents.data = null;
    ui.agents.error = "";
    ui.agents.preview = null;
  }
  ui.activeSection = target;
  render();
}

function applyMessagingViewFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("section") === "messages") ui.activeSection = "messages";
  const conversationId = String(params.get("conversation") || "").trim();
  if (conversationId) ui.messaging.selectedId = conversationId;
}

function renderMessagingIndicators() {
  const unread = ui.messaging.conversations.reduce((total, conversation) => total + Number(conversation.unreadCount || 0), 0);
  if (el.messageNavBadge) {
    el.messageNavBadge.hidden = unread < 1;
    el.messageNavBadge.style.display = unread > 0 ? "inline-block" : "none";
    el.messageNavBadge.textContent = unread > 0 ? (unread > 99 ? "99+" : String(unread)) : "";
  }
  const badge = el.messageQuickAccess?.querySelector("strong");
  if (el.messageQuickAccess) {
    el.messageQuickAccess.classList.toggle("has-alerts", unread > 0);
    el.messageQuickAccess.setAttribute("aria-label", unread ? `Open team messages, ${unread} unread` : "Open team messages");
  }
  if (badge) {
    badge.hidden = unread < 1;
    badge.style.display = unread > 0 ? "grid" : "none";
    badge.textContent = unread > 0 ? (unread > 99 ? "99+" : String(unread)) : "";
  }
}

function renderMessagesSection() {
  const currentUser = getCurrentUser();
  const selected = ui.messaging.detail?.conversation?.id === ui.messaging.selectedId ? ui.messaging.detail : null;
  const search = String(ui.search || "").toLowerCase();
  const conversations = ui.messaging.conversations.filter((conversation) => {
    if (!search) return true;
    return [conversation.title, conversation.lastMessage?.body, ...(conversation.members || []).map((member) => member.name)]
      .some((value) => String(value || "").toLowerCase().includes(search));
  });

  return `
    <section class="messages-shell" aria-label="Team messages">
      <header class="messages-page-head">
        <div>
          <p class="jobs-eyebrow">Private team workspace</p>
          <h2>Messages</h2>
          <p>Direct, group, candidate and job conversations with delivery and read receipts.</p>
        </div>
        <div class="messages-head-actions">
          <button class="tool-btn" type="button" data-action="message-settings-toggle">Notifications</button>
          <button class="tool-btn primary" type="button" data-action="message-new-toggle">New conversation</button>
        </div>
      </header>
      ${ui.messaging.error ? `<div class="message-error" role="alert">${escapeHtml(ui.messaging.error)}</div>` : ""}
      ${ui.messaging.newConversationOpen ? renderNewConversationPanel() : ""}
      ${ui.messaging.settingsOpen ? renderMessageNotificationSettings() : ""}
      <div class="messages-layout">
        <aside class="conversation-sidebar" aria-label="Conversations">
          <div class="conversation-sidebar-head">
            <strong>Inbox</strong>
            <span>${conversations.length} conversation${conversations.length === 1 ? "" : "s"}</span>
          </div>
          <div class="conversation-list" data-scroll-preserve>
            ${
              ui.messaging.loading && !ui.messaging.loaded
                ? `<div class="messages-empty"><span class="loading-spinner" aria-hidden="true"></span><p>Loading conversations…</p></div>`
                : conversations.length
                  ? conversations.map(renderConversationListItem).join("")
                  : `<div class="messages-empty"><strong>No conversations yet</strong><p>Start a direct or group chat with your team.</p><button class="tool-btn" type="button" data-action="message-new-toggle">Start chatting</button></div>`
            }
          </div>
        </aside>
        <article class="message-thread" aria-live="polite">
          ${
            ui.messaging.detailLoading
              ? `<div class="messages-empty thread-empty"><span class="loading-spinner" aria-hidden="true"></span><p>Opening conversation…</p></div>`
              : selected
                ? renderConversationThread(selected, currentUser)
                : `<div class="messages-empty thread-empty"><span class="thread-empty-icon" aria-hidden="true">💬</span><strong>Select a conversation</strong><p>Your candidate and team discussions stay together here.</p></div>`
          }
        </article>
      </div>
    </section>`;
}

function renderConversationListItem(conversation) {
  const active = conversation.id === ui.messaging.selectedId;
  const unread = Number(conversation.unreadCount || 0);
  const preview = conversation.lastMessage
    ? `${conversation.lastMessage.isOwn ? "You: " : ""}${conversation.lastMessage.body}`
    : "No messages yet";
  return `
    <button class="conversation-item ${active ? "is-active" : ""} ${unread ? "has-unread" : ""}" type="button" data-action="message-select" data-conversation-id="${escapeHtml(conversation.id)}">
      <span class="message-avatar" aria-hidden="true">${escapeHtml(initials(conversation.title))}</span>
      <span class="conversation-copy">
        <span class="conversation-line"><strong>${escapeHtml(conversation.title || "Conversation")}</strong><time>${escapeHtml(formatMessageTime(conversation.lastMessageAt))}</time></span>
        <span class="conversation-line"><span class="conversation-preview">${escapeHtml(preview)}</span>${unread ? `<b class="unread-pill">${unread > 99 ? "99+" : unread}</b>` : ""}</span>
      </span>
    </button>`;
}

function renderConversationThread(detail) {
  const conversation = detail.conversation;
  const messages = Array.isArray(detail.messages) ? detail.messages : [];
  const context = conversation.candidateId
    ? `Candidate · ${findCandidateByIdAnywhere(conversation.candidateId)?.name || conversation.candidateId}`
    : conversation.jobId
      ? `Job · ${findById(state.jobs, conversation.jobId)?.title || conversation.jobId}`
      : conversation.type === "DIRECT"
        ? "Direct message"
        : `${conversation.members?.length || 0} members`;
  const mentionHint = (conversation.members || [])
    .filter((member) => member.userId !== getCurrentUser()?.id)
    .map((member) => `@${member.name}`)
    .slice(0, 3)
    .join(" · ");
  return `
    <header class="message-thread-head">
      <div class="message-avatar large" aria-hidden="true">${escapeHtml(initials(conversation.title))}</div>
      <div><h3>${escapeHtml(conversation.title)}</h3><p>${escapeHtml(context)}</p></div>
    </header>
    <div class="message-history" data-scroll-preserve>
      ${messages.length ? messages.map(renderMessageBubble).join("") : `<div class="messages-empty"><strong>Start the conversation</strong><p>Messages are visible only to members of this conversation.</p></div>`}
    </div>
    <footer class="message-composer">
      ${mentionHint ? `<p class="mention-hint">Mention teammates with ${escapeHtml(mentionHint)}</p>` : ""}
      <div class="message-compose-row">
        <textarea data-action="message-draft" rows="2" maxlength="4000" placeholder="Write a message… (⌘/Ctrl + Enter to send)">${escapeHtml(ui.messaging.composerDraft)}</textarea>
        <button class="message-send-btn" type="button" data-action="message-send" ${ui.messaging.sending || !ui.messaging.composerDraft.trim() ? "disabled" : ""}>${ui.messaging.sending ? "Sending…" : "Send"}</button>
      </div>
    </footer>`;
}

function renderMessageBubble(message) {
  const receipt = message.receipt || {};
  const receiptTitle = message.isOwn
    ? `Delivered ${Number(receipt.deliveredCount || 0)}/${Number(receipt.recipientCount || 0)} · Seen ${Number(receipt.seenCount || 0)}/${Number(receipt.recipientCount || 0)}`
    : "";
  const receiptMark = receipt.status === "seen" ? "✓✓" : receipt.status === "delivered" ? "✓✓" : "✓";
  return `
    <div class="message-row ${message.isOwn ? "is-own" : "is-received"}">
      <div class="message-bubble">
        ${message.isOwn ? "" : `<strong class="message-sender">${escapeHtml(message.senderName || "Team member")}</strong>`}
        <p>${escapeHtml(message.body).replace(/\n/g, "<br>")}</p>
        <span class="message-meta"><time>${escapeHtml(formatMessageTime(message.createdAt, true))}</time>${message.isOwn ? `<span class="message-receipt is-${escapeHtml(receipt.status || "sent")}" title="${escapeHtml(receiptTitle)}">${receiptMark}</span>` : ""}</span>
      </div>
    </div>`;
}

function renderNewConversationPanel() {
  const currentUserId = getCurrentUser()?.id;
  const directory = ui.messaging.directory.filter((user) => user.id !== currentUserId);
  const group = ui.messaging.composeType === "GROUP";
  return `
    <section class="message-setup-panel">
      <header><div><strong>New conversation</strong><p>Choose a teammate, a group, or link the discussion to ATS work.</p></div><button class="ghost-icon" type="button" data-action="message-new-toggle" aria-label="Close">×</button></header>
      <div class="message-setup-grid">
        <label><span>Conversation type</span><select data-action="message-compose-type"><option value="DIRECT" ${group ? "" : "selected"}>Direct</option><option value="GROUP" ${group ? "selected" : ""}>Group</option></select></label>
        ${group ? `<label><span>Group name</span><input data-action="message-compose-title" maxlength="120" value="${escapeHtml(ui.messaging.composeTitle)}" placeholder="e.g. Finance hiring team" /></label>` : ""}
        <label><span>Candidate (optional)</span><select data-action="message-compose-candidate"><option value="">None</option>${state.candidates.filter((candidate) => !isCandidateDeleted(candidate)).map((candidate) => `<option value="${escapeHtml(candidate.id)}" ${ui.messaging.composeCandidateId === candidate.id ? "selected" : ""}>${escapeHtml(candidate.name)}</option>`).join("")}</select></label>
        <label><span>Job (optional)</span><select data-action="message-compose-job"><option value="">None</option>${state.jobs.map((job) => `<option value="${escapeHtml(job.id)}" ${ui.messaging.composeJobId === job.id ? "selected" : ""}>${escapeHtml(job.title)}</option>`).join("")}</select></label>
      </div>
      <div class="message-member-picker">
        ${directory.map((user) => `<label><input type="${group ? "checkbox" : "radio"}" name="messageMember" data-action="message-member-select" value="${escapeHtml(user.id)}" ${ui.messaging.selectedMemberIds.includes(user.id) ? "checked" : ""}/><span class="message-avatar small">${escapeHtml(initials(user.name))}</span><span><strong>${escapeHtml(user.name)}</strong><small>${escapeHtml(user.role || user.team || "Team")}</small></span></label>`).join("") || `<p>No active teammates are available.</p>`}
      </div>
      <div class="message-setup-actions"><button class="tool-btn" type="button" data-action="message-new-toggle">Cancel</button><button class="tool-btn primary" type="button" data-action="message-create" ${ui.messaging.creating || !ui.messaging.selectedMemberIds.length ? "disabled" : ""}>${ui.messaging.creating ? "Creating…" : "Create conversation"}</button></div>
    </section>`;
}

function renderMessageNotificationSettings() {
  const push = ui.messaging.push;
  const preferences = push.preferences || {};
  const canEnable = push.configured && push.permission !== "denied" && push.permission !== "unsupported";
  const pushStatusLabel = push.subscribed
    ? "Enabled on this device"
    : push.permission === "denied"
      ? "Blocked in browser settings"
      : push.permission === "unsupported"
        ? "This browser does not support Web Push"
        : push.configured
          ? "Not enabled on this device"
          : "Server setup pending";
  return `
    <section class="message-setup-panel notification-settings-card">
      <header><div><strong>Message notifications</strong><p>Push alerts show the sender and conversation, but never expose message content.</p></div><button class="ghost-icon" type="button" data-action="message-settings-toggle" aria-label="Close">×</button></header>
      ${push.error ? `<div class="message-error">${escapeHtml(push.error)}</div>` : ""}
      <div class="push-status"><span class="status-dot ${push.subscribed ? "ok" : ""}"></span><strong>${pushStatusLabel}</strong></div>
      <div class="notification-preferences">
        ${[["directMessages","Direct messages"],["groupMessages","Group messages"],["mentions","@mentions"],["candidateUpdates","Candidate-linked updates"],["jobUpdates","Job-linked updates"]].map(([field,label]) => `<label><input type="checkbox" data-action="message-push-preference" data-field="${field}" ${preferences[field] !== false ? "checked" : ""}/><span>${label}</span></label>`).join("")}
      </div>
      <div class="message-setup-actions">
        ${push.subscribed ? `<button class="tool-btn danger" type="button" data-action="message-push-disable">Disable on this device</button><button class="tool-btn" type="button" data-action="message-push-test">Send test</button>` : `<button class="tool-btn primary" type="button" data-action="message-push-enable" ${!canEnable || push.loading ? "disabled" : ""}>${push.loading ? "Enabling…" : "Enable push notifications"}</button>`}
      </div>
    </section>`;
}

function initials(value) {
  return String(value || "A").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "A";
}

function formatMessageTime(value, includeTime = false) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  if (includeTime || sameDay) return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

function scrollActiveMessageThreadToBottom() {
  if (ui.activeSection !== "messages") return;
  const history = document.querySelector(".message-history");
  if (history) history.scrollTop = history.scrollHeight;
}

async function messagingApi(route, options = {}) {
  const response = await fetch(buildApiUrl(route), {
    ...options,
    headers: getAuthHeaders({ Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || `Request failed with HTTP ${response.status}`);
  return payload;
}

async function loadMessagingOverview(options = {}) {
  if (!isAuthenticated() || !ui.api.connected || ui.messaging.loading) return;
  ui.messaging.loading = true;
  ui.messaging.error = "";
  if (ui.activeSection === "messages") renderSection();
  try {
    const [directoryPayload, conversationsPayload] = await Promise.all([
      messagingApi(API_ROUTES.messageUsers),
      messagingApi(API_ROUTES.messageConversations)
    ]);
    ui.messaging.directory = Array.isArray(directoryPayload.users) ? directoryPayload.users : [];
    ui.messaging.conversations = Array.isArray(conversationsPayload.conversations) ? conversationsPayload.conversations : [];
    ui.messaging.loaded = true;
    renderMessagingIndicators();

    await Promise.allSettled(ui.messaging.conversations.map((conversation) => {
      const message = conversation.lastMessage;
      if (!message || message.senderUserId === getCurrentUser()?.id) return Promise.resolve();
      return postMessagingReceipt(conversation.id, { deliveredThrough: message.id });
    }));

    const requestedId = ui.messaging.selectedId;
    const fallbackId = options.selectFirst ? ui.messaging.conversations[0]?.id : "";
    const selectedId = requestedId || fallbackId;
    if (ui.activeSection === "messages" && selectedId && ui.messaging.conversations.some((conversation) => conversation.id === selectedId)) {
      await loadMessagingConversation(selectedId, { skipOverviewRender: true });
    }
  } catch (error) {
    ui.messaging.error = error instanceof Error ? error.message : "Messages could not be loaded.";
  } finally {
    ui.messaging.loading = false;
    if (ui.activeSection === "messages") renderSection();
    renderMessagingIndicators();
  }
}

async function loadMessagingConversation(conversationId, options = {}) {
  const id = String(conversationId || "").trim();
  if (!id || ui.messaging.detailLoading) return;
  ui.messaging.selectedId = id;
  ui.messaging.detailLoading = true;
  ui.messaging.error = "";
  if (!options.skipOverviewRender && ui.activeSection === "messages") renderSection();
  try {
    const payload = await messagingApi(API_ROUTES.messageConversation(id));
    ui.messaging.detail = { conversation: payload.conversation, messages: Array.isArray(payload.messages) ? payload.messages : [] };
    const latest = ui.messaging.detail.messages.at(-1);
    if (latest) await postMessagingReceipt(id, { deliveredThrough: latest.id, seenThrough: latest.id });
    const listRow = ui.messaging.conversations.find((conversation) => conversation.id === id);
    if (listRow) listRow.unreadCount = 0;
    updateMessagingUrl(id);
  } catch (error) {
    ui.messaging.error = error instanceof Error ? error.message : "Conversation could not be opened.";
  } finally {
    ui.messaging.detailLoading = false;
    renderMessagingIndicators();
    if (ui.activeSection === "messages") {
      renderSection();
      window.requestAnimationFrame(scrollActiveMessageThreadToBottom);
    }
  }
}

async function postMessagingReceipt(conversationId, receipt) {
  try {
    await messagingApi(API_ROUTES.messageReceipts(conversationId), { method: "POST", body: JSON.stringify(receipt) });
  } catch {
    // Receipts are retried when the conversation is fetched again.
  }
}

async function createMessagingConversation() {
  if (!ui.messaging.selectedMemberIds.length || ui.messaging.creating) return;
  ui.messaging.creating = true;
  ui.messaging.error = "";
  renderSection();
  try {
    const payload = await messagingApi(API_ROUTES.messageConversations, {
      method: "POST",
      body: JSON.stringify({
        type: ui.messaging.composeType,
        title: ui.messaging.composeTitle.trim(),
        memberIds: ui.messaging.selectedMemberIds,
        candidateId: ui.messaging.composeCandidateId || undefined,
        jobId: ui.messaging.composeJobId || undefined
      })
    });
    ui.messaging.newConversationOpen = false;
    ui.messaging.composeTitle = "";
    ui.messaging.composeCandidateId = "";
    ui.messaging.composeJobId = "";
    ui.messaging.selectedMemberIds = [];
    ui.messaging.selectedId = payload.conversation.id;
    await loadMessagingOverview();
  } catch (error) {
    ui.messaging.error = error instanceof Error ? error.message : "Conversation could not be created.";
  } finally {
    ui.messaging.creating = false;
    if (ui.activeSection === "messages") renderSection();
  }
}

async function sendMessagingMessage() {
  const conversationId = ui.messaging.selectedId;
  const body = ui.messaging.composerDraft.trim();
  if (!conversationId || !body || ui.messaging.sending) return;
  ui.messaging.sending = true;
  ui.messaging.error = "";
  const mentionedUserIds = (ui.messaging.detail?.conversation?.members || [])
    .filter((member) => member.userId !== getCurrentUser()?.id)
    .filter((member) => {
      const name = String(member.name || "").toLowerCase();
      const firstName = name.split(/\s+/)[0];
      const message = body.toLowerCase();
      return message.includes(`@${name}`) || (firstName && message.includes(`@${firstName}`));
    })
    .map((member) => member.userId);
  const clientId = typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  renderSection();
  try {
    await messagingApi(API_ROUTES.messageSend(conversationId), {
      method: "POST",
      body: JSON.stringify({ body, clientId, mentionedUserIds })
    });
    ui.messaging.composerDraft = "";
    await Promise.all([loadMessagingConversation(conversationId), loadMessagingOverview()]);
  } catch (error) {
    ui.messaging.error = error instanceof Error ? error.message : "Message could not be sent.";
  } finally {
    ui.messaging.sending = false;
    if (ui.activeSection === "messages") renderSection();
  }
}

function updateMessagingUrl(conversationId = "") {
  const url = new URL(window.location.href);
  url.searchParams.set("section", "messages");
  if (conversationId) url.searchParams.set("conversation", conversationId);
  else url.searchParams.delete("conversation");
  window.history.replaceState({}, "", url);
}

function clearMessagingUrl() {
  const url = new URL(window.location.href);
  if (url.searchParams.get("section") !== "messages") return;
  url.searchParams.delete("section");
  url.searchParams.delete("conversation");
  window.history.replaceState({}, "", url);
}

function startMessagingRealtime() {
  if (!auth.token || !ui.api.connected || ui.messaging.streamAbort) return;
  const controller = new AbortController();
  ui.messaging.streamAbort = controller;
  void consumeMessagingEventStream(controller);
}

function stopMessagingRealtime() {
  if (ui.messaging.reconnectTimerId) window.clearTimeout(ui.messaging.reconnectTimerId);
  ui.messaging.reconnectTimerId = 0;
  ui.messaging.streamAbort?.abort();
  ui.messaging.streamAbort = null;
}

async function consumeMessagingEventStream(controller) {
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.messageEvents), {
      headers: getAuthHeaders({ Accept: "text/event-stream" }),
      signal: controller.signal
    });
    if (!response.ok || !response.body) throw new Error(`Message stream failed with HTTP ${response.status}`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (!controller.signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() || "";
      for (const block of blocks) {
        const eventName = block.split("\n").find((line) => line.startsWith("event:"))?.slice(6).trim();
        if (!eventName || eventName === "ready") continue;
        const dataLine = block.split("\n").find((line) => line.startsWith("data:"));
        let eventData = {};
        try { eventData = JSON.parse(dataLine?.slice(5).trim() || "{}"); } catch { eventData = {}; }
        await refreshMessagingFromEvent(eventName, eventData);
      }
    }
  } catch (error) {
    if (!controller.signal.aborted) console.warn("Messaging live updates paused; reconnecting.", error);
  } finally {
    if (ui.messaging.streamAbort === controller) ui.messaging.streamAbort = null;
    if (!controller.signal.aborted && isAuthenticated()) {
      ui.messaging.reconnectTimerId = window.setTimeout(startMessagingRealtime, 3000);
    }
  }
}

async function refreshMessagingFromEvent(eventName, eventData) {
  if (!["conversation.created", "message.created", "receipt.updated"].includes(eventName)) return;
  await loadMessagingOverview();
  if (ui.activeSection === "messages" && eventData.conversationId && eventData.conversationId === ui.messaging.selectedId) {
    await loadMessagingConversation(ui.messaging.selectedId);
  }
}

async function registerPushServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

async function loadPushConfiguration() {
  if (!isAuthenticated() || !ui.api.connected) return;
  try {
    const [config, preferences] = await Promise.all([
      messagingApi(API_ROUTES.pushConfig),
      messagingApi(API_ROUTES.pushPreferences)
    ]);
    ui.messaging.push.configured = Boolean(config.configured);
    ui.messaging.push.publicKey = String(config.publicKey || "");
    ui.messaging.push.subscribed = Boolean(config.subscribed);
    ui.messaging.push.preferences = preferences.preferences || {};
    ui.messaging.push.permission = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
    ui.messaging.push.error = "";
  } catch (error) {
    ui.messaging.push.error = error instanceof Error ? error.message : "Notification settings could not be loaded.";
  } finally {
    if (ui.activeSection === "messages" && ui.messaging.settingsOpen) renderSection();
  }
}

async function enablePushNotifications() {
  const push = ui.messaging.push;
  if (!push.configured || !push.publicKey || push.loading) return;
  push.loading = true;
  push.error = "";
  renderSection();
  try {
    const permission = await Notification.requestPermission();
    push.permission = permission;
    if (permission !== "granted") throw new Error("Browser notification permission was not granted.");
    const registration = await registerPushServiceWorker();
    if (!registration) throw new Error("This browser does not support push notifications.");
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(push.publicKey) });
    }
    const json = subscription.toJSON();
    await messagingApi(API_ROUTES.pushSubscription, {
      method: "POST",
      body: JSON.stringify({ endpoint: subscription.endpoint, keys: json.keys, userAgent: navigator.userAgent })
    });
    push.subscribed = true;
  } catch (error) {
    push.error = error instanceof Error ? error.message : "Push notifications could not be enabled.";
  } finally {
    push.loading = false;
    renderSection();
  }
}

async function disablePushNotifications() {
  const push = ui.messaging.push;
  push.error = "";
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      await messagingApi(API_ROUTES.pushSubscription, { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) });
      await subscription.unsubscribe();
    }
    push.subscribed = false;
  } catch (error) {
    push.error = error instanceof Error ? error.message : "Push notifications could not be disabled.";
  } finally {
    renderSection();
  }
}

async function savePushPreference(field, checked) {
  if (!field) return;
  const previous = ui.messaging.push.preferences || {};
  ui.messaging.push.preferences = { ...previous, [field]: Boolean(checked) };
  try {
    const payload = await messagingApi(API_ROUTES.pushPreferences, { method: "PATCH", body: JSON.stringify({ [field]: Boolean(checked) }) });
    ui.messaging.push.preferences = payload.preferences || ui.messaging.push.preferences;
  } catch (error) {
    ui.messaging.push.preferences = previous;
    ui.messaging.push.error = error instanceof Error ? error.message : "Preference could not be saved.";
    renderSection();
  }
}

async function sendTestPushNotification() {
  try {
    await messagingApi(API_ROUTES.pushTest, { method: "POST" });
  } catch (error) {
    ui.messaging.push.error = error instanceof Error ? error.message : "Test notification could not be sent.";
    renderSection();
  }
}

function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

const CANDIDATE_SORT_FIELDS = {
  createdAt: "Created (Newest)",
  updatedAt: "Updated (Newest)",
  name: "Name (A-Z)",
  experienceYears: "Experience",
  currentRole: "Current Role",
  location: "Location",
  stage: "Stage",
  source: "Source",
  recruiter: "Recruiter",
  email: "Email"
};

function normalizeCandidateSortBy(value) {
  const key = String(value || "").trim();
  return Object.prototype.hasOwnProperty.call(CANDIDATE_SORT_FIELDS, key) ? key : "createdAt";
}

function normalizeCandidateSortDir(value) {
  return String(value || "").trim().toLowerCase() === "asc" ? "asc" : "desc";
}

function normalizeCandidatePageSize(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 25;
  return Math.min(Math.floor(parsed), 100);
}

function buildCandidatesQueryKey() {
  const status = ui.candidates.view === "deleted" ? "DELETED" : "ACTIVE";
  const search = String(ui.search || "").trim().toLowerCase();
  const sortBy = normalizeCandidateSortBy(ui.candidates.sortBy);
  const sortDir = normalizeCandidateSortDir(ui.candidates.sortDir);
  const page = Math.max(1, Number(ui.candidates.page || 1));
  const limit = normalizeCandidatePageSize(ui.candidates.limit);
  return [status, search, page, limit, sortBy, sortDir].join("|");
}

function getComparableCandidateSortValue(candidate, sortBy) {
  if (sortBy === "experienceYears") {
    return Number(candidate.experienceYears || 0);
  }

  if (sortBy === "createdAt" || sortBy === "updatedAt") {
    const timestamp = new Date(candidate[sortBy]).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  const value = candidate[sortBy];
  if (typeof value === "number") return value;
  return String(value || "").toLowerCase();
}

function compareCandidatesForSort(a, b, sortBy, sortDir) {
  const left = getComparableCandidateSortValue(a, sortBy);
  const right = getComparableCandidateSortValue(b, sortBy);

  let result = 0;
  if (typeof left === "number" && typeof right === "number") {
    result = left - right;
  } else {
    result = String(left).localeCompare(String(right));
  }

  return sortDir === "asc" ? result : -result;
}

function upsertCandidateInState(candidate) {
  if (!candidate || !candidate.id) return;
  const index = state.candidates.findIndex((item) => String(item.id) === String(candidate.id));
  if (index >= 0) {
    state.candidates[index] = { ...state.candidates[index], ...candidate };
  } else {
    state.candidates.push(candidate);
  }
}

function findCandidateByIdAnywhere(candidateId) {
  const id = String(candidateId || "").trim();
  if (!id) return null;
  return findById(ui.candidates.pageRows || [], id) || findById(state.candidates, id) || null;
}

function getLocalCandidatesPage(view) {
  const sortBy = normalizeCandidateSortBy(ui.candidates.sortBy);
  const sortDir = normalizeCandidateSortDir(ui.candidates.sortDir);
  const limit = normalizeCandidatePageSize(ui.candidates.limit);

  const rows = filteredCandidates({ mode: view });
  const sorted = [...rows].sort((a, b) => compareCandidatesForSort(a, b, sortBy, sortDir));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, Number(ui.candidates.page || 1)), totalPages);
  const start = (safePage - 1) * limit;
  const pageRows = sorted.slice(start, start + limit);

  if (safePage !== ui.candidates.page) {
    ui.candidates.page = safePage;
  }
  if (limit !== ui.candidates.limit) {
    ui.candidates.limit = limit;
  }

  return {
    rows: pageRows,
    page: safePage,
    limit,
    total,
    totalPages
  };
}

function getCandidateQualityIssues(candidate) {
  const tracking = normalizeCandidateTracking(candidate);
  const issues = [];
  if (!String(candidate.email || "").trim() && !String(candidate.phone || "").trim()) issues.push("missing-contact");
  if (!String(candidate.recruiter || "").trim() || normalizePersonKey(candidate.recruiter) === "unassigned") issues.push("missing-recruiter");
  if (!String(candidate.jobId || "").trim()) issues.push("missing-job");
  if (!String(candidate.currentRole || "").trim()) issues.push("missing-role");
  if (!tracking.nextStepDate && !PIPELINE_INACTIVE_STAGES.has(candidate.stage)) issues.push("missing-follow-up");
  const updatedAt = new Date(candidate.updatedAt || candidate.createdAt || 0).getTime();
  if (updatedAt && Date.now() - updatedAt > 14 * 86400000 && !PIPELINE_INACTIVE_STAGES.has(candidate.stage)) issues.push("stale");
  return issues;
}

function getCandidateWorkQueue(candidate) {
  if (PIPELINE_INACTIVE_STAGES.has(candidate.stage)) return "inactive";
  const value = normalizeCandidateTracking(candidate).nextStepDate;
  if (!value) return "unscheduled";
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (value < todayKey) return "overdue";
  if (value === todayKey) return "today";
  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const nextWeekKey = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, "0")}-${String(nextWeek.getDate()).padStart(2, "0")}`;
  return value <= nextWeekKey ? "upcoming" : "later";
}

function getCandidateWorkspacePage(view) {
  const sortBy = normalizeCandidateSortBy(ui.candidates.sortBy);
  const sortDir = normalizeCandidateSortDir(ui.candidates.sortDir);
  const limit = normalizeCandidatePageSize(ui.candidates.limit);
  const quality = String(ui.candidates.qualityFilter || "all");
  const queue = String(ui.candidates.workQueue || "all");
  const selected = new Set(ui.candidates.selectedIds || []);
  let rows = filteredCandidates({ mode: view });
  if (quality !== "all") rows = rows.filter((candidate) => getCandidateQualityIssues(candidate).includes(quality));
  if (queue !== "all") rows = rows.filter((candidate) => getCandidateWorkQueue(candidate) === queue);
  const sorted = [...rows].sort((a, b) => compareCandidatesForSort(a, b, sortBy, sortDir));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, Number(ui.candidates.page || 1)), totalPages);
  const pageRows = sorted.slice((page - 1) * limit, page * limit);
  ui.candidates.selectedIds = [...selected].filter((id) => rows.some((candidate) => candidate.id === id));
  ui.candidates.page = page;
  return { rows: pageRows, total, totalPages, page, limit };
}

function loadCandidateViews() {
  try {
    const value = JSON.parse(localStorage.getItem(CANDIDATE_VIEWS_KEY) || "[]");
    return Array.isArray(value) ? value.filter((item) => item && item.id && item.name).slice(0, 20) : [];
  } catch {
    return [];
  }
}

function currentCandidateViewSnapshot(name = "") {
  return {
    id: uid("view"),
    name: String(name || "Candidate view").trim().slice(0, 60),
    search: ui.search,
    view: ui.candidates.view,
    sortBy: ui.candidates.sortBy,
    sortDir: ui.candidates.sortDir,
    limit: ui.candidates.limit,
    qualityFilter: ui.candidates.qualityFilter,
    workQueue: ui.candidates.workQueue
  };
}

function applyCandidateView(view) {
  if (!view || typeof view !== "object") return;
  ui.search = String(view.search || "").toLowerCase();
  if (el.searchInput) el.searchInput.value = ui.search;
  ui.candidates.view = view.view === "deleted" ? "deleted" : "active";
  ui.candidates.sortBy = normalizeCandidateSortBy(view.sortBy);
  ui.candidates.sortDir = normalizeCandidateSortDir(view.sortDir);
  ui.candidates.limit = normalizeCandidatePageSize(view.limit);
  ui.candidates.qualityFilter = String(view.qualityFilter || "all");
  ui.candidates.workQueue = String(view.workQueue || "all");
  ui.candidates.page = 1;
  ui.candidates.selectedId = "";
  ui.candidates.editDraft = null;
  ui.candidates.lastQueryKey = "";
}

function applySharedCandidateViewFromUrl() {
  const raw = new URLSearchParams(String(window.location.hash || "").replace(/^#/, "")).get("candidate-view");
  if (!raw) return;
  try {
    const json = decodeURIComponent(escape(window.atob(raw.replace(/-/g, "+").replace(/_/g, "/"))));
    applyCandidateView(JSON.parse(json));
  } catch {
    // Ignore malformed or expired shared-view links.
  }
}

function encodeCandidateView(view) {
  return window.btoa(unescape(encodeURIComponent(JSON.stringify(view)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function candidateQualityLabel(key) {
  return ({
    "missing-contact": "Missing contact",
    "missing-recruiter": "No recruiter",
    "missing-job": "No job",
    "missing-role": "No role",
    "missing-follow-up": "No follow-up",
    stale: "Stale 14+ days"
  })[key] || key;
}

function getCandidateMaxPageForCurrentView() {
  if (ui.api.connected) {
    return Math.max(1, Number(ui.candidates.totalPages || 1));
  }
  const view = ui.candidates.view === "deleted" ? "deleted" : "active";
  return getLocalCandidatesPage(view).totalPages;
}

async function ensureCandidatesPageLoaded(options = {}) {
  if (!ui.api.connected) return;

  const force = Boolean(options.force);
  const status = ui.candidates.view === "deleted" ? "DELETED" : "ACTIVE";
  const q = String(ui.search || "").trim();
  const page = Math.max(1, Number(ui.candidates.page || 1));
  const limit = normalizeCandidatePageSize(ui.candidates.limit);
  const sortBy = normalizeCandidateSortBy(ui.candidates.sortBy);
  const sortDir = normalizeCandidateSortDir(ui.candidates.sortDir);
  const queryKey = buildCandidatesQueryKey();

  if (!force && (ui.candidates.lastQueryKey === queryKey || ui.candidates.inFlightQueryKey === queryKey)) {
    return;
  }

  ui.candidates.sortBy = sortBy;
  ui.candidates.sortDir = sortDir;
  ui.candidates.limit = limit;
  ui.candidates.inFlightQueryKey = queryKey;
  ui.candidates.isLoading = true;

  if (ui.activeSection === "candidates") {
    renderSection();
  }

  try {
    const params = new URLSearchParams();
    params.set("status", status);
    params.set("q", q);
    params.set("page", String(page));
    params.set("limit", String(limit));
    params.set("sortBy", sortBy);
    params.set("sortDir", sortDir);

    const response = await fetch(`${buildApiUrl(API_ROUTES.listCandidates)}?${params.toString()}`, {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });
    const payload = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
      ui.candidates.pageRows = [];
      ui.candidates.total = 0;
      ui.candidates.totalPages = 1;
      ui.candidates.activeCount = 0;
      ui.candidates.deletedCount = 0;
      ui.candidates.lastQueryKey = queryKey;
      ui.bootstrapError = payload?.error?.message || "You do not have permission to view these candidates.";
      return;
    }

    if (!response.ok || !payload?.success || !payload?.data) {
      throw new Error(payload?.error?.message || "Could not load candidates list");
    }

    const data = payload.data;
    const rows = Array.isArray(data.rows) ? data.rows.map((item) => mapApiCandidateToLocal(item)) : [];
    rows.forEach((candidate) => upsertCandidateInState(candidate));

    ui.candidates.pageRows = rows;
    ui.candidates.page = Math.max(1, Number(data.page || page));
    ui.candidates.limit = Math.max(1, Number(data.limit || limit));
    ui.candidates.total = Math.max(0, Number(data.total || 0));
    ui.candidates.totalPages = Math.max(1, Number(data.totalPages || 1));
    ui.candidates.activeCount = Math.max(0, Number(data.statusCounts?.active || 0));
    ui.candidates.deletedCount = Math.max(0, Number(data.statusCounts?.deleted || 0));
    ui.candidates.lastQueryKey = queryKey;
  } catch (_error) {
    ui.api.connected = false;
    ui.api.message = "Backend disconnected";
    renderApiStatus();
    ui.candidates.lastQueryKey = queryKey;
  } finally {
    if (ui.candidates.inFlightQueryKey === queryKey) {
      ui.candidates.inFlightQueryKey = "";
      ui.candidates.isLoading = false;
    }

    if (ui.activeSection === "candidates") {
      renderSection();
    }
  }
}

function renderDashboardSection() {
  if (ui.bootstrapError) {
    return renderDashboardLoadError(ui.bootstrapError);
  }

  const candidates = filteredCandidates();
  const jobs = filteredJobs();
  const currentUser = getCurrentUser();
  const isFounder = canCurrentUserAccessFounderWorkspace();
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const operatingFinance = canViewFinance ? getFinanceContext({ period: "current-month", ignoreFilters: true }) : null;

  const totalCandidates = candidates.length;
  const totalJobs = jobs.length;
  const submittedThisMonth = candidates.filter((item) => candidateHasReachedStage(item, "Submitted") && isCurrentMonth(item.createdAt)).length;
  const closureTracker = getClosureTrackerMetrics(candidates);

  const funnel = PIPELINE_BOARD_STAGES.map((stage) => ({
    stage,
    count: candidates.filter((item) => getPipelineBoardStage(item) === stage).length
  }));

  const avgDaysToHire = calculateAvgDaysToHire();
  const onboarded = candidates.filter((item) => item.stage === "Onboarded").length;
  const identified = Math.max(candidates.filter((item) => item.stage === "Identified").length, 1);
  const conversion = Math.round((onboarded / identified) * 100);
  const activePipeline = candidates.filter((item) => !PIPELINE_INACTIVE_STAGES.has(item.stage)).length;

  const sourceStats = aggregateBySource(candidates);
  const commandCenter = getOperationalCommandCenter(candidates, jobs);

  return `
    ${renderSharedRequirements()}
    <section class="panel command-hero">
      <div>
        <p class="panel-kicker">${isFounder ? "Founder Command Center" : "Recruiter Workbench"}</p>
        <h2 class="panel-title">${isFounder ? "Company-wide operating view" : "Today’s recruitment execution"}</h2>
        <p class="panel-subtitle">${
          isFounder
            ? "CEO and Managing Director see full finance, operations, users, team performance, and recruitment delivery."
            : `Showing assigned candidates and active hiring work${currentUser ? ` for ${escapeHtml(currentUser.name)}` : ""}.`
        }</p>
      </div>
      <div class="quick-action-grid">
        ${
          isFounder
            ? `
              ${quickActionButton("Team", "Team dashboard", "team-dashboard")}
              ${canCurrentUserAccessExecutiveFinance() ? quickActionButton("Finance", "Executive revenue view", "revenue") : ""}
              ${quickActionButton("Users", "Access control", "users")}
              ${quickActionButton("Ops", "Activity log", "activity-log")}
            `
            : `
              ${quickActionButton("Candidates", "My candidate list", "candidates")}
              ${quickActionButton("Upload", "Bulk upload CVs", "bulk-upload")}
              ${quickActionButton("Shortlist", "Rank candidates for a job", "jobs")}
              ${quickActionButton("Pipeline", "Move stages", "pipeline")}
            `
        }
      </div>
    </section>

    ${ui.mockIngestion && canViewFinance && !isEnvironmentManagedUser(auth.user) ? renderMockIngestionPanel() : ""}
    ${ui.driveDiscoveryEnabled && canViewFinance && !isEnvironmentManagedUser(auth.user) ? renderDrivePreviewPanel() : ""}

    <section class="panel">
      <div class="metrics-grid">
        ${metricCard("Total Candidates", totalCandidates)}
        ${metricCard("Total Jobs", totalJobs)}
        ${metricCard("Submitted This Month", submittedThisMonth)}
        ${canViewFinance ? metricCard("Active Pipeline Candidates", activePipeline) : metricCard("Joined This Month", candidates.filter((item) => item.stage === "Onboarded" && isCurrentMonth(item.updatedAt || item.createdAt)).length)}
        ${canViewFinance ? metricCard("Active Deployed Candidates", operatingFinance.activeDeployedCandidates.length) : ""}
        ${canViewFinance ? metricCard(`${operatingFinance.selectedPeriodLabel} Revenue`, formatCurrency(operatingFinance.total.revenue)) : ""}
        ${canViewFinance ? metricCard(`${operatingFinance.selectedPeriodLabel} Margin`, formatCurrency(operatingFinance.total.margin)) : ""}
      </div>
      ${canViewFinance ? `<p class="panel-subtitle finance-as-of">Operating figures are recognised for ${escapeHtml(operatingFinance.selectedPeriodLabel)} only, as of ${escapeHtml(operatingFinance.asOf)}. Active C2C MRR: <strong>${formatCurrency(operatingFinance.activeMrr)}</strong> across ${operatingFinance.activeContracts.length} active contracts; closed contracts are historical only.</p>` : ""}
    </section>

    ${renderRecruiterDailyWorkspace(candidates)}
    ${renderClosureTrackerPanel(closureTracker)}
    ${canViewFinance ? renderTargetAchievementTracker() : renderRecruiterDashboardPerformance()}

    <section class="panel">
      <h2 class="panel-title">${isFounder ? "Operations Alerts" : "My Daily Queue"}</h2>
      <p class="panel-subtitle">${isFounder ? "Items requiring founder/operator attention" : "Work that needs recruiter action now"}</p>
      <div class="ops-grid">
        ${commandCenter.map((item) => operationsCard(item)).join("")}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Recruitment Funnel</h2>
      <p class="panel-subtitle">Click a stage to jump into pipeline view</p>
      <div class="funnel-grid">
        ${funnel
          .map(
            (item) => `
          <button class="funnel-step" data-action="open-pipeline-stage" data-stage="${item.stage}" type="button">
            <strong>${item.count}</strong>
            <p>${item.stage}</p>
          </button>
        `
          )
          .join("")}
      </div>
    </section>

    <section class="panel">
      <div class="insight-grid">
        <article class="insight-card"><p>Avg Time to Hire</p><strong>${avgDaysToHire} days</strong></article>
        <article class="insight-card"><p>Overall Conversion</p><strong>${Number.isFinite(conversion) ? conversion : 0}%</strong></article>
        <article class="insight-card"><p>Active Pipeline</p><strong>${activePipeline}</strong></article>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Source Effectiveness</h2>
      <p class="panel-subtitle">Conversion by sourcing channel</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Candidates</th>
              <th>Onboarded</th>
              <th>Conversion</th>
            </tr>
          </thead>
          <tbody>
            ${sourceStats
              .map((item) => {
                const conv = item.count ? Math.round((item.onboarded / item.count) * 100) : 0;
                return `<tr><td>${escapeHtml(item.source)}</td><td>${item.count}</td><td>${item.onboarded}</td><td>${conv}%</td></tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function newAgentCentre() {
  return { tab: "overview", data: null, loading: false, error: "", preview: null, uploader: "", status: "pending", group: "", attention: "", limit: 20 };
}

function canOpenAgentCentre() {
  return Boolean(ui.agents && ui.mockIngestion && ui.mockSearch && canCurrentUserAccessExecutiveFinance() && !isEnvironmentManagedUser(auth.user));
}

async function loadAgentCentre() {
  const v = ui.agents, token = auth.token;
  if (!canOpenAgentCentre() || v.loading) return;
  v.loading = true;
  v.error = "";
  try {
    const response = await fetch(buildApiUrl("/api/agents/control-centre"), {
      cache: "no-store", signal: AbortSignal.timeout(20000), headers: getAuthHeaders()
    });
    const body = await response.json();
    if (!response.ok || !body.success) throw new Error(body.error?.message || "Could not refresh reports.");
    v.data = body.data;
  } catch (e) {
    v.error = e.message || "Could not refresh reports.";
    v.data = null;
  } finally {
    v.loading = false;
    if (ui.agents === v && auth.token === token && ui.activeSection === "ai-agents") renderSection();
  }
}

function agentAction(action, node) {
  if (!canOpenAgentCentre()) return;
  const v = ui.agents;
  if (action === "refresh") {
    v.preview = null;
    return void runMockIngestion("refresh");
  }
  if (action === "preview" || action === "sync") {
    if (action === "sync" && !v.preview) return;
    v.tab = "inbox";
    return void runMockIngestion(action);
  }
  if (action === "cancel") v.preview = null;
  if (action === "more") v.limit += 20;
  if (action === "tab") {
    v.tab = node.dataset.tab;
    if (v.tab === "log" && !ui.mockIngestion.loading) void loadAgentCentre();
    if (v.tab === "intelligence") v.attention = node.dataset.attention || "";
    if (v.tab === "inbox" && node.dataset.status) {
      v.status = node.dataset.status;
      v.uploader = node.dataset.uploader || "";
    }
    if (v.tab === "search" && node.dataset.job && !ui.mockSearch.loading) {
      ui.mockSearch = newMockSearch();
      ui.mockSearch.query = node.dataset.job;
    }
  }
  renderSection();
  if (action === "tab") {
    const target = v.attention && v.tab === "intelligence" ? ".agent-attention" : ".agents";
    document.querySelector(target)?.scrollIntoView({ block: "start" });
  }
}

function agentTime(iso) {
  return iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }) + " IST" : "Never";
}

function agentTable(headers, rows, empty = "No records in this view.") {
  return rows.length ? `<div class="agent-table" data-scroll-preserve><table><thead><tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map((cell, i) => `<td data-label="${escapeHtml(headers[i])}">${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<p class="agent-empty">${escapeHtml(empty)}</p>`;
}

function agentSelect(key, title, options, value) {
  return `<label>${title}<select data-agent-filter="${key}">${options.map(([id, name]) =>
    `<option value="${escapeHtml(id)}" ${value === id ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select></label>`;
}

function agentMetric(title, value, note, tab, status = "") {
  return `<button class="agent-metric" data-action="agent-tab" data-tab="${tab}" data-status="${status}">
    <span>${title}</span><b>${value}</b><small>${note}</small></button>`;
}

function renderAgentOverview(data) {
  const c = data.counts, r = data.recruitment, pending = data.pendingCounts;
  const tasks = [
    [c.ready, "Ready for approval", "ready", "green"],
    [c.pending - c.ready, "Flagged for review", "flagged", "gold"],
    [c.imported, "Imported", "imported", "blue"],
    [c.dismissed, "Dismissed", "dismissed", "grey"]
  ];
  return `<div class="agent-metrics">
      ${agentMetric("Files detected", c.detected, c.extracted + " successfully extracted", "inbox", "all")}
      ${agentMetric("Pending review", c.pending, c.ready + " ready for approval", "inbox", "pending")}
      ${agentMetric("Open requirements", r.open.length, r.open.reduce((sum,j) => sum + j.openings, 0) + " positions", "intelligence")}
      ${agentMetric("Candidate pool", r.poolSize, "+" + r.weeks.reduce((n,w) => n + w.count, 0) + " added in 28 days", "search")}
    </div>
    <div class="agent-split">
      <section class="panel"><div class="agent-row"><h3>CV ingestion</h3><button class="agent-link" data-action="agent-tab" data-tab="inbox" data-status="all">View queue →</button></div>
        <p class="agent-note">Last sync · ${agentTime(data.lastSync)}</p>
        <div class="agent-segments" aria-hidden="true">${tasks.filter(([n]) => n).map(([n,,,colour]) => `<span class="${colour}" style="flex:${n}"></span>`).join("")}</div>
        ${tasks.map(([n,label,status,colour]) => `<button class="agent-task" data-action="agent-tab" data-tab="inbox" data-status="${status}"><i class="${colour}"></i>${label}<b>${n}</b></button>`).join("")}
      </section>
      <section class="panel"><div class="agent-row"><h3>Needs attention</h3><button class="agent-link" data-action="agent-tab" data-tab="intelligence">Recruitment →</button></div>
        <p class="agent-note">Select a row to investigate.</p>
        ${[[pending.failed, "Failed extractions", "pending-failed"], [pending.exact + pending.possible, "Exact or possible duplicates", "pending-duplicates"],
          [r.attention.filter(a => a.feedback).length,"Awaiting client feedback","","feedback"], [r.attention.filter(a => a.due).length,"Overdue follow-ups","","due"]]
          .map(([n,label,status,attention]) => `<button class="agent-task issue" data-attention="${attention || ""}" data-action="agent-tab" data-tab="${status ? "inbox" : "intelligence"}" data-status="${status}"><b>${n}</b>${label}<span>→</span></button>`).join("")}
      </section>
    </div>
    <section class="panel"><div class="agent-row"><h3>Recruiter uploads</h3><span class="agent-note">All synced versions · by uploader</span></div>
      ${agentTable(["Recruiter", "Uploaded", "Extracted", "Duplicates¹", "Failed", "Pending", "Imported", "Last upload"], data.uploads.map(u => [
        `<button class="agent-link" data-action="agent-tab" data-tab="inbox" data-status="all" data-uploader="${escapeHtml(u.id)}">${escapeHtml(u.name)} →</button>`,
        u.detected, u.extracted, u.exact + u.possible, u.failed, u.pending, u.imported, agentTime(u.lastUpload)]))}
      <p class="agent-note">¹ Exact and possible duplicates. Extraction, duplicate checks and approval status can overlap.</p>
    </section>
    <section class="panel agent-planned"><h3>Planned agents</h3>
      <span>Business Development · Inactive</span><span>Executive Intelligence · Inactive</span></section>`;
}

function renderAgentInbox(v, data) {
  const c = data.counts, view = ui.mockIngestion;
  const options = [["all","All files"],["pending","Pending review"],["ready","Ready for approval"],["flagged","Flagged for review"],
    ["pending-duplicates","Pending duplicates"],["pending-failed","Pending failed extractions"],
    ["duplicates","Exact or possible duplicates"],["updated","Updated CVs"],["failed","Failed extraction"],["incomplete","Incomplete"],
    ["unsupported","Unsupported"],["extracted","Extracted"],["imported","Imported"],["dismissed","Dismissed"]];
  const rows = (view.rows || []).filter(row => {
    if (v.uploader && row.uploaderId !== v.uploader) return false;
    if (v.status === "all") return true;
    if (v.status.startsWith("pending-") && row.status !== "PENDING") return false;
    if (v.status === "pending-failed") return row.outcome === "FAILED";
    if (v.status === "duplicates" || v.status === "pending-duplicates") return ["EXACT_DUPLICATE","PROBABLE_DUPLICATE"].includes(row.classification);
    if (v.status === "updated") return row.classification === "UPDATED_CV";
    if (["ready", "flagged"].includes(v.status)) return row.status === "PENDING" && (row.classification === "NEW") === (v.status === "ready");
    return [row.status, row.outcome].includes(v.status.toUpperCase());
  });
  const preview = v.preview;
  return `${preview ? `<section class="panel agent-preview"><div class="agent-row"><h3>Inbox preview · ${preview.added} new versions</h3>
      <div class="agent-row"><button class="tool-btn" data-action="agent-cancel" ${view.loading ? "disabled" : ""}>Cancel</button>
      <button class="tool-btn primary" data-action="agent-sync" ${view.loading ? "disabled" : ""}>Sync to queue</button></div></div>
      <p class="agent-note">Only new versions enter the queue. Each import needs a separate approval.</p>
      ${agentTable(["File", "Folder owner", "Finding", "Sync status"], preview.files.map(f => [f.fileName, f.owner, f.classification.toLowerCase().replaceAll("_"," "), f.change].map(escapeHtml)))}</section>` : ""}
    <section class="panel"><div class="agent-row"><h3>Ingestion summary</h3><span class="agent-note">Last sync · ${agentTime(data.lastSync)}</span></div>
      <p class="agent-note">All ${c.detected} files · ${c.extracted} successfully extracted · ${c.failed} failed · ${c.incomplete} incomplete · ${c.unsupported} unsupported</p>
      <p class="agent-note">${c.exact} exact duplicates · ${c.possible} possible duplicates · ${c.updated} updated CVs</p>
      <div class="agent-filters">${agentSelect("uploader","Uploaded by", [["","All recruiters"], ...data.uploads.map(u => [u.id, u.name])], v.uploader)}
        ${agentSelect("status","Show",options,v.status)}<span>${rows.length} of ${c.detected} files</span></div></section>
    ${renderMockIngestionPanel(rows)}`;
}

function renderAgentIntelligence(r) {
  const filter = ui.agents.attention;
  const attention = r.attention.filter(a => !filter || a[filter]);
  const max = Math.max(1, ...r.pipeline.map(s => s.count));
  const peak = Math.max(1, ...r.weeks.map(w => w.count));
  const date = day => new Date(day + "T00:00:00Z").toLocaleDateString("en-IN",{ timeZone:"UTC", day:"numeric",month:"short" });
  const bars = (rows, top) => rows.map(([label,count]) => `<div class="agent-bar"><span>${escapeHtml(label)}</span><div><i style="width:${count * 100 / top}%"></i></div><b>${count}</b></div>`).join("");
  return `<div class="agent-split">
    <section class="panel"><h3>Submission pipeline</h3><p class="agent-note">Current stage · one count per profile</p>${bars(r.pipeline.map(s => [s.stage, s.count]), max)}</section>
    <section class="panel"><h3>Candidate pool growth</h3><p class="agent-note">Active profiles added · four weeks ending ${date(r.today)}</p>${bars(r.weeks.map(w => [date(w.from) + " – " + date(w.to), w.count]), peak)}</section>
    </div>
    <section class="panel"><h3>Open requirements · ${r.open.length}</h3><p class="agent-note">Oldest first · calendar days since opening</p>
      ${agentTable(["Requirement","Recruiter","Days open","Positions","In pipeline","Action"], r.open.map(j => [
        escapeHtml(j.title), escapeHtml(j.owner), j.age, j.openings, j.inProgress,
        `<button class="agent-link" data-action="agent-tab" data-tab="search" data-job="${escapeHtml(j.title)}">Find candidates →</button>`]))}</section>
    <section class="panel agent-attention"><div class="agent-row"><h3>Follow-ups &amp; feedback</h3>
      <div class="agent-filters">${agentSelect("attention", "Show", [["","All outstanding"],["feedback","Pending feedback"],["due","Overdue follow-ups"]], filter)}</div></div><p class="agent-note">Past due before today in India, or awaiting feedback at client review or interview.</p>
      ${agentTable(["Candidate","Recruiter","Stage","Follow-up overdue since","Feedback"], attention.map(a => [a.name, a.owner, a.stage, a.due || "—", a.feedback ? "Pending" : "—"].map(escapeHtml)), "No outstanding follow-ups or feedback.")}</section>
    <section class="panel"><h3>Recruiter activity</h3><p class="agent-note">Current assignments · interviews and offers are included in the pipeline.</p>
      ${agentTable(["Recruiter","Pool","Added in 28 days","In pipeline","Interviews","Offers","Overdue"],r.recruiters.map(u => [escapeHtml(u.name),u.pool,u.added,u.pipeline,u.interviews,u.offers,u.overdue]))}</section>`;
}

function renderAgentLog(v, data) {
  const events = data.events.filter(e => !v.group || e.group === v.group);
  return `<section class="panel"><div class="agent-row"><h3>Processing log · ${events.length} events</h3>
    <div class="agent-filters">${agentSelect("group", "Activity", [["","All activity"],["Sync","Sync runs"],["Ingestion","File processing"],["Search","Candidate search"],["Access","Access checks · latest 200"]], v.group)}</div></div>
    ${agentTable(["Time","Actor","Activity","Details"], events.slice(0,v.limit).map(e => [agentTime(e.at), e.actor, e.action, e.detail.replaceAll("_"," ")].map(escapeHtml)), "No activity yet for this filter.")}
    ${events.length > v.limit ? '<button class="tool-btn" data-action="agent-more">Show more</button>' : ""}</section>`;
}

function renderAgentCentre() {
  if (!canOpenAgentCentre()) return renderAccessDeniedPanel("Executive demo access required.");
  const v = ui.agents, data = v.data, inbox = ui.mockIngestion;
  const disabled = v.loading || inbox.loading ? "disabled" : "";
  const tabs = [["overview","Overview"],["inbox","CV ingestion"],["search","Candidate search"],["intelligence","Recruitment intelligence"],["log","Processing log"]];
  return `<div class="agents">
    <header class="panel"><div class="agent-row"><div><p class="workspace-kicker">Synthetic data · Offline demo</p>
      <h2 class="panel-title">AI Agent Control Centre</h2>
      <p class="agent-note">Manual sync and approvals only. Drive, email and live AI are off.</p></div>
      <div class="agent-row"><button class="tool-btn" data-action="agent-refresh" ${disabled}>${disabled ? "Checking…" : "Refresh"}</button>
      <button class="tool-btn primary" data-action="agent-preview" ${disabled}>Preview inbox</button></div></div>
      <nav aria-label="Agent views">${tabs.map(([id,label]) => `<button data-action="agent-tab" data-tab="${id}" aria-pressed="${id === v.tab}">${label}${id === "inbox" && data ? " · " + data.counts.pending : ""}</button>`).join("")}</nav>
    </header>
    ${v.error || inbox.error ? `<p role="alert">${escapeHtml(v.error || inbox.error)} Use Refresh to retry.</p>` : ""}
    ${v.tab !== "inbox" && inbox.message ? `<p role="status">${escapeHtml(inbox.message)}</p>` : ""}
    ${!data ? v.loading ? '<p role="status">Loading demo activity…</p>' : "" :
      v.tab === "overview" ? renderAgentOverview(data) : v.tab === "inbox" ? renderAgentInbox(v,data) :
      v.tab === "log" ? renderAgentLog(v,data) : v.tab === "search" ? renderMockSearch() : renderAgentIntelligence(data.recruitment)}
  </div>`;
}

async function runMockIngestion(action, key = "") {
  if (!ui.mockIngestion || ui.mockIngestion.loading || !canCurrentUserAccessExecutiveFinance()) return;
  const view = ui.mockIngestion;
  const row = view.rows?.find((item) => item.key === key);
  if (action === "approve" && (!row || row.classification !== "NEW" ||
      !confirm(`Import ${row.profile.name} for ${row.owner} into the local demo ATS?`))) return;
  if (action === "dismiss" && (!row || !confirm("Dismiss this upload without creating or changing a candidate?"))) return;
  const token = auth.token;
  view.loading = true;
  view.error = "";
  view.message = "";
  renderSection();
  try {
    const read = action === "refresh";
    const response = await fetch(buildApiUrl("/api/agents/ingestion"), {
      method: read ? "GET" : "POST", cache: "no-store", signal: AbortSignal.timeout(30000),
      headers: getAuthHeaders(read ? {} : { "Content-Type": "application/json" }),
      body: read ? undefined : JSON.stringify({ action, key, reviewId: row?.reviewId, previewId: action === "sync" ? ui.agents?.preview?.previewId : undefined })
    });
    const body = await response.json();
    if (auth.token !== token || ui.mockIngestion !== view) return;
    if (ui.agents) ui.agents.preview = null;
    if (action === "preview" && response.ok && body.success && body.preview && ui.agents) {
      ui.agents.preview = body.preview;
      return;
    }
    if (!response.ok || !body.success || !Array.isArray(body.rows)) {
      throw new Error(body?.error?.message || "Could not load the review queue.");
    }
    view.rows = body.rows;
    view.message = body.message;
    if (action === "sync" && ui.agents) { ui.agents.uploader = ""; ui.agents.status = "pending"; }
    if (action === "approve") {
      if (ui.mockSearch) ui.mockSearch.data = null;
      await hydrateStateFromBackend({ background: true });
    }
    if (ui.activeSection === "ai-agents" && ui.mockIngestion === view) await loadAgentCentre();
  } catch (error) {
    view.error = error instanceof Error ? error.message : "Refresh the review queue.";
    view.rows = null;
    if (ui.agents && ui.mockIngestion === view) ui.agents.preview = null;
  } finally {
    view.loading = false;
    if (auth.token === token && ["dashboard","ai-agents"].includes(ui.activeSection) && ui.mockIngestion === view) renderSection();
  }
}

function renderMockIngestionPanel(filteredRows) {
  const view = ui.mockIngestion;
  const rows = filteredRows || view.rows || [];
  const pending = rows.filter((row) => row.status === "PENDING");
  const ready = pending.filter((row) => row.classification === "NEW").length;
  const labels = { NEW: "Ready for approval", EXACT_DUPLICATE: "Exact duplicate", UPDATED_CV: "Updated CV",
    PROBABLE_DUPLICATE: "Possible duplicate", REVIEW: "Needs review", IMPORTED: "Imported", DISMISSED: "Dismissed" };
  const field = (title, value) => `<div><dt>${escapeHtml(title)}</dt><dd>${escapeHtml(value || "Unconfirmed")}</dd></div>`;
  const disabled = view.loading ? "disabled" : "";
  const renderRow = (row) => {
    const profile = row.profile;
    const open = row.status === "PENDING";
    const label = labels[open ? row.classification : row.status];
    const approval = open && row.classification === "NEW";
    const key = escapeHtml(row.key);
    return `<details data-mock-review="${key}" ${view.expanded?.has(row.key) ? "open" : ""}>
      <summary><strong>${escapeHtml(profile?.name || row.fileName)}</strong>
        <span class="meta">${escapeHtml(row.owner)}</span><span class="mock-status ${approval ? "ready" : ""}">${escapeHtml(label)}</span></summary>
      <div class="mock-details">
        <p class="meta">${escapeHtml(row.fileName)} · v${escapeHtml(row.version)} · Uploaded by ${escapeHtml(row.uploader)} · ${escapeHtml(row.uploadedAt.slice(0, 10))}</p>
        ${open ? `<p>${escapeHtml(row.reason)}</p>` : ""}
        ${profile ? `<dl>
          ${field("Current role", profile.role)}${field("Organisation", profile.company)}
          ${field("Experience", profile.experience == null ? "" : profile.experience + " years")}
          ${field("Email", profile.email)}${field("Phone", profile.phone)}${field("Location", profile.location)}
          ${field("Skills", profile.skills.join(", "))}${field("Education", profile.education)}
          ${field("Certifications", profile.certifications.join(", "))}
          ${field("Notice period", profile.commercial.noticePeriod)}${field("Availability", profile.commercial.availability)}
          ${field("Contract rate", profile.commercial.contractRate)}
          ${field("Current compensation", profile.commercial.currentCompensation)}${field("Expected compensation", profile.commercial.expectedCompensation)}
          ${field("Preferred location", profile.commercial.preferredLocation)}${field("Shift flexibility", profile.commercial.shiftFlexibility)}
          ${field("Hiring preference", profile.commercial.hiringPreference)}
        </dl>${profile.projects.map((project) => `<p>${escapeHtml(project)}</p>`).join("")}` : ""}
        <p class="meta">${row.history.map((event) => escapeHtml(event.action + " by " + event.actor + " · " + new Date(event.at).toLocaleString())).join("<br>")}</p>
        ${approval ? `<button class="tool-btn" data-action="mock-approve" data-key="${key}" ${disabled}>Approve &amp; import</button>` : ""}
        ${open ? `<button class="tool-btn" data-action="mock-dismiss" data-key="${key}" ${disabled}>Dismiss upload</button>` : ""}
      </div></details>`;
  };
  return `<section class="panel mock-inbox" aria-busy="${Boolean(view.loading)}">
    <div class="section-heading-row"><div>
      <p class="panel-kicker">Local demo · Synthetic data</p><h2 class="panel-title">CV review queue</h2>
      <p class="panel-subtitle">${filteredRows ? "Open a file to check the extracted details. Only new profiles can be imported." : "Scan sample folders, review extracted details and approve one profile at a time. No live Drive connection."}</p>
    </div>${filteredRows ? "" : `<div class="mock-actions">
      <button class="tool-btn" data-action="mock-scan" ${disabled}>Scan sample CVs</button>
      <button class="tool-btn" data-action="mock-refresh" ${disabled}>Refresh queue</button>
    </div>`}</div>
    <p role="status" class="meta">${escapeHtml(view.loading ? "Checking…" : view.message || "")}</p>
    ${view.error ? `<p role="alert">${escapeHtml(view.error)}</p>` : ""}
    ${view.rows ? `<div class="mock-counts"><span>${rows.length} files</span><span>${ready} ready</span>
      <span>${pending.length - ready} flagged</span><span>${rows.filter((row) => row.status === "IMPORTED").length} imported</span>
      <span>${rows.filter((row) => row.status === "DISMISSED").length} dismissed</span></div>` : ""}
    ${filteredRows && !rows.length && !view.loading ? '<p class="agent-empty">No files match these filters.</p>' : ""}
    ${pending.map(renderRow).join("")}${rows.filter((row) => row.status !== "PENDING").map(renderRow).join("")}
  </section>`;
}

async function loadDrivePreview(sync = false) {
  if (!ui.driveDiscoveryEnabled || !canCurrentUserAccessExecutiveFinance() || isEnvironmentManagedUser(auth.user) || ui.drivePreview.loading) return;
  const sessionToken = auth.token;
  const previewId = ui.drivePreview.previewId;
  if (sync && !previewId) return;
  ui.drivePreview = { loading: true, syncing: sync, folders: null, error: "" };
  renderSection();
  try {
    const response = await fetch(buildApiUrl("/api/agents/drive/preview"), {
      method: sync ? "POST" : "GET",
      headers: getAuthHeaders(sync ? { "Content-Type": "application/json" } : {}),
      body: sync ? JSON.stringify({ previewId }) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(120000)
    });
    const body = await response.json();
    if (!response.ok || !body.success || !Array.isArray(body.folders)) {
      throw new Error(body?.error?.message || "Drive preview is unavailable.");
    }
    if (auth.token !== sessionToken || !ui.driveDiscoveryEnabled || !canCurrentUserAccessExecutiveFinance()) return;
    ui.drivePreview = {
      folders: body.folders, previewId: sync ? null : body.previewId,
      message: sync ? `Recorded ${body.added} new file versions. No candidates were imported.` : ""
    };
  } catch (error) {
    if (auth.token === sessionToken) ui.drivePreview.error = error instanceof Error ? error.message : "Drive preview is unavailable.";
  } finally {
    if (auth.token === sessionToken) {
      ui.drivePreview.loading = false;
      if (ui.activeSection === "dashboard") renderSection();
    }
  }
}

function renderDrivePreviewPanel() {
  const view = ui.drivePreview;
  const folders = Array.isArray(view.folders) ? view.folders : [];
  const count = folders.reduce((n, folder) => n + folder.files.length, 0);
  const ready = folders.some((folder) => folder.files.some((file) => file.tracking === "New version"));
  return `<section class="panel drive-preview" aria-busy="${Boolean(view.loading)}">
    <div class="section-heading-row">
      <div>
        <p class="panel-kicker">AI recruitment agent</p>
        <h2 class="panel-title">Drive CV preview</h2>
        <p class="panel-subtitle">Check file types and sizes by recruiter. Sync records file versions in the ATS without opening CVs, importing candidates or changing Drive.</p>
      </div>
      <div class="drive-actions">
        <button class="tool-btn" type="button" data-action="preview-drive-uploads" ${view.loading ? "disabled" : ""}>
          ${view.loading ? (view.syncing ? "Syncing…" : "Checking…") : "Preview Drive uploads"}
        </button>
        ${view.previewId && ready ? '<button class="tool-btn" type="button" data-action="sync-drive-uploads">Sync file list</button>' : ""}
      </div>
    </div>
    ${view.error ? `<p role="alert" class="finance-data-warning">${escapeHtml(view.error)}</p>` : ""}
    ${view.folders ? `<p role="status" class="meta">${count} files across ${folders.length} folders. ${escapeHtml(view.message || "")}</p>` : ""}
    ${folders.map((folder, index) => `<details data-drive-folder="${index}" ${view.expanded?.has(index) ? "open" : ""}>
      <summary>${escapeHtml(findById(state.users, folder.ownerUserId)?.name || "Mapped recruiter")} · ${folder.files.length} files</summary>
      ${folder.files.length ? `<ul>${folder.files.map((file) =>
        `<li><span dir="auto">${escapeHtml(file.name)}</span><span class="meta">${escapeHtml(file.eligibility)} · ${escapeHtml(file.tracking)}</span></li>`
      ).join("")}</ul>` : "<p>No files found.</p>"}
    </details>`).join("")}
  </section>`;
}

function renderRecruiterDailyWorkspace(candidates) {
  const active = candidates.filter((candidate) => !PIPELINE_INACTIVE_STAGES.has(candidate.stage));
  const counts = ["overdue", "today", "upcoming", "unscheduled"].reduce((acc, key) => {
    acc[key] = active.filter((candidate) => getCandidateWorkQueue(candidate) === key).length;
    return acc;
  }, {});
  const priorities = active
    .filter((candidate) => ["overdue", "today", "upcoming"].includes(getCandidateWorkQueue(candidate)))
    .sort((a, b) => String(normalizeCandidateTracking(a).nextStepDate).localeCompare(String(normalizeCandidateTracking(b).nextStepDate)))
    .slice(0, 8);
  return `
    <section class="panel daily-workspace-panel">
      <div class="candidate-list-head"><div><p class="panel-kicker">Daily workspace</p><h2 class="panel-title">Follow-ups that move hiring forward</h2><p class="panel-subtitle">Open a focused queue instead of maintaining a separate tracker.</p></div></div>
      <div class="daily-queue-grid">
        ${[["overdue", "Overdue", counts.overdue], ["today", "Due today", counts.today], ["upcoming", "Next 7 days", counts.upcoming], ["unscheduled", "No follow-up", counts.unscheduled]].map(([key, label, count]) => `<button class="daily-queue-card" type="button" data-action="open-candidate-work-queue" data-queue="${key}"><strong>${count}</strong><span>${label}</span></button>`).join("")}
      </div>
      <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Role / Job</th><th>Recruiter</th><th>Next step</th><th>Due</th></tr></thead><tbody>${priorities.length ? priorities.map((candidate) => { const tracking = normalizeCandidateTracking(candidate); const job = findById(state.jobs, candidate.jobId); return `<tr><td><button class="link-button" type="button" data-action="open-daily-candidate" data-candidate-id="${escapeHtml(candidate.id)}">${escapeHtml(candidate.name)}</button></td><td>${escapeHtml(job?.title || candidate.currentRole || "Unassigned")}</td><td>${escapeHtml(candidate.recruiter || "Unassigned")}</td><td>${escapeHtml(tracking.nextStep || "Follow up")}</td><td>${escapeHtml(tracking.nextStepDate || "Not set")}</td></tr>`; }).join("") : `<tr><td colspan="5" class="empty">No dated follow-ups yet. Add them from the candidate grid.</td></tr>`}</tbody></table></div>
    </section>`;
}

function renderDashboardLoadError(message) {
  return `
    <section class="panel auth-guard-panel container-fluid">
      <div class="row align-items-center g-4">
        <div class="col-lg-8">
          <p class="panel-kicker">Database Error</p>
          <h2 class="panel-title">Unable to load dashboard data</h2>
          <p class="panel-subtitle">${escapeHtml(message || "The dashboard could not read from the backend database.")}</p>
          <p class="panel-subtitle">This is not a valid zero-count state. Verify the production database and retry.</p>
        </div>
        <div class="col-lg-4 d-flex justify-content-lg-end gap-2">
          <button class="tool-btn primary" data-action="retry-bootstrap" type="button">Retry</button>
          <button class="tool-btn" data-action="go-section" data-section="diagnostics" type="button">Diagnostics</button>
        </div>
      </div>
    </section>
  `;
}

function renderAccessDeniedPanel(message) {
  return `
    <section class="panel auth-guard-panel container-fluid">
      <div class="row align-items-center g-4">
        <div class="col-lg-8">
          <p class="panel-kicker">Access Restricted</p>
          <h2 class="panel-title">You do not have access to this section</h2>
          <p class="panel-subtitle">${escapeHtml(message || "Contact CEO or Managing Director for access.")}</p>
        </div>
      </div>
    </section>
  `;
}

async function loadDiagnostics() {
  if (ui.diagnostics.isLoading) return;

  ui.diagnostics.isLoading = true;
  ui.diagnostics.error = "";

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.diagnostics), {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });
    const payload = await response.json().catch(() => ({}));
    if (!payload || typeof payload !== "object") {
      throw new Error(`Diagnostics failed with HTTP ${response.status}`);
    }
    ui.diagnostics.data = payload;
    ui.diagnostics.lastLoadedAt = new Date().toISOString();
    if (!response.ok && !payload.checks) {
      throw new Error(payload?.error?.message || `Diagnostics failed with HTTP ${response.status}`);
    }
  } catch (error) {
    ui.diagnostics.error = error instanceof Error ? error.message : "Unable to load diagnostics";
  } finally {
    ui.diagnostics.isLoading = false;
    if (ui.activeSection === "diagnostics") renderSection();
  }
}

function renderDiagnosticsSection() {
  if (!canCurrentUserAccessFounderWorkspace()) {
    return renderAccessDeniedPanel("Diagnostics are restricted to CEO, Managing Director, and Admin users.");
  }

  const data = ui.diagnostics.data;
  const checks = data?.checks || {};
  const diagnostics = data?.diagnostics || {};
  const ai = diagnostics.ai || {};
  const database = checks.database || {};
  const runtimeStorage = checks.runtimeStorage || {};
  const configuration = checks.configuration || {};
  const counts = diagnostics.counts || {};

  return `
    <section class="panel command-hero">
      <div>
        <p class="panel-kicker">Admin Diagnostics</p>
        <h2 class="panel-title">Production health and data source checks</h2>
        <p class="panel-subtitle">Use this page to verify API, database, storage durability, table reads, and deployment safety before trusting dashboard counts.</p>
      </div>
      <div class="quick-action-grid">
        ${diagnosticTile("API Status", data ? (data.success ? "Ready" : "Degraded") : ui.diagnostics.isLoading ? "Loading" : "Unknown")}
        ${diagnosticTile("Database", database.ok ? `${database.provider || "unknown"}` : "Not readable")}
        ${diagnosticTile("Durable Storage", database.durable ? "Yes" : "No")}
        ${diagnosticTile("Environment", database.environment || "unknown")}
      </div>
    </section>

    ${ui.diagnostics.error ? `<section class="panel"><p class="empty-text">${escapeHtml(ui.diagnostics.error)}</p></section>` : ""}

    <section class="panel">
      <div class="section-head">
        <div>
          <h2 class="panel-title">Database Read Status</h2>
          <p class="panel-subtitle">Counts are read from the durable RuntimeState records used by the live ATS.</p>
        </div>
        <button class="tool-btn primary" data-action="reload-diagnostics" type="button">Refresh Diagnostics</button>
      </div>
      <div class="metrics-grid">
        ${metricCard("Candidates", counts.candidates ?? "Error")}
        ${metricCard("Jobs", counts.jobs ?? "Error")}
        ${metricCard("Clients", counts.clients ?? "Error")}
        ${metricCard("Activities", counts.activities ?? "Error")}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Configuration Findings</h2>
      <div class="table-wrap">
        <table>
          <tbody>
            <tr><td>Database Provider</td><td>${escapeHtml(database.provider || "unknown")}</td></tr>
            <tr><td>Database Durable</td><td>${database.durable ? "Yes" : "No"}</td></tr>
            <tr><td>Runtime Storage</td><td>${escapeHtml(runtimeStorage.path || "-")} (${runtimeStorage.durable ? "durable" : "not durable"})</td></tr>
            <tr><td>Migration Version</td><td>${escapeHtml(diagnostics.migrationVersion || "not_available")}</td></tr>
            <tr><td>Latest Record Created</td><td>${escapeHtml(diagnostics.latestRecordCreated || "-")}</td></tr>
            <tr><td>Latest Successful Write</td><td>${escapeHtml(diagnostics.latestSuccessfulWrite || "-")}</td></tr>
            <tr><td>Last Backup Status</td><td>${escapeHtml(diagnostics.lastBackupStatus || "not_configured")}</td></tr>
            <tr><td>AI Provider</td><td>${escapeHtml(ai.provider || "unknown")}</td></tr>
            <tr><td>AI Model</td><td>${escapeHtml(ai.model || "-")}</td></tr>
            <tr><td>AI Status</td><td>${escapeHtml(ai.status || "unknown")}</td></tr>
            <tr><td>AI Error Category</td><td>${escapeHtml(ai.errorCategory || "-")}</td></tr>
            <tr><td>AI Fallback</td><td>${escapeHtml(ai.fallbackStatus || "ready")}</td></tr>
            <tr><td>AI Last Success</td><td>${escapeHtml(ai.lastSuccessfulRequestAt || "-")}</td></tr>
            <tr><td>Application Version</td><td>${escapeHtml(diagnostics.applicationVersion || "-")}</td></tr>
          </tbody>
        </table>
      </div>
      ${Array.isArray(configuration.issues) && configuration.issues.length ? `<div class="profile-summary"><strong>Issues:</strong> ${configuration.issues.map(escapeHtml).join(" | ")}</div>` : ""}
    </section>
  `;
}

function diagnosticTile(label, value) {
  return `<article class="quick-action-card"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(String(value))}</span></article>`;
}

function renderTargetAchievementTracker() {
  if (!canCurrentUserAccessExecutiveFinance()) return "";
  const rows = getRecruiterPerformanceRows({ currentMonthOnly: true });
  const totalCandidateTarget = rows.reduce((acc, item) => acc + Number(item.monthlyTarget || 0), 0);
  const totalCandidates = rows.reduce((acc, item) => acc + item.candidates, 0);
  const totalRevenueTarget = rows.reduce((acc, item) => acc + Number(item.revenueTarget || 0), 0);
  const totalRevenue = rows.reduce((acc, item) => acc + item.revenue, 0);
  const totalMargin = rows.reduce((acc, item) => acc + item.margin, 0);

  return `
    <section class="panel">
      <div class="section-heading-row">
        <div>
          <h2 class="panel-title">Monthly TA Target vs Achievement</h2>
          <p class="panel-subtitle">Candidate and revenue targets are monthly. Revenue and margin are recognised in the current calendar month only; closed contracts are excluded.</p>
        </div>
        <div class="tracker-summary">
          <span>${totalCandidates}/${totalCandidateTarget || "-"} monthly candidates</span>
          <span>${formatCurrency(totalRevenue)} / ${formatCurrency(totalRevenueTarget)} monthly revenue</span>
          <span>Margin ${formatCurrency(totalMargin)}</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>TA</th>
              <th>Monthly Candidate Target</th>
              <th>Achievement</th>
              <th>Onboarded</th>
              <th>Monthly Revenue Target</th>
              <th>Revenue This Month</th>
              <th>Margin</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              rows.length
                ? rows
                    .map((row) => {
                      const editable = canCurrentUserManageTaRow(row);
                      return `
                        <tr>
                          <td>
                            <strong>${escapeHtml(row.name)}</strong><br />
                            <span class="muted-cell">${escapeHtml(row.team)}</span>
                          </td>
                          <td>
                            <input
                              class="tracker-input"
                              type="number"
                              min="0"
                              data-tracker-field="monthlyTarget"
                              data-user-id="${escapeHtml(row.userId)}"
                              value="${Number(row.monthlyTarget || 0)}"
                              ${editable && row.userId ? "" : "disabled"}
                            />
                            <span class="muted-cell">${Number(row.monthlyTarget || 0) * 12} annual run-rate</span>
                          </td>
                          <td>
                            <div class="target-cell">
                              <span>${row.candidates}/${row.monthlyTarget || "-"}</span>
                              ${progressBar(row.targetAttainment)}
                            </div>
                          </td>
                          <td>${row.joined}</td>
                          <td>
                            <input
                              class="tracker-input"
                              type="number"
                              min="0"
                              data-tracker-field="revenueTarget"
                              data-user-id="${escapeHtml(row.userId)}"
                              value="${Number(row.revenueTarget || 0)}"
                              ${editable && row.userId ? "" : "disabled"}
                            />
                            <span class="muted-cell">${formatCurrency(Number(row.revenueTarget || 0) * 12)} annual run-rate</span>
                          </td>
                          <td>
                            <div class="target-cell">
                              <span>${formatCurrency(row.revenue)}</span>
                              ${progressBar(row.revenueAttainment)}
                            </div>
                          </td>
                          <td>
                            <strong>${formatCurrency(row.margin)}</strong><br />
                            <span class="muted-cell">${formatPercent(row.marginPercent)} margin</span>
                          </td>
                          <td>
                            <button class="tool-btn" type="button" data-action="save-ta-targets" data-user-id="${escapeHtml(row.userId)}" ${
                              editable && row.userId ? "" : "disabled"
                            }>
                              Save Monthly Target
                            </button>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
                : `<tr><td colspan="8" class="empty">No TA performance data available.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderRecruiterDashboardPerformance() {
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const currentUser = getCurrentUser();
  const ranked = rankRecruiterPerformanceRows(
    getRecruiterPerformanceRows({ includeAll: true, currentMonthOnly: true, ignoreSearch: true })
  );
  const currentUserKeys = new Set(
    [currentUser?.name, currentUser?.email]
      .map(normalizePersonKey)
      .filter(Boolean)
  );
  const currentIndex = ranked.findIndex(
    (row) =>
      (currentUser?.id && row.userId === currentUser.id) ||
      currentUserKeys.has(normalizePersonKey(row.name))
  );

  if (currentIndex < 0) {
    return `
      <section class="panel">
        <h2 class="panel-title">My Target &amp; Leaderboard</h2>
        <p class="panel-subtitle">Your recruiter profile is active, but no performance row is available yet. Ask a founder or TA Manager to confirm your target setup.</p>
      </section>
    `;
  }

  const row = ranked[currentIndex];
  const rank = currentIndex + 1;
  const candidateRemaining = Math.max(Number(row.monthlyTarget || 0) - row.candidates, 0);
  const revenueRemaining = Math.max(Number(row.revenueTarget || 0) - row.revenue, 0);
  let nearbyStart = Math.max(0, currentIndex - 1);
  let nearbyEnd = Math.min(ranked.length, nearbyStart + 3);
  nearbyStart = Math.max(0, nearbyEnd - 3);
  nearbyEnd = Math.min(ranked.length, nearbyStart + 3);
  const nearbyRows = ranked.slice(nearbyStart, nearbyEnd);

  return `
    <section class="panel recruiter-progress-panel">
      <div class="section-heading-row">
        <div>
          <p class="panel-kicker">My Monthly Performance</p>
          <h2 class="panel-title">Target progress &amp; leaderboard standing</h2>
          <p class="panel-subtitle">Live progress for ${escapeHtml(row.name)} in the current calendar month.</p>
        </div>
        <div class="tracker-summary">
          <span>Rank #${rank} of ${ranked.length}</span>
          <span>Score ${row.score}</span>
          <span>${formatPercent(row.targetAttainment)} candidate target</span>
        </div>
      </div>

      <div class="metrics-grid">
        ${metricCard("Monthly Candidate Target", row.monthlyTarget || "Not set")}
        ${metricCard("Candidates Added", row.candidates)}
        ${metricCard("Submitted", row.submitted)}
        ${metricCard("Joined", row.joined)}
        ${canViewFinance ? metricCard("Monthly Revenue Target", formatCurrency(row.revenueTarget)) : ""}
        ${metricCard("Leaderboard Rank", `#${rank} / ${ranked.length}`)}
      </div>

      <div class="graph-grid recruiter-progress-grid">
        <article class="chart-card">
          <div class="chart-card-head">
            <h3>Monthly candidate target</h3>
            <p>${row.candidates} achieved · ${candidateRemaining} remaining</p>
          </div>
          <div class="target-cell recruiter-target-progress">
            <strong>${row.candidates} / ${row.monthlyTarget || "-"}</strong>
            ${progressBar(row.targetAttainment)}
            <span class="muted-cell">${formatPercent(row.targetAttainment)} complete</span>
          </div>
        </article>
        ${canViewFinance ? `<article class="chart-card">
          <div class="chart-card-head">
            <h3>Monthly revenue target</h3>
            <p>${formatCurrency(row.revenue)} achieved · ${formatCurrency(revenueRemaining)} remaining</p>
          </div>
          <div class="target-cell recruiter-target-progress">
            <strong>${formatCurrency(row.revenue)} / ${formatCurrency(row.revenueTarget)}</strong>
            ${progressBar(row.revenueAttainment)}
            <span class="muted-cell">${formatPercent(row.revenueAttainment)} complete</span>
          </div>
        </article>` : ""}
      </div>

      <div class="table-wrap recruiter-nearby-standings">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Recruiter</th>
              <th>Target Progress</th>
              <th>Submitted</th>
              <th>Joined</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            ${nearbyRows
              .map((item) => {
                const itemIndex = ranked.indexOf(item);
                const isCurrent = itemIndex === currentIndex;
                return `
                  <tr class="${isCurrent ? "leaderboard-self" : ""}">
                    <td><span class="rank-pill">${itemIndex + 1}</span></td>
                    <td><strong>${escapeHtml(item.name)}</strong>${isCurrent ? '<br /><span class="muted-cell">You</span>' : ""}</td>
                    <td>
                      <div class="target-cell">
                        <span>${item.candidates}/${item.monthlyTarget || "-"} · ${formatPercent(item.targetAttainment)}</span>
                        ${progressBar(item.targetAttainment)}
                      </div>
                    </td>
                    <td>${item.submitted}</td>
                    <td>${item.joined}</td>
                    <td><strong>${item.score}</strong></td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderOnboardedRevenueTracker(finance = getFinanceContext()) {
  if (!canCurrentUserAccessExecutiveFinance()) return "";
  const rows = getOnboardedRevenueRows(finance);
  const missingClientAssignments = rows.filter((row) => !row.clientId);

  return `
    <section class="panel">
      <div class="section-heading-row">
        <div>
          <h2 class="panel-title">Onboarded Revenue & Margin</h2>
          <p class="panel-subtitle">Editing the deployments in ${escapeHtml(finance.selectedPeriodLabel)} with the filters above. C2C inputs are monthly rates; FTE inputs are one-time fees. Summary amounts are recognised for this period. Changes to C2C rates apply from the project start and can change historical totals.</p>
        </div>
        <div class="tracker-summary">
          <span>Recognised revenue ${formatCurrency(finance.total.revenue)}</span>
          <span>Recognised cost ${formatCurrency(finance.total.cost)}</span>
          <span>Recognised margin ${formatCurrency(finance.total.margin)}</span>
        </div>
      </div>
      ${
        missingClientAssignments.length
          ? `<p class="finance-data-warning">Client assignment required for ${missingClientAssignments.length} deployed candidate${missingClientAssignments.length === 1 ? "" : "s"}. Their revenue will remain flagged until a client is saved.</p>`
          : ""
      }
      <div class="finance-editor-list">
        ${
          rows.length
            ? rows
                .map((row) => {
                  // This tracker is already restricted to CEO/MD. Do not apply
                  // recruiter ownership here: executives need to correct finance
                  // for every deployed candidate, including another TA's rows.
                  const editable = canCurrentUserAccessExecutiveFinance();
                  const draftValue = (field, savedValue = "") => getFinanceEditDraftValue(row.placementId, field, savedValue);
                  const clientId = draftValue("clientId", row.clientId);
                  const projectStartDate = draftValue("projectStartDate", row.projectStartDate || "");
                  const billingStatus = draftValue("billingStatus", row.billingStatus || "Not Started");
                  const billableStartDate = draftValue("billableStartDate", row.billableStartDate || projectStartDate || "");
                  const projectEndDate = draftValue("projectEndDate", row.projectEndDate || "");
                  const recognitionDate = draftValue("recognitionDate", row.recognitionDate || row.date || "");
                  const revenue = draftValue("revenue", String(Number(row.revenue || 0)));
                  const cost = draftValue("cost", String(Number(row.cost || 0)));
                  const isContractual = row.engagementType === "Contractual";
                  return `
                    <article class="finance-editor-card" data-finance-placement-id="${escapeHtml(row.placementId)}">
                      <div class="finance-editor-card-head">
                        <div class="finance-editor-person"><strong>${escapeHtml(row.candidateName)}</strong><span>${escapeHtml(row.jobTitle)}</span><span>TA · ${escapeHtml(row.recruiter)}</span>${row.multiplePlacements ? '<span>Multiple placements · check client and dates for this record</span>' : ""}</div>
                        <div class="finance-editor-status"><span class="badge ${isContractual ? "yellow" : "green"}">${escapeHtml(row.engagementType)}</span><span class="muted-cell">${escapeHtml(row.contractStatus)}</span></div>
                      </div>
                      <div class="finance-editor-fields">
                        <label><span>Client</span><select class="tracker-input tracker-client-select" data-finance-field="clientId" data-candidate-id="${escapeHtml(row.candidateId)}" ${editable ? "" : "disabled"}><option value="">Assign client *</option>${state.clients.map((client) => `<option value="${escapeHtml(client.id)}" ${clientId === client.id ? "selected" : ""}>${escapeHtml(client.name)}</option>`).join("")}</select></label>
                        <label><span>${isContractual ? "Planned start" : "Recognition date"}</span><input class="tracker-input" type="date" data-finance-field="${isContractual ? "projectStartDate" : "recognitionDate"}" data-candidate-id="${escapeHtml(row.candidateId)}" value="${escapeHtml(String(isContractual ? projectStartDate : recognitionDate))}" ${editable ? "" : "disabled"} /></label>
                        ${isContractual ? `<label><span>Billing status</span><select class="tracker-input" data-finance-field="billingStatus" data-candidate-id="${escapeHtml(row.candidateId)}" ${editable ? "" : "disabled"}><option value="Not Started" ${billingStatus === "Not Started" ? "selected" : ""}>Not started</option><option value="Active" ${billingStatus === "Active" ? "selected" : ""}>Active</option></select></label><label><span>Billable start</span><input class="tracker-input" type="date" data-finance-field="billableStartDate" data-candidate-id="${escapeHtml(row.candidateId)}" value="${escapeHtml(String(billableStartDate))}" ${editable ? "" : "disabled"} /></label><label><span>Contract end</span><input class="tracker-input" type="date" data-finance-field="projectEndDate" data-candidate-id="${escapeHtml(row.candidateId)}" value="${escapeHtml(String(projectEndDate))}" ${editable ? "" : "disabled"} /></label>` : ""}
                        <label><span>${isContractual ? "Monthly bill" : "FTE fee"}</span><input class="tracker-input" type="number" min="0" data-finance-field="revenue" data-candidate-id="${escapeHtml(row.candidateId)}" value="${escapeHtml(String(revenue))}" ${editable ? "" : "disabled"} /></label>
                        <label><span>${isContractual ? "Monthly cost" : "FTE cost"}</span><input class="tracker-input" type="number" min="0" data-finance-field="cost" data-candidate-id="${escapeHtml(row.candidateId)}" value="${escapeHtml(String(cost))}" ${editable ? "" : "disabled"} /></label>
                        <div class="finance-editor-margin"><span>${isContractual ? "Monthly margin" : "FTE margin"}</span><strong>${formatCurrency(row.margin)}</strong><small>${formatPercent(row.marginPercent)} margin</small></div>
                      </div>
                      <div class="finance-editor-actions"><button class="tool-btn" type="button" data-action="save-placement-finance" data-candidate-id="${escapeHtml(row.candidateId)}" data-placement-id="${escapeHtml(row.placementId)}" ${editable ? "" : "disabled"}>Save finance</button></div>
                    </article>
                  `;
                })
                .join("")
            : `<div class="empty finance-editor-empty">No onboarded deployments match the current filters.</div>`
        }
      </div>
    </section>
  `;
}

function renderClosureTrackerPanel(metrics) {
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const rows = metrics.byType;
  const stageRows = metrics.stageSteps;
  const ratingRows = metrics.ratingRows;

  return `
    <section class="panel">
      <div class="section-heading-row">
        <div>
          <h2 class="panel-title">Closure Tracker</h2>
          <p class="panel-subtitle">MTD/YTD closure count split by FTE and recurring Contractual hires, with screened, rejected, submitted and manager rating coverage.</p>
        </div>
        <div class="tracker-summary">
          <span>YTD Closures ${metrics.ytdClosures}</span>
          <span>MTD Closures ${metrics.mtdClosures}</span>
          <span>Avg Rating ${formatRating(metrics.avgOverallRating)}/10</span>
        </div>
      </div>

      <div class="metrics-grid">
        ${metricCard("MTD Screened", metrics.mtdScreened)}
        ${metricCard("MTD Submitted", metrics.mtdSubmitted)}
        ${metricCard("MTD Rejected", metrics.mtdRejected)}
        ${metricCard("YTD Screened", metrics.ytdScreened)}
        ${metricCard("YTD Submitted", metrics.ytdSubmitted)}
      </div>

      <div class="graph-grid tracker-graph-grid">
        ${horizontalChart("YTD Closure Type", "Full time vs recurring contractual closures", rows.map((row) => ({
          label: row.type,
          value: row.ytd,
          meta: `${row.mtd} MTD`
        })))}
        ${horizontalChart("Candidate Steps", "Current candidate movement across further hiring steps", stageRows)}
        ${horizontalChart("Manager Rating", "Technical, communication and overall averages", ratingRows, formatRating, 10)}
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Closure Type</th>
              <th>MTD</th>
              <th>YTD</th>
              ${canViewFinance ? "<th>Revenue</th><th>Margin</th>" : ""}
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr>
                    <td><strong>${escapeHtml(row.type)}</strong></td>
                    <td>${row.mtd}</td>
                    <td>${row.ytd}</td>
                    ${canViewFinance ? `<td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.margin)}</td>` : ""}
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderCandidatesSection() {
  const view = ui.candidates.view === "deleted" ? "deleted" : "active";
  const localPage = getLocalCandidatesPage(view);
  const workspaceFilterActive = ui.candidates.qualityFilter !== "all" || ui.candidates.workQueue !== "all";
  const workspacePage = workspaceFilterActive ? getCandidateWorkspacePage(view) : null;
  const rows = workspacePage?.rows || (ui.api.connected ? ui.candidates.pageRows || [] : localPage.rows);
  const total = workspacePage?.total ?? (ui.api.connected ? Number(ui.candidates.total || 0) : localPage.total);
  const totalPages = workspacePage?.totalPages ?? (ui.api.connected ? Math.max(1, Number(ui.candidates.totalPages || 1)) : localPage.totalPages);
  const currentPage = workspacePage?.page ?? (ui.api.connected ? Math.max(1, Number(ui.candidates.page || 1)) : localPage.page);
  const limit = workspacePage?.limit ?? (ui.api.connected ? Math.max(1, Number(ui.candidates.limit || 25)) : localPage.limit);
  const sortBy = normalizeCandidateSortBy(ui.candidates.sortBy);
  const sortDir = normalizeCandidateSortDir(ui.candidates.sortDir);
  const hasRows = rows.length > 0;
  const pageStart = total ? (currentPage - 1) * limit + 1 : 0;
  const pageEnd = total ? pageStart + rows.length - 1 : 0;

  const activeCount = ui.api.connected
    ? Number(ui.candidates.activeCount || 0)
    : filteredCandidates({ mode: "active", ignoreSearch: true }).length;
  const deletedCount = ui.api.connected
    ? Number(ui.candidates.deletedCount || 0)
    : filteredCandidates({ mode: "deleted", ignoreSearch: true }).length;
  const selectedCandidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
  if (selectedCandidate && (!ui.candidates.editDraft || ui.candidates.editDraft.id !== selectedCandidate.id)) {
    ui.candidates.editDraft = candidateDraftFromRecord(selectedCandidate);
  }
  if (!selectedCandidate || (view === "active" && isCandidateDeleted(selectedCandidate)) || (view === "deleted" && !isCandidateDeleted(selectedCandidate))) {
    ui.candidates.selectedId = "";
    ui.candidates.editDraft = null;
  }
  const hasSelectedCandidate = Boolean(ui.candidates.selectedId && ui.candidates.editDraft);
  const activeCandidates = filteredCandidates({ mode: "active", ignoreSearch: true });
  const qualityCounts = activeCandidates.reduce((acc, candidate) => {
    getCandidateQualityIssues(candidate).forEach((issue) => { acc[issue] = Number(acc[issue] || 0) + 1; });
    return acc;
  }, {});
  const selectedIds = new Set(ui.candidates.selectedIds || []);
  const allPageSelected = rows.length > 0 && rows.every((candidate) => selectedIds.has(candidate.id));

  return `
    <section class="candidates-layout ${hasSelectedCandidate ? "has-profile" : "is-list-only"}">
      <article class="panel candidate-list-panel">
        <div class="candidate-list-head">
          <div>
            <h2 class="panel-title">Candidates</h2>
            <p class="panel-subtitle">Browse the full list, then select a candidate to view or edit their profile.</p>
          </div>
          <span class="candidate-open-hint">Select any row to open profile →</span>
        </div>
        <div class="table-actions candidate-controls">
          <button class="tool-btn ${view === "active" ? "primary" : ""}" type="button" data-action="candidates-view" data-view="active">
            Active (${activeCount})
          </button>
          <button class="tool-btn ${view === "deleted" ? "primary" : ""}" type="button" data-action="candidates-view" data-view="deleted">
            Deleted (${deletedCount})
          </button>
          <label class="dialog-field">
            <span>Sort By</span>
            <select data-action="candidates-sort-by">
              ${Object.entries(CANDIDATE_SORT_FIELDS)
                .map(([value, label]) => `<option value="${value}" ${sortBy === value ? "selected" : ""}>${escapeHtml(label)}</option>`)
                .join("")}
            </select>
          </label>
          <label class="dialog-field">
            <span>Direction</span>
            <select data-action="candidates-sort-dir">
              <option value="desc" ${sortDir === "desc" ? "selected" : ""}>Desc</option>
              <option value="asc" ${sortDir === "asc" ? "selected" : ""}>Asc</option>
            </select>
          </label>
          <label class="dialog-field">
            <span>Page Size</span>
            <select data-action="candidates-page-size">
              ${[10, 25, 50, 100].map((size) => `<option value="${size}" ${limit === size ? "selected" : ""}>${size}</option>`).join("")}
            </select>
          </label>
          <label class="dialog-field">
            <span>Daily Queue</span>
            <select data-action="candidates-work-queue">
              ${[["all", "All"], ["overdue", "Overdue"], ["today", "Due today"], ["upcoming", "Next 7 days"], ["unscheduled", "No follow-up"]].map(([value, label]) => `<option value="${value}" ${ui.candidates.workQueue === value ? "selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
          <label class="dialog-field">
            <span>Saved View</span>
            <select data-action="candidate-saved-view">
              <option value="">Select a view</option>
              ${ui.candidates.savedViews.map((savedView) => `<option value="${escapeHtml(savedView.id)}">${escapeHtml(savedView.name)}</option>`).join("")}
            </select>
          </label>
          <button class="tool-btn" type="button" data-action="save-candidate-view">Save view</button>
          <button class="tool-btn" type="button" data-action="share-candidate-view">Share view</button>
          <button class="tool-btn ${ui.candidates.inlineEdit ? "primary" : ""}" type="button" data-action="toggle-candidate-grid-edit">${ui.candidates.inlineEdit ? "Finish grid editing" : "Edit in grid"}</button>
          <button class="tool-btn" type="button" data-action="undo-candidate-grid-edit" ${(ui.candidates.undoStack || []).length ? "" : "disabled"}>Undo last edit</button>
        </div>
        <div class="candidate-quality-strip" aria-label="Data quality filters">
          <button class="quality-chip ${ui.candidates.qualityFilter === "all" ? "is-active" : ""}" type="button" data-action="candidate-quality-filter" data-filter="all">All records</button>
          ${["missing-contact", "missing-recruiter", "missing-job", "missing-role", "missing-follow-up", "stale"].map((key) => `<button class="quality-chip ${ui.candidates.qualityFilter === key ? "is-active" : ""}" type="button" data-action="candidate-quality-filter" data-filter="${key}">${candidateQualityLabel(key)} <strong>${Number(qualityCounts[key] || 0)}</strong></button>`).join("")}
        </div>
        ${selectedIds.size ? renderCandidateBulkToolbar(selectedIds.size) : ""}
        <div class="table-actions candidate-results-bar" aria-live="polite">
          <span class="panel-subtitle">${
            ui.candidates.isLoading
              ? "Loading candidates..."
              : total
                ? `Showing ${pageStart}-${pageEnd} of ${total}`
                : "No candidates found for current filters."
          }</span>
        </div>
        <div class="table-wrap candidate-table-wrap">
          <table class="candidate-table">
            <thead>
              <tr>
                <th><input type="checkbox" data-action="candidate-select-page" aria-label="Select this page" ${allPageSelected ? "checked" : ""} /></th>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Current Role</th>
                <th>Total Exp</th>
                <th>Closure</th>
                <th>Tracking</th>
                <th>Rating</th>
                <th>Location</th>
                <th>Skills</th>
                <th>Stage</th>
                <th>Source</th>
                <th>Recruiter</th>
                <th>Follow-up</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                hasRows
                  ? rows.map((candidate) => renderCandidateRow(candidate, candidate.id === ui.candidates.selectedId)).join("")
                  : `<tr><td colspan="16" class="empty">${
                      ui.candidates.isLoading
                        ? "Loading candidates..."
                        : view === "deleted"
                          ? "No deleted candidates found."
                          : "No candidates match current filters."
                    }</td></tr>`
              }
            </tbody>
          </table>
        </div>
        <div class="table-actions candidate-pagination">
          <button
            class="tool-btn"
            type="button"
            data-action="candidates-page-prev"
            ${currentPage <= 1 || ui.candidates.isLoading ? "disabled" : ""}
          >
            Prev
          </button>
          <span class="panel-subtitle">Page ${currentPage} of ${totalPages}</span>
          <button
            class="tool-btn"
            type="button"
            data-action="candidates-page-next"
            ${currentPage >= totalPages || ui.candidates.isLoading ? "disabled" : ""}
          >
            Next
          </button>
        </div>
      </article>

      ${hasSelectedCandidate ? renderCandidateSidePanel() : ""}
    </section>
  `;
}

function renderCandidatePoolSection() {
  const allCandidates = filteredCandidates({ ignoreSearch: true });
  const visibleCandidates = filterCandidatePoolCandidates(allCandidates);
  const sourceStats = aggregateBySource(visibleCandidates, { ignoreGlobalSearch: true });
  const skillCounts = aggregateSkills(visibleCandidates);
  const withSkills = visibleCandidates.filter((item) => Array.isArray(item.skills) && item.skills.length > 0).length;
  const withExperience = visibleCandidates.filter((item) => item.experienceYears != null).length;

  const skillOptions = aggregateSkills(allCandidates).map((item) => item.skill).slice(0, 200);
  const roleOptions = uniqueStringsLocal(
    allCandidates.map((item) => getCandidateCurrentRole(item)).filter((item) => String(item || "").trim().length > 0)
  ).sort((a, b) => a.localeCompare(b));
  const sourceOptions = uniqueStringsLocal(
    allCandidates.map((item) => String(item.source || "").trim()).filter((item) => item.length > 0)
  ).sort((a, b) => a.localeCompare(b));
  const locationOptions = uniqueStringsLocal(
    allCandidates.map((item) => String(item.location || "").trim()).filter((item) => item.length > 0)
  ).sort((a, b) => a.localeCompare(b));

  return `
    <section class="panel">
      <h2 class="panel-title">Candidate Pool</h2>
      <p class="panel-subtitle">All uploaded candidates auto-listed. Filter by skills, experience, role, source, and location.</p>
      <div class="metrics-grid">
        ${metricCard("Visible Candidates", visibleCandidates.length)}
        ${metricCard("With Skills", withSkills)}
        ${metricCard("With Experience", withExperience)}
        ${metricCard("Total in Period", allCandidates.length)}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Pool Filters</h2>
      <div class="job-form-grid">
        <label class="dialog-field">
          <span>Skill</span>
          <select data-action="candidate-pool-skill">
            <option value="all" ${ui.candidatePool.skill === "all" ? "selected" : ""}>All skills</option>
            ${skillOptions.map((skill) => `<option value="${escapeHtml(skill)}" ${ui.candidatePool.skill === skill ? "selected" : ""}>${escapeHtml(skill)}</option>`).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Current Role</span>
          <select data-action="candidate-pool-role">
            <option value="all" ${ui.candidatePool.role === "all" ? "selected" : ""}>All roles</option>
            ${roleOptions.map((role) => `<option value="${escapeHtml(role)}" ${ui.candidatePool.role === role ? "selected" : ""}>${escapeHtml(role)}</option>`).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Source</span>
          <select data-action="candidate-pool-source">
            <option value="all" ${ui.candidatePool.source === "all" ? "selected" : ""}>All sources</option>
            ${sourceOptions.map((source) => `<option value="${escapeHtml(source)}" ${ui.candidatePool.source === source ? "selected" : ""}>${escapeHtml(source)}</option>`).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Location</span>
          <select data-action="candidate-pool-location">
            <option value="all" ${ui.candidatePool.location === "all" ? "selected" : ""}>All locations</option>
            ${locationOptions.map((location) => `<option value="${escapeHtml(location)}" ${ui.candidatePool.location === location ? "selected" : ""}>${escapeHtml(location)}</option>`).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Min Experience (Years)</span>
          <input
            data-action="candidate-pool-exp-min"
            type="number"
            min="0"
            step="0.1"
            placeholder="e.g. 3"
            value="${escapeHtml(String(ui.candidatePool.expMin || ""))}"
          />
        </label>

        <label class="dialog-field">
          <span>Max Experience (Years)</span>
          <input
            data-action="candidate-pool-exp-max"
            type="number"
            min="0"
            step="0.1"
            placeholder="e.g. 10"
            value="${escapeHtml(String(ui.candidatePool.expMax || ""))}"
          />
        </label>
      </div>
      <div class="table-actions">
        <button class="tool-btn" type="button" data-action="reset-candidate-pool-filters">Clear Filters</button>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Distribution</h2>
      <div class="metrics-grid">
        ${sourceStats.slice(0, 5).map((item) => metricCard(item.source, item.count)).join("")}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Top Skills</h2>
      <div class="skill-cloud">
        ${skillCounts.length
          ? skillCounts
              .slice(0, 24)
              .map((item) => `<span class="skill-pill">${escapeHtml(item.skill)} (${item.count})</span>`)
              .join("")
          : `<p class="empty">No skills available.</p>`}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Candidate List</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Current Role</th>
              <th>Experience</th>
              <th>Skills</th>
              <th>Current Company</th>
              <th>Location</th>
              <th>Source</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              visibleCandidates.length
                ? visibleCandidates
                    .map((candidate) => {
                      const skillsText = candidate.skills.length ? candidate.skills.join(", ") : "-";
                      const experienceText = candidate.experienceYears == null ? "-" : `${candidate.experienceYears} yrs`;
                      return `
                        <tr>
                          <td>${escapeHtml(candidate.name)}</td>
                          <td>${escapeHtml(getCandidateCurrentRole(candidate) || "-")}</td>
                          <td>${escapeHtml(experienceText)}</td>
                          <td>${escapeHtml(skillsText)}</td>
                          <td>${escapeHtml(candidate.currentCompany || "-")}</td>
                          <td>${escapeHtml(candidate.location || "-")}</td>
                          <td>${escapeHtml(candidate.source || "-")}</td>
                          <td>
                            <button class="tool-btn" type="button" data-action="open-candidate-from-pool" data-candidate-id="${escapeHtml(
                              candidate.id
                            )}">
                              Open Profile
                            </button>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
                : `<tr><td colspan="8" class="empty">No candidates matched current pool filters.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderClientsSection() {
  const clients = filteredClients();

  return `
    <section class="panel">
      <h2 class="panel-title">Clients</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Industry</th>
              <th>Owner</th>
              <th>Open Jobs</th>
            </tr>
          </thead>
          <tbody>
            ${clients.length
              ? clients
                  .map((client) => {
                    const openJobs = state.jobs.filter((job) => job.clientId === client.id && isJobStatusActive(job.status)).length;
                    return `<tr><td>${escapeHtml(client.name)}</td><td>${escapeHtml(client.industry)}</td><td>${escapeHtml(client.owner)}</td><td>${openJobs}</td></tr>`;
                  })
                  .join("")
              : `<tr><td colspan="4" class="empty">No clients match current filters.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function isSharedRequirement(job) {
  return job?.visibilityScope === "RECRUITMENT_TEAM";
}

function canManageRequirements() {
  return ["CEO", "Managing Director", "TA Manager"].includes(normalizeUserRole(getCurrentUser()?.role));
}

function canRecordRequirementSubmission() {
  return ["TA Manager", "Recruiter"].includes(normalizeUserRole(getCurrentUser()?.role));
}

function isSharedRequirementOpen(job) {
  return isSharedRequirement(job) && Boolean(job.approvedAt) && normalizeJobStatus(job.status) === "ACTIVE";
}

function requirementReviewState() {
  if (!ui.sheetIntakeEnabled || !canManageRequirements()) return null;
  const view = ui.jobs.sheetReview ||= { expanded: false, loading: false, checked: 0, data: null, error: "", selected: "", notice: null };
  if (!view.loading && Date.now() - view.checked > 60000) {
    queueMicrotask(() => {
      if (view === ui.jobs.sheetReview && !view.loading && Date.now() - view.checked > 60000) void refreshRequirementSheet();
    });
  }
  return view;
}

function sheetNeedsSync(view) {
  const last = view?.data?.summary;
  const age = Date.now() - Date.parse(last?.checkedAt || "");
  return last?.failed !== false || !Number.isFinite(age) || age >= 600000;
}

function sheetApprovalBlock(item, view) {
  if (!item) return "";
  if (sheetNeedsSync(view)) return "Sync Google Sheets before approval";
  if (!item.row) return "Source row missing in Google Sheets";
  if (item.issue && !item.changes.length) return item.issue;
  if (!["open", "active"].includes(String(item.status).trim().toLowerCase())) return "Google Sheets status is " + (item.status || "blank");
  if (item.changes.length) return item.changes.length === 1 && item.changes[0].field === "JD / notes"
    ? "JD changed in Google Sheets" : "Review changes in Google Sheets";
  return item.issue || "";
}

function sheetDifferences(item, disabled) {
  if (!item.changes.length) return "";
  const jdOnly = item.changes.length === 1 && item.changes[0].field === "JD / notes";
  const canApply = jdOnly && item.canApplyJd;
  const buttons = `data-req-id="${escapeHtml(item.id)}" data-revision="${escapeHtml(item.revision)}" data-job-revision="${escapeHtml(item.jobRevision)}" ${disabled ? "disabled" : ""}`;
  return `<div class="sheet-compare">
    ${item.changes.map(change => {
      const jd = change.field === "JD / notes" && typeof item.atsJd === "string";
      return `<div class="sheet-values">
        <div><b>${jd ? "Current ATS JD" : "Previous sheet · " + escapeHtml(change.field)}</b><p data-scroll-preserve>${escapeHtml((jd ? item.atsJd : change.before) || "Blank")}</p></div>
        <div><b>${jd ? "Latest sheet JD / notes" : "Latest sheet · " + escapeHtml(change.field)}</b><p data-scroll-preserve>${escapeHtml(change.after || "Blank")}</p></div>
      </div>`;
    }).join("")}
    <p class="panel-subtitle">${canApply ? "Check for internal notes before copying the JD. Approval is a separate step." : "Edit the ATS job separately if needed. Marking it reviewed keeps all current ATS values."}</p>
    <div class="table-actions">
      ${canApply ? `<button class="tool-btn primary" type="button" data-action="sheet-apply-jd" ${buttons}>Use sheet JD</button>` : ""}
      <button class="tool-btn" type="button" data-action="sheet-review" ${buttons}>${canApply ? "Keep ATS draft" : "Mark reviewed"}</button>
    </div>
  </div>`;
}

function canApproveDraft(job) {
  return Boolean(job?.id && isSharedRequirement(job) && normalizeJobStatus(job.status) === "DRAFT" &&
    !job.approvedAt && canManageRequirements());
}

function approvalButton(job, label, choice = "", item = null, disabled = false) {
  const busy = ui.jobs.pendingJob === job.id;
  return `<button type="button" class="tool-btn ${choice === "apply-jd" ? "" : "primary"}" data-action="approve-requirement"
    data-job-id="${escapeHtml(job.id)}" data-job-revision="${escapeHtml(job.updatedAt)}"
    ${choice ? `data-choice="${choice}" data-revision="${escapeHtml(item.revision)}"` : ""}
    ${disabled || busy ? "disabled" : ""}>${busy ? "Working…" : label}</button>`;
}

function canChooseJd(item, view) {
  return item?.canApplyJd && !sheetNeedsSync(view);
}

function jdApprovalOptions(job, item, disabled = false) {
  const sheetText = item.changes[0].after;
  const copy = (label, value, action) => `<div><b>${label}</b><p data-scroll-preserve>${escapeHtml(value || "No JD supplied")}</p>${action}</div>`;
  return `<div class="jd-approval">
    <p class="panel-subtitle">Choose which JD to share with all active recruiters. Check the sheet for internal notes.</p>
    <div class="sheet-values">
      ${copy("ATS draft", job.jdText, approvalButton(job, "Approve with ATS JD", "keep", item, disabled))}
      ${copy("Google Sheets · JD / notes", sheetText, approvalButton(job, "Approve with sheet JD", "apply-jd", item, disabled))}
    </div>
  </div>`;
}

function requirementApprovalButton(job, view, item) {
  const block = sheetApprovalBlock(item, view);
  if (view && !view.data && !view.error) return '<button class="tool-btn" disabled>Checking…</button>';
  const inspect = block && item.changes.length && !sheetNeedsSync(view);
  if (!block) {
    if (!getJobPublishReadiness(job).ready) return "";
    return approvalButton(job, "Approve and activate", "", null, item && view.loading);
  }
  const label = inspect ? (view.selected === job.id ? "Hide changes" : "Review changes") : "Sync now";
  return `<button type="button" class="tool-btn" data-action="${inspect ? "inspect-sheet-change" : "sheet-sync"}" data-job-id="${escapeHtml(job.id)}"
    ${inspect ? 'aria-expanded="' + (view.selected === job.id) + '"' : ""} ${view.loading ? "disabled" : ""}>${label}</button>`;
}

function approvalSummary(job) {
  const details = [job.jobType, job.workMode, (job.requiredSkills || []).join(", "), formatJobCommercials(job)].filter(Boolean);
  return `<p class="panel-subtitle">${escapeHtml(details.join(" · "))}</p>
    ${job.jdText ? `<details class="approval-preview"><summary>View JD</summary><p data-scroll-preserve>${escapeHtml(job.jdText)}</p></details>` : ""}`;
}

function renderApprovalReview(draft, readiness) {
  const view = requirementReviewState();
  const item = view?.data?.items.find(row => row.jobId === draft.id);
  const block = sheetApprovalBlock(item, view);
  const choosing = canChooseJd(item, view);
  const checking = view && !view.data && !view.error;
  const ready = readiness.ready && !checking && (!block || choosing);
  const heading = checking ? "Checking requirement…" : !readiness.ready ? "Complete these essentials before publishing"
    : choosing ? "Choose the JD to approve" : block || "Ready for approval";
  return `<section class="panel job-publish-readiness job-approval-editor ${ready ? "is-ready" : "has-gaps"}">
    <h3 class="jobs-block-title">${draft.conflict ? "Resolve conflicting edits" : escapeHtml(heading)}</h3>
    ${readiness.missing.length ? `<p class="panel-subtitle">Missing · ${escapeHtml(readiness.missing.join(", "))}</p>` : ""}
    ${draft.conflict ? renderDraftConflict(draft) : ""}
    ${draft.conflict ? "" : choosing ? jdApprovalOptions(draft, item, !ready || view.loading)
      : `${approvalSummary(draft)}
        ${ready && !draft.conflict ? approvalButton(draft, "Save and approve", "", null, item && view.loading) : ""}`}
    ${block && !choosing ? (sheetNeedsSync(view)
      ? '<button class="tool-btn" data-action="sheet-sync" type="button">Sync now</button>'
      : '<p class="panel-subtitle">Save your draft and check the flagged row in Jobs → Requirements intake before approval.</p>') : ""}
  </section>`;
}

function showSheetReview(jobId) {
  const view = ui.jobs.sheetReview;
  if (!view || !canManageRequirements()) return;
  if (canChooseJd(view.data?.items.find(row => row.jobId === jobId), view)) {
    document.querySelector(".shared-requirements [data-choice][data-job-id=" + CSS.escape(jobId) + "]")?.closest("li")?.scrollIntoView({ block: "center" });
    return;
  }
  view.selected = view.selected === jobId ? "" : jobId;
  renderSection();
  if (!view.selected) return;
  const panel = document.getElementById("activeSheetReview");
  panel?.focus({ preventScroll: true });
  panel?.scrollIntoView({ block: "nearest" });
}

function renderRequirementSheet() {
  const view = requirementReviewState();
  if (!view) return "";
  const { summary, items = [], url } = view.data || {};
  const time = summary?.checkedAt && new Date(summary.checkedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  const stale = time && sheetNeedsSync(view);
  const attention = item => Boolean(item.issue && item.issue !== "Inactive in sheet");
  const rows = [...items].sort((a,b) => Number(attention(b)) - Number(attention(a)) || Number(!!b.jobId) - Number(!!a.jobId));
  const warning = view.error || (summary?.failed || stale ? "Sync needs attention. Check Google access and the Requirements headers, then sync again before approving drafts." : "");
  return `<section class="panel requirement-sheet" aria-label="Requirements from Google Sheets">
    <div class="sheet-bar">
      <div>
        <p class="workspace-kicker">Google Sheets · Read only</p>
        <h2 class="panel-title">Requirements intake</h2>
        <p class="panel-subtitle" aria-live="polite">${time ? `${summary.open} open · ${summary.inactive} other · ${summary.linked} linked · ${summary.review} flagged` : "Waiting for the first sync"}</p>
        <p class="panel-subtitle">${time ? "Last successful sync " + escapeHtml(time) + " · " : ""}Every 5 minutes</p>
      </div>
      <div class="table-actions">
        ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open sheet ↗</a>` : ""}
        <button class="tool-btn" type="button" data-action="sheet-sync" ${view.loading ? "disabled" : ""}>${view.loading ? "Checking…" : "Sync now"}</button>
        <button class="tool-btn primary" type="button" data-action="sheet-toggle" aria-expanded="${view.expanded}" aria-controls="sheetRecords">${view.expanded ? "Hide rows" : "Review rows"}</button>
      </div>
    </div>
    ${warning ? `<p role="alert">${escapeHtml(warning)}</p>` : ""}
    ${view.notice ? `<p role="status" class="sheet-feedback">${escapeHtml(view.notice.id + " · " + view.notice.message)}</p>` : ""}
    <div id="sheetRecords" data-scroll-preserve ${view.expanded ? "" : "hidden"}>
      <p class="panel-subtitle">Only open rows create drafts. Review the job description and client before approval. Later changes in Sheets need a management decision in ATS.</p>
      ${summary?.invalid?.length ? `<p role="alert">Check the Req ID in rows ${escapeHtml(summary.invalid.join(", "))}.</p>` : ""}
      ${rows.map(item => {
        const alerts = [attention(item) ? item.issue : "", item.needsClient ? "Select an ATS client" : "", item.jobStatus === "DRAFT" && !item.hasNotes ? "JD / notes empty in sheet" : ""].filter(Boolean);
        const job = item.jobId && findById(state.jobs, item.jobId);
        const clientLabel = item.atsClient && item.atsClient !== item.client
          ? (item.client || "No sheet client") + " → " + item.atsClient
          : item.client || "No client";
        const link = item.row ? url + "&range=B" + item.row + ":R" + item.row : url;
        return `<article class="sheet-row">
          <div>
            <a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.id)} ↗</a>
            <strong>${escapeHtml(item.title || "Untitled role")}</strong>
            <p class="panel-subtitle">${escapeHtml(clientLabel)} · Sheet ${escapeHtml(item.row ? item.status || "unknown" : "row missing")} · ATS ${escapeHtml(item.jobStatus ? displayJobStatus(item.jobStatus) : "unlinked")}</p>
            ${alerts.length ? `<p class="sheet-alert">${escapeHtml(alerts.join(" · "))}</p>` : ""}
          </div>
          <div class="table-actions">
            ${job ? `<button class="tool-btn" type="button" data-action="edit-job" data-job-id="${escapeHtml(item.jobId)}">${item.jobStatus === "DRAFT" ? "Review draft" : "Edit job"}</button>` : ""}
          </div>
          ${sheetDifferences(item, view.loading || stale || summary?.failed)}
        </article>`;
      }).join("") || '<p class="empty">No source rows to show.</p>'}
    </div>
  </section>`;
}

async function refreshRequirementSheet(body) {
  const view = ui.jobs.sheetReview;
  if (!ui.sheetIntakeEnabled || !canManageRequirements() || !view || view.loading) return;
  const token = auth.token;
  const current = () => token === auth.token && view === ui.jobs.sheetReview && canManageRequirements();
  view.loading = true;
  view.error = "";
  if (body) {
    view.notice = null;
    render({ preserveScroll: true });
  }
  try {
    const data = await jobsApiRequest("/api/jobs/sheet-intake", body ? { method: "POST", body } : {});
    if (!current()) return;
    view.data = data;
    if (body?.id) {
      view.selected = "";
      const item = data.items.find(row => row.id === body.id);
      const result = body.action === "apply-jd" ? "Sheet JD saved to draft." : "Review saved. ATS values kept.";
      view.notice = { id: body.id, message: result + (item?.jobStatus === "DRAFT" ? " Approval is still required." : "") };
    }
    if (body?.action === "sync" || body?.action === "apply-jd") await hydrateStateFromBackend({ background: true });
  } catch (error) {
    if (!current()) return;
    view.error = error instanceof Error ? error.message : "Requirements unavailable. Retry sync.";
    view.data = null;
    if (body?.id && error.status === 409) {
      try {
        const latest = await jobsApiRequest("/api/jobs/sheet-intake");
        if (current()) view.data = latest;
      } catch { /* Keep the failed review visible until a manager retries. */ }
    }
  } finally {
    view.checked = Date.now();
    view.loading = false;
    if (current() && (ui.activeSection === "dashboard" || (ui.activeSection === "jobs" &&
        (ui.jobs.mode === "list" || ui.jobs.createStep === 3)))) {
      render({ preserveScroll: true });
    }
  }
}

function renderSharedRequirements() {
  const user = getCurrentUser();
  if (!["CEO", "Managing Director", "TA Manager", "Recruiter"].includes(normalizeUserRole(user?.role))) return "";
  const liveJobs = state.jobs.filter(job => isSharedRequirement(job) && job.approvedAt &&
    ["ACTIVE", "PAUSED", "ON_HOLD"].includes(normalizeJobStatus(job.status)));
  const drafts = canManageRequirements()
    ? state.jobs.filter(job => isSharedRequirement(job) && normalizeJobStatus(job.status) === "DRAFT") : [];
  const jobs = [...drafts, ...liveJobs];
  const view = drafts.length ? requirementReviewState() : null;
  const sources = new Map((view?.data?.items || []).filter(item => item.jobId).map(item => [item.jobId, item]));
  return `<section class="panel shared-requirements">
    <h2 class="panel-title">Shared requirements</h2>
    ${ui.jobs.approvalNotice ? `<p class="sheet-feedback" role="${ui.jobs.approvalNotice.error ? "alert" : "status"}">${escapeHtml(ui.jobs.approvalNotice.text)}</p>` : ""}
    ${view?.error ? `<p role="alert">${escapeHtml(view.error)} <button type="button" class="tool-btn" data-action="sheet-retry">Refresh review</button></p>` : ""}
    ${ui.activeSection === "jobs" && canManageRequirements() && ui.titanIntakeEnabled ? '<button class="tool-btn" type="button" data-action="open-titan-intake-review">Review Titan intake</button>' : ""}
    <p class="panel-subtitle">${liveJobs.length} open · ${drafts.length ? drafts.length + " awaiting approval · " : ""}${ui.requirementsLiveStatus}</p>
    ${jobs.length ? `<ul>${jobs.map(job => {
      const submissions = (state.requirementSubmissions || []).filter(row => row.jobId === job.id);
      const submitted = canManageRequirements() ? submissions.length : submissions.filter(row => row.submittedByUserId === user?.id).length;
      const submissionLabel = canManageRequirements() ? "Submissions in your scope" : "Your submissions";
      const draft = normalizeJobStatus(job.status) === "DRAFT";
      const item = draft && sources.get(job.id);
      const block = sheetApprovalBlock(item, view);
      const choosing = draft && canChooseJd(item, view);
      const inspecting = !choosing && block && item.changes.length && !sheetNeedsSync(view) && view.selected === job.id;
      const missing = draft ? getJobPublishReadiness(job).missing : [];
      const saved = item && !block && view.notice?.id === item.id;
      return `<li><div><strong>${escapeHtml(job.title)}</strong>
        <div class="panel-subtitle">${item ? escapeHtml(item.id) + " · " : ""}${escapeHtml(findById(state.clients, job.clientId)?.name || "No client")} · ${escapeHtml(displayJobStatus(job.status))}${submitted ? " · " + submissionLabel + " " + submitted : ""}</div>
        ${block ? `<p class="review-block">${escapeHtml(block)}${!item.changes.length && item.row ? ` · <a target="_blank" rel="noopener noreferrer" href="${escapeHtml(view.data.url + "&range=B" + item.row + ":R" + item.row)}">Open row ↗</a>` : ""}</p>` : ""}
        ${draft && !choosing ? approvalSummary(job) : ""}
        ${missing.length ? `<p class="review-block">Missing · ${escapeHtml(missing.join(", "))}</p>` : ""}
        ${saved ? `<p role="status" class="sheet-feedback">${escapeHtml(view.notice.message)}</p>` : ""}
        </div>
        <div class="table-actions">
          ${draft ? `<button class="tool-btn" type="button" data-action="edit-job" data-job-id="${escapeHtml(job.id)}">Review draft</button>${choosing ? "" : requirementApprovalButton(job, view, item)}` : ""}
          ${canRecordRequirementSubmission() && isSharedRequirementOpen(job) ? `<button class="tool-btn" data-action="open-requirement-submit" data-job-id="${escapeHtml(job.id)}">Record submission</button>` : ""}
        </div>
        ${choosing ? jdApprovalOptions(job, item, view.loading || missing.length > 0) : ""}
        ${inspecting ? `<div class="sheet-inline-review" id="activeSheetReview" role="region" aria-label="Review changes for ${escapeHtml(item.id)}" tabindex="-1">
          <a target="_blank" rel="noopener noreferrer" href="${escapeHtml(view.data.url + "&range=B" + item.row + ":R" + item.row)}">Open ${escapeHtml(item.id)} in Sheets ↗</a>
          ${sheetDifferences(item, view.loading)}
        </div>` : ""}
      </li>`;
    }).join("")}</ul>` : '<p class="empty">No shared requirements are open.</p>'}
  </section>`;
}

function openRequirementSubmission(jobId, selectedCandidateId = "") {
  const job = findById(state.jobs, jobId);
  if (!canRecordRequirementSubmission() || !isSharedRequirementOpen(job)) return;
  const candidates = state.candidates.filter(candidate => normalizeCandidateStatus(candidate.status) === "ACTIVE" &&
    canCurrentUserAccessCandidate(candidate));
  ensureRecordDialogMounted();
  el.recordDialog.dataset.entity = "requirement-submission";
  el.recordDialog.dataset.jobId = jobId;
  el.recordDialogTitle.textContent = "Record submission · " + job.title;
  el.recordFields.innerHTML = `<p class="panel-subtitle">Records the submission in ATS. This action sends no email.</p>
    <label class="dialog-field"><span>Candidate</span><select name="candidateId" required>
      <option value="">Choose a candidate</option>
      ${candidates.sort((a,b) => a.name.localeCompare(b.name)).map(candidate => `<option value="${escapeHtml(candidate.id)}" ${selectedCandidateId === candidate.id ? "selected" : ""}>${escapeHtml([candidate.name, candidate.currentRole].filter(Boolean).join(" · "))}</option>`).join("")}
    </select></label><p data-requirement-submit-error role="alert"></p>`;
  el.recordDialog.showModal();
}

async function postRequirementSubmission(jobId, candidateId) {
  const payload = await jobsApiRequest(`/api/jobs/${encodeURIComponent(jobId)}/submissions`, {
    method: "POST", body: { candidateId }
  });
  if (!payload.submission) throw new Error("ATS did not return the saved submission.");
}

async function submitRequirementDialog(data) {
  const jobId = el.recordDialog.dataset.jobId;
  const errorNode = el.recordFields.querySelector("[data-requirement-submit-error]");
  if (ui.requirementSubmitting || !jobId || !data.candidateId) return;
  ui.requirementSubmitting = true;
  const submit = el.recordForm.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    await postRequirementSubmission(jobId, String(data.candidateId));
    closeRecordDialog();
    await hydrateStateFromBackend({ background: true });
  } catch (error) {
    if (errorNode) errorNode.textContent = error.message;
  } finally {
    ui.requirementSubmitting = false;
    if (submit) submit.disabled = false;
  }
}

let requirementStreamSession = "";
let requirementStreamAbort = null;
let requirementRevision = "";
let requirementSnapshotVersion = 0;

function startRequirementStream() {
  const token = auth.token;
  if (!token || requirementStreamSession === token || !canReadSharedRequirements()) return;
  requirementStreamAbort?.abort();
  const abort = new AbortController();
  requirementStreamAbort = abort;
  requirementStreamSession = token;
  requirementRevision = "";
  void readRequirementStream(token, abort.signal);
}

function clearRequirementHistory() {
  ui.jobs.mode = "list";
  ui.jobs.createStep = 1;
  ui.jobs.draft = createJobDraft();
  ui.jobs.sheetReview = null;
  ui.jobs.approvalNotice = null;
  ui.jobs.pendingJob = "";
  ui.jobs.auditJobId = "";
  ui.jobs.auditEntries = [];
  ui.jobs.auditSources = [];
  ui.jobs.auditSourceError = "";
  ui.jobs.titanReview = null;
}

function canReadSharedRequirements() {
  return canManageRequirements() || normalizeUserRole(getCurrentUser()?.role) === "Recruiter";
}

async function readRequirementStream(token, signal) {
  while (!signal.aborted && token === auth.token) {
    try {
      const response = await fetch(buildApiUrl("/api/jobs/live"), {
        headers: { Authorization: "Bearer " + token, Accept: "text/event-stream" },
        cache: "no-store", signal
      });
      if (response.status === 401 || response.status === 403) {
        state.jobs = state.jobs.filter(job => !isSharedRequirement(job));
        state.requirementSubmissions = [];
        clearRequirementHistory();
        ui.requirementsLiveStatus = "Access unavailable";
        renderSection();
        return;
      }
      if (!response.ok || !response.body) throw new Error("Live connection unavailable");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let initialSnapshot = true;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done || signal.aborted || token !== auth.token) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary;
          while ((boundary = buffer.indexOf("\n\n")) !== -1) {
            const event = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            if (event.startsWith("event: access")) {
              state.jobs = state.jobs.filter(job => !isSharedRequirement(job));
              state.requirementSubmissions = [];
              clearRequirementHistory();
              ui.requirementsLiveStatus = "Access unavailable";
              renderSection();
              return;
            }
            const match = event.match(/^event: requirements\ndata: ([a-f0-9]{64})$/);
            if (!match || (!initialSnapshot && match[1] === requirementRevision)) continue;
            const [snapshot, ledger] = await Promise.all([
              jobsApiRequest("/api/jobs", { signal }),
              jobsApiRequest("/api/jobs/submissions", { signal })
            ]);
            if (signal.aborted || token !== auth.token) return;
            requirementRevision = match[1];
            initialSnapshot = false;
            if (Array.isArray(snapshot.data?.jobs)) {
              state.jobs = normalizeJobs(snapshot.data.jobs);
              if (Array.isArray(snapshot.data.clients)) state.clients = normalizeClients(snapshot.data.clients);
              if (Array.isArray(ledger.submissions)) state.requirementSubmissions = ledger.submissions;
              ui.requirementsLiveStatus = "Live";
              requirementSnapshotVersion++;
              if (ui.jobs.mode !== "create" && !ui.jobs.isSaving &&
                  ["dashboard", "jobs", "team-dashboard", "recruiter-performance", "leaderboard"].includes(ui.activeSection)) {
                render({ preserveScroll: true });
              }
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
    } catch {
      if (!signal.aborted && token === auth.token && ui.requirementsLiveStatus !== "Reconnecting") {
        ui.requirementsLiveStatus = "Reconnecting";
        if (ui.jobs.mode !== "create" && ["dashboard", "jobs"].includes(ui.activeSection)) renderSection();
      }
    }
    if (!signal.aborted && token === auth.token) await new Promise(resolve => setTimeout(resolve, 2500));
  }
}

function renderJobsSection() {
  if (ui.jobs.mode === "create") {
    return renderCreateJobSection();
  }

  return renderJobsListSection();
}

function renderJobsListSection() {
  const jobs = filteredJobs({ includeJobsFilters: true });
  const jobsBeforeListFilters = filteredJobs();
  const activeJobs = jobsBeforeListFilters.filter((job) => normalizeJobStatus(job.status) === "ACTIVE").length;
  const openOpenings = jobsBeforeListFilters.reduce((total, job) => total + (normalizeJobStatus(job.status) === "ACTIVE" ? Number(job.openings || 0) : 0), 0);
  const sharedJobs = jobsBeforeListFilters.filter(isSharedRequirement).length;
  const hasSearchOrClient = Boolean(String(ui.jobs.search || "").trim() || String(ui.search || "").trim() ||
    ui.jobs.clientFilter !== DEFAULT_JOB_FILTERS.clientFilter);
  const hasJobListFilters = hasSearchOrClient || ui.jobs.statusFilter !== "all";
  const defaultView = !hasSearchOrClient && ui.jobs.statusFilter === DEFAULT_JOB_FILTERS.statusFilter;
  const noJobsYet = !jobsBeforeListFilters.length && !hasSearchOrClient && ui.period === "all";
  const jobCountLabel = `${jobs.length} of ${jobsBeforeListFilters.length} job${jobsBeforeListFilters.length === 1 ? "" : "s"}`;
  const canChangeStatus = canManageRequirements();
  const canDeletePermanently = canCurrentUserAccessFounderWorkspace();
  if (!ui.jobs.insightsLoading && !Array.isArray(ui.jobs.insights) && !ui.jobs.insightsError) {
    queueMicrotask(() => void loadJobInsights());
  }

  return `
    ${ui.sheetIntakeEnabled ? renderRequirementSheet() : ""}
    ${renderSharedRequirements()}
    ${renderJdCandidateMatchWorkspace()}
    ${renderHiringDemandInsights()}

    <section class="panel jobs-workspace-panel">
      <div class="jobs-header">
        <div>
          <p class="workspace-kicker">Hiring workspace</p>
          <h2 class="panel-title">Jobs</h2>
          <p class="panel-subtitle">Showing ${jobCountLabel}${defaultView ? " · Active across all clients" : hasJobListFilters ? " after filters" : ""}.</p>
        </div>
        <div class="table-actions">
          ${defaultView
            ? '<button class="tool-btn" type="button" data-action="show-all-jobs">Show all jobs</button>'
            : '<button class="tool-btn" type="button" data-action="clear-job-filters">Reset filters</button>'}
          <button class="tool-btn jobs-create-btn" type="button" data-action="create-job">+ Create Job</button>
        </div>
      </div>

      <div class="jobs-summary-strip" aria-label="Job summary">
        <span><strong>${activeJobs}</strong> active roles</span>
        <span><strong>${openOpenings}</strong> open positions</span>
        <span><strong>${sharedJobs}</strong> shared requirements</span>
      </div>

      <div class="jobs-filters">
        <input
          data-action="jobs-search"
          type="search"
          value="${escapeHtml(ui.jobs.search)}"
          placeholder="Search jobs..."
        />
        <select data-action="jobs-status-filter" aria-label="Job status">
          ${["all", "active", "draft", "paused", "on_hold", "filled", "closed", "cancelled", "archived"]
            .map(
              (value) =>
                `<option value="${value}" ${ui.jobs.statusFilter === value ? "selected" : ""}>${
                  value === "all" ? "All statuses" : displayJobStatus(value)
                }</option>`
            )
            .join("")}
        </select>
        <select data-action="jobs-client-filter" aria-label="Client">
          <option value="all" ${ui.jobs.clientFilter === "all" ? "selected" : ""}>All clients</option>
          ${state.clients
            .map(
              (client) =>
                `<option value="${escapeHtml(client.id)}" ${ui.jobs.clientFilter === client.id ? "selected" : ""}>${escapeHtml(client.name)}</option>`
            )
            .join("")}
        </select>
      </div>
    </section>

    <section class="panel jobs-list-panel">
      ${
        jobs.length
          ? `
        <div class="table-wrap">
          <table class="jobs-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Client</th>
                <th>Arrangement</th>
                <th>Status</th>
                <th>Openings</th>
                <th>Role Type</th>
                <th>Commercials</th>
                <th>Required Skills</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${jobs
                .map((job) => {
                  const client = findById(state.clients, job.clientId);
                  const owner = findById(state.users, job.assignedRecruiterId);
                  const awaitingApproval = isSharedRequirement(job) && normalizeJobStatus(job.status) === "DRAFT";
                  const sheetItem = canChangeStatus && ui.jobs.sheetReview?.data?.items.find(row => row.jobId === job.id);
                  return `
                    <tr class="jobs-table-row">
                      <td><div class="jobs-role-cell"><strong>${escapeHtml(job.title)}</strong><span>${escapeHtml(job.priority ? `${toTitleCase(String(job.priority).toLowerCase())} priority` : "Standard priority")}</span></div></td>
                      <td><div class="jobs-client-cell"><strong>${escapeHtml(client?.name || "Unassigned")}</strong><span>${escapeHtml(isSharedRequirement(job) ? "Recruitment team" : owner?.name || "Owner not assigned")}</span></div></td>
                      <td>
                        <strong>${escapeHtml(normalizeWorkModeLabel(job.workMode))}</strong>
                        <span class="jobs-cell-note">${escapeHtml(job.location || job.remoteScope || "-")}</span>
                        <span class="jobs-cell-note">${escapeHtml(job.primaryTimeZone || "No time zone")}</span>
                      </td>
                      <td>
                        ${!canChangeStatus || awaitingApproval
                          ? statusBadge(awaitingApproval ? "Awaiting approval" : displayJobStatus(job.status))
                          : `<select class="job-status-select" data-action="job-status-change" data-job-id="${escapeHtml(job.id)}" aria-label="Change status for ${escapeHtml(job.title)}">
                            ${JOB_STATUS_OPTIONS.map(status => `<option value="${status}" ${normalizeJobStatus(job.status) === status ? "selected" : ""}>${displayJobStatus(status)}</option>`).join("")}
                          </select>`}
                      </td>
                      <td>${Number(job.openings || 0)}</td>
                      <td>${statusBadge(normalizeJobType(job.jobType))}</td>
                      <td>${escapeHtml(formatJobCommercials(job))}</td>
                      <td>${escapeHtml((job.requiredSkills || []).join(", ") || "-")}</td>
                      <td>
                        <details class="job-actions-menu">
                          <summary class="tool-btn" aria-label="Actions for ${escapeHtml(job.title)}">Actions</summary>
                          <div class="job-actions-popover">
                            ${!isSharedRequirement(job) || canChangeStatus || awaitingApproval ? `<button type="button" data-action="edit-job" data-job-id="${escapeHtml(job.id)}">Edit job</button>` : ""}
                            ${canChangeStatus && awaitingApproval ? requirementApprovalButton(job, ui.jobs.sheetReview, sheetItem) : ""}
                            <button type="button" data-action="run-job-ai-shortlist" data-job-id="${escapeHtml(job.id)}">AI shortlist</button>
                            <button type="button" data-action="view-job-audit" data-job-id="${escapeHtml(job.id)}">View history</button>
                            <button type="button" data-action="duplicate-job" data-job-id="${escapeHtml(job.id)}">Duplicate as draft</button>
                            <button type="button" data-action="build-job-candidate-pool" data-job-id="${escapeHtml(job.id)}">Build candidate pool</button>
                            ${canChangeStatus && normalizeJobStatus(job.status) !== "ARCHIVED" ? `<button type="button" data-action="archive-job" data-job-id="${escapeHtml(job.id)}">Archive safely</button>` : ""}
                            ${canDeletePermanently ? `<button class="danger" type="button" data-action="delete-job-permanently" data-job-id="${escapeHtml(job.id)}">Delete permanently</button>` : ""}
                          </div>
                        </details>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `
          : `
        <div class="jobs-empty">
          <h3>${noJobsYet ? "No jobs yet" : defaultView ? "No active jobs" : "No jobs match these filters"}</h3>
          <p class="panel-subtitle">${noJobsYet ? "Create a job to start matching candidates." : jobsBeforeListFilters.length ? `${jobsBeforeListFilters.length} accessible job${jobsBeforeListFilters.length === 1 ? " is" : "s are"} currently hidden by the selected filters.` : "Change your search or time period to see available jobs."}</p>
          <div class="table-actions jobs-empty-actions">
            ${hasJobListFilters && !defaultView ? '<button class="tool-btn" type="button" data-action="show-all-jobs">Show all jobs</button>' : ""}
            <button class="tool-btn jobs-create-btn" type="button" data-action="create-job">Create Job</button>
          </div>
        </div>
      `
      }
    </section>
    ${renderJobAiShortlistPanel()}
    ${renderTitanIntakeReview()}
    ${renderJobAuditPanel()}
  `;
}

function renderHiringDemandInsights() {
  const insights = Array.isArray(ui.jobs.insights) ? ui.jobs.insights : [];
  return `
    <section class="panel demand-insights-panel">
      <div class="jobs-header">
        <div>
          <p class="jobs-eyebrow">Historical demand</p>
          <h2 class="panel-title">Hiring Demand Insights</h2>
          <p class="panel-subtitle">Recommendations use recorded job frequency and current candidate supply; no demand is invented.</p>
        </div>
        <button class="tool-btn" type="button" data-action="refresh-job-insights" ${ui.jobs.insightsLoading ? "disabled" : ""}>${ui.jobs.insightsLoading ? "Analysing…" : "Refresh"}</button>
      </div>
      ${ui.jobs.insightsError ? `<p class="form-error">${escapeHtml(ui.jobs.insightsError)}</p>` : ""}
      ${ui.jobs.insightsLoading && !insights.length ? `<div class="jobs-insight-empty">Analysing historical requirements…</div>` : ""}
      ${!ui.jobs.insightsLoading && !insights.length && !ui.jobs.insightsError ? `<div class="jobs-insight-empty">Insights will appear after published job history is available.</div>` : ""}
      ${insights.length ? `
        <div class="demand-insights-grid">
          ${insights.slice(0, 6).map((insight) => `
            <article class="demand-insight-card">
              <div class="demand-insight-head">
                <div><h3>${escapeHtml(insight.label)}</h3><p>${Number(insight.jobs12m || 0)} jobs / ${Number(insight.openings12m || 0)} openings in 12 months</p></div>
                <span class="demand-gap ${Number(insight.supplyGap || 0) > 0 ? "has-gap" : ""}">${Number(insight.supplyGap || 0)} gap</span>
              </div>
              <div class="demand-stats">
                <span><strong>${Number(insight.jobs3m || 0)}</strong>3 mo</span>
                <span><strong>${Number(insight.jobs6m || 0)}</strong>6 mo</span>
                <span><strong>${insight.averageFrequencyDays ? `${Number(insight.averageFrequencyDays)}d` : "—"}</strong>frequency</span>
                <span><strong>${Number(insight.availableCandidates || 0)}</strong>available</span>
              </div>
              <p class="demand-recommendation">Recommended pool: ${Number(insight.recommendedPoolSize || 0)} candidates${insight.commonLocations?.length ? ` · ${escapeHtml(insight.commonLocations.join(", "))}` : ""}</p>
              <div class="jobs-chip-wrap">${(insight.skills || []).slice(0, 5).map((skill) => `<span class="skill-pill">${escapeHtml(skill)}</span>`).join("")}</div>
              <button class="tool-btn primary" type="button" data-action="build-insight-candidate-pool" data-insight-key="${escapeHtml(insight.key)}">Build Pool</button>
            </article>
          `).join("")}
        </div>
      ` : ""}
    </section>
  `;
}

function newMockSearch() {
  return { query: "", rubric: "standard", data: null, selected: [], loading: false, error: "", compare: false, open: new Set() };
}

function mockExamples() {
  return [
    ["Oracle OPM", "Find Oracle OPM consultants with 10+ years of experience."],
    ["Revenue Cloud", "Find Salesforce Revenue Cloud architects with hands-on RLM implementation.\nPreferred: CPQ"],
    ["Oracle Fusion", "Oracle Fusion technical consultant with VBS, VBCS and Redwood\nPreferred: OIC"],
    ["Data engineering", "Find Microsoft Fabric data engineers with seven or more years of experience.\nPreferred: Python, SQL"],
    ["EBS SCM", "Find Oracle EBS SCM functional consultants."]
  ];
}

async function runMockSearch(file) {
  const view = ui.mockSearch;
  if (!view || view.loading || !auth.token) return;
  const token = auth.token;
  view.loading = true;
  view.error = "";
  view.data = null;
  view.selected = [];
  view.compare = false;
  view.open.clear();
  renderSection();
  try {
    const body = new FormData();
    if (file) body.append("jd", file);
    else {
      body.append("query", view.query);
      body.append("rubric", view.rubric);
    }
    const response = await fetch(buildApiUrl("/api/agents/matching"), { method: "POST", headers: getAuthHeaders(), body });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.success) throw new Error(payload.error?.message || "Search unavailable. Try again.");
    if (file) view.query = payload.query;
    else view.data = payload;
  } catch (e) {
    view.error = e.message || "Search unavailable.";
  } finally {
    view.loading = false;
    if (auth.token === token && ui.mockSearch === view && ["jobs","ai-agents"].includes(ui.activeSection)) renderSection();
  }
}

function mockSearchAction(action, node) {
  const view = ui.mockSearch;
  if (!view || view.loading) return;
  const id = node.dataset.id;
  if (action === "search") return void runMockSearch();
  if (action === "download") {
    const candidate = findCandidateByIdAnywhere(id);
    if (candidate) void downloadSelectedCandidateResume(candidate);
    else alert("This CV is no longer available. Run the search again.");
    return;
  }
  if (action === "reset") ui.mockSearch = newMockSearch();
  if (action === "example") {
    view.query = mockExamples()[Number(node.dataset.index)][1];
    view.data = null;
    view.error = "";
  }
  if (action === "select") {
    if (view.selected.includes(id)) view.selected = view.selected.filter(key => key !== id);
    else if (view.selected.length < 3) view.selected.push(id);
    if (view.selected.length < 2) view.compare = false;
  }
  if (action === "compare") view.compare = !view.compare;
  renderSection();
  if (action === "compare") document.querySelector(".cv-summary")?.scrollIntoView({ block: "start" });
}

function renderMockSearch() {
  const v = ui.mockSearch;
  const disabled = v.loading ? "disabled" : "";
  return `<section class="panel jd-match-workspace cv-search" aria-label="CV matching">
    <div class="jd-match-header"><div><p class="workspace-kicker">Local demo · Synthetic CVs only</p>
      <h2 class="panel-title">Find candidates</h2>
      <p class="panel-subtitle">Search your accessible CVs by role or job description. This demo uses evidence rules and makes no hiring decisions.</p></div>
      <button class="tool-btn" data-action="cv-reset" ${disabled}>New search</button></div>
    <div class="cv-tools">${mockExamples().map(([label], i) => `<button class="tool-btn" data-action="cv-example" data-index="${i}" ${disabled}>${label}</button>`).join("")}</div>
    ${ui.activeSection === "ai-agents" ? `<label class="agent-skill">Require a skill <select data-agent-skill ${disabled}><option value="">Add to requirements…</option>${["OPM","Oracle Fusion","EBS","SCM","VBS","VBCS","Redwood","OIC","Revenue Cloud","RLM","CPQ","Microsoft Fabric","Python","SQL","Power BI"].map(skill => `<option>${skill}</option>`).join("")}</select></label>` : ""}
    <label class="jd-match-composer"><span>Requirements</span>
      <textarea data-cv-query maxlength="12000" rows="3" placeholder="Find Oracle OPM consultants with 10+ years of experience…" ${disabled}>${escapeHtml(v.query)}</textarea></label>
    <div class="cv-tools"><label class="cv-file tool-btn">Load sample JD<input type="file" accept=".pdf,.docx,.txt" data-cv-file ${disabled}></label>
      <label>Scoring <select data-cv-rubric ${disabled}>${[["standard","Balanced"],["implementation","Implementation"],["leadership","Leadership"]].map(([id,label]) => `<option value="${id}" ${v.rubric === id ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <button class="tool-btn primary" data-action="cv-search" ${disabled}>${v.loading ? "Reading…" : "Find candidates"}</button></div>
    <details data-cv-detail="guide" ${v.open.has("guide") ? "open" : ""}><summary>How to specify requirements</summary>
      <p>Use a synthetic PDF, DOCX or TXT up to 1 MB. Check the extracted text before searching. Supported skills are required unless marked Preferred. Use separate lines such as “Mandatory: OPM, SQL” and “Preferred: Python”. Years refer to total experience unless you name the skill, as in “5 years in OPM”.</p>
      <p>For strict limits use one per line, such as “Availability: 30 days”, “Shift: India”, “Location: Pune”, “Duration: 12 months”, “Model: C2C”${canCurrentUserAccessExecutiveFinance() ? " or “Rate: 160000” (monthly INR ceiling)" : ""}. These checks never add points. Verify the interpreted requirements below, especially for free-form JDs.</p></details>
    <div aria-live="polite" data-cv-results>${v.error ? `<p role="alert">${escapeHtml(v.error)}</p>` : ""}${v.data ? renderMockResults(v) : ""}</div>
  </section>`;
}

function renderMockResults(v) {
  const { requirements: r, matches, review, searched, noCv } = v.data;
  const scope = [r.role, r.minYears ? r.minYears + "+ " + (r.experienceSkill || "total") + " years" : "", ...r.mandatory,
    ...r.preferred.map(s => "Preferred · " + s), ...Object.entries(r.constraints).map(([k, val]) => k + " · " + val)].filter(Boolean);
  const selected = [...matches, ...review].filter(c => v.selected.includes(c.id));
  const cards = rows => rows.map(c => renderMockMatch(c, v)).join("");
  return `<div class="cv-summary"><div><h3>${matches.length} suitable ${matches.length === 1 ? "match" : "matches"}</h3>
    <p>${searched} accessible profiles · ${noCv} without readable CVs · ${review.length} with gaps</p></div>
    <button class="tool-btn" data-action="cv-compare" ${selected.length < 2 ? "disabled" : ""}>${v.compare ? "Back to results" : "Compare (" + selected.length + "/3)"}</button></div>
    <div class="cv-tags">${scope.map(s => `<span>${escapeHtml(s)}</span>`).join("")}</div>
    ${v.compare ? `<div class="cv-grid comparing">${cards(selected)}</div>` :
      `<div class="cv-grid">${cards(matches)}</div>${!matches.length ? "<p>No CV met every requirement. No criteria were relaxed.</p>" : ""}
       ${review.length ? `<details data-cv-detail="review" ${v.open.has("review") ? "open" : ""}><summary>Review gaps · ${review.length} excluded from matches</summary><div class="cv-grid">${cards(review)}</div></details>` : ""}`}
    <p>Scores use applicable points only. Missing mandatory evidence or unconfirmed limits block a match regardless of score.</p>`;
}

function renderMockMatch(c, v) {
  const esc = value => escapeHtml(String(value ?? "Unknown"));
  const id = esc(c.id), selected = v.selected.includes(c.id);
  const quote = c.evidence.map(e => `<blockquote>${esc(e.quote)}</blockquote>`).join("");
  const fields = c.checks.map(t => `<div><dt>${esc(t.key)}</dt><dd>${esc(t.key === "rate" && t.actual ? "₹" + t.actual + "/mo" : t.actual || "Unknown")}${t.key === "availability" ? " · " + esc(c.confirmedAt || "Unconfirmed") : ""}${t.expected ? " · " + esc(t.state) : ""}</dd></div>`).join("");
  return `<article class="cv-match ${c.eligible ? "" : "cv-gap"}">
    <div class="cv-title"><div><h4>${esc(c.name)}</h4><p>${esc(c.role)}</p></div><strong>${c.score}<small>/100</small></strong></div>
    <p>${esc(c.years)} total years · ${esc(c.relevantYears)} years in current specialty\${v.data.requirements.experienceSkill ? " · " + esc(c.skillYears) + " years in " + esc(v.data.requirements.experienceSkill) : ""}</p>
    <p>Owner · ${esc(c.owner || "Unassigned")}</p>
    <div class="cv-tags">${c.matched.map(s => `<span>${esc(s)}</span>`).join("")}${c.preferred.map(s => `<span>+ ${esc(s)}</span>`).join("")}</div>
    ${c.gaps.length ? `<p class="cv-warning">${c.gaps.map(esc).join(" · ")}</p>` : ""}
    <p><b>${esc(c.recommendation)}</b></p>
    ${quote || "<p>No direct project evidence found for these requirements.</p>"}
    <details data-cv-detail="${id}" ${v.compare || v.open.has(c.id) ? "open" : ""}><summary>Scoring, terms &amp; questions</summary>
      <dl>${c.breakdown.map(b => `<div><dt>${esc(b.label)}</dt><dd>${b.max ? b.points + "/" + b.max : "N/A"}</dd></div>`).join("")}</dl>
      <dl>${fields}</dl>${c.questions.map(q => `<p>${esc(q)}</p>`).join("")}</details>
    <div class="cv-tools"><button class="tool-btn" data-action="cv-select" aria-pressed="${selected}" data-id="${id}" ${!selected && v.selected.length >= 3 ? "disabled" : ""}>${selected ? "Selected ✓" : "Compare"}</button>
    ${c.hasCv ? `<button class="tool-btn" data-action="cv-download" data-id="${id}">Download CV</button>` : ""}</div></article>`;
}

function renderJdCandidateMatchWorkspace() {
  if (ui.mockSearch) return renderMockSearch();
  const match = ui.jobs.jdMatch;
  const results = Array.isArray(match.results) ? match.results : [];
  const questionCandidates = results.filter((result) => String(result.id || result.candidateId || "")).slice(0, 10);
  const isFallback = /term\/skill\/experience|fallback/i.test(match.explanation);
  const jdChanged = match.results && String(match.lastSearchedJd || "") !== String(match.jobDescription || "").trim();
  return `
    <section class="panel jd-match-workspace" aria-label="Find candidates from a job description">
      <div class="jd-match-header">
        <div><p class="workspace-kicker">Candidate search</p><h2 class="panel-title">Find best candidates from a JD</h2><p class="panel-subtitle">Paste a requirement and search the candidate database you can access. Refine the search with follow-up instructions and review the CV evidence before deciding.</p></div>
        <button class="tool-btn" type="button" data-action="clear-jd-candidate-match" ${match.loading ? "disabled" : ""}>New search</button>
      </div>
      <div class="jd-match-conversation" aria-live="polite">
        <label class="jd-match-composer"><span>Job description</span><textarea data-jd-match-input="jobDescription" rows="6" placeholder="Paste the job description, responsibilities and must-have skills here…" ${match.loading ? "disabled" : ""}>${escapeHtml(match.jobDescription)}</textarea></label>
        <div class="jd-match-composer-actions"><span>Location and availability are shown for review; they do not affect the score.</span><button class="tool-btn primary" type="button" data-action="run-jd-candidate-match" ${match.loading ? "disabled" : ""}>${match.loading ? "Searching…" : "Find candidates"}</button></div>
        ${match.refinements.length ? `<div class="jd-match-refinements">${match.refinements.map((item) => `<p><strong>Search refinement</strong> ${escapeHtml(item)}</p>`).join("")}</div>` : ""}
        ${match.error ? `<p class="form-error" role="alert">${escapeHtml(match.error)}</p>` : ""}
        ${match.explanation ? `<div class="jd-match-result-status ${isFallback ? "is-fallback" : ""}"><strong>${isFallback ? "Basic matching used" : "Search results"}</strong><span>${escapeHtml(match.explanation)}</span>${isFallback ? "<span>AI matching was unavailable; review these results carefully and try again.</span>" : ""}</div>` : ""}
        ${jdChanged ? `<p class="form-error">The JD has changed. Select Find candidates to search the updated requirement.</p>` : ""}
        ${match.results !== null ? `<div class="jd-match-results"><div><h3>Relevant candidates</h3><p class="panel-subtitle">Scores are a guide, not a hiring decision. Review the candidate and source evidence.</p></div><div class="job-shortlist-grid">${results.length ? results.map((result) => renderJobShortlistCandidate(result, null)).join("") : `<p class="empty">No candidates found for this requirement. Try refining the JD.</p>`}</div></div>` : ""}
        ${match.conversation.length ? `<div class="jd-match-chat-history">${match.conversation.map((turn) => `<div class="jd-match-chat-turn ${turn.role === "user" ? "is-user" : "is-assistant"}"><strong>${turn.role === "user" ? "You" : "Candidate assistant"}</strong><p>${escapeHtml(turn.content)}</p></div>`).join("")}</div>` : ""}
        ${questionCandidates.length ? `<label class="jd-match-composer jd-match-followup"><span>Ask about these candidates</span><textarea data-jd-match-input="question" rows="2" maxlength="1000" placeholder="For example: which candidate has the strongest CPQ implementation experience, and why?" ${match.loading ? "disabled" : ""}>${escapeHtml(match.question)}</textarea></label><div class="jd-match-composer-actions"><span>Answers use CV evidence for the first ${questionCandidates.length} result${questionCandidates.length === 1 ? "" : "s"}: ${escapeHtml(questionCandidates.map((result) => result.name || "Candidate").join(", "))}.</span><button class="tool-btn primary" type="button" data-action="question-jd-candidates" ${match.loading || jdChanged ? "disabled" : ""}>${match.loading === "question" ? "Answering…" : "Ask question"}</button></div>` : ""}
        ${match.results !== null ? `<label class="jd-match-composer jd-match-followup"><span>Refine this search</span><textarea data-jd-match-input="followUp" rows="2" placeholder="For example: focus on hands-on Salesforce CPQ implementation experience" ${match.loading ? "disabled" : ""}>${escapeHtml(match.followUp)}</textarea></label><div class="jd-match-composer-actions"><span>Each follow-up updates the search criteria and reruns matching.</span><button class="tool-btn primary" type="button" data-action="refine-jd-candidate-match" ${match.loading || jdChanged ? "disabled" : ""}>Refine results</button></div>` : ""}
      </div>
    </section>
  `;
}

async function runJdCandidateMatch(refine) {
  const match = ui.jobs.jdMatch;
  if (match.loading) return;
  const jobDescription = String(match.jobDescription || "").trim();
  const followUp = String(match.followUp || "").trim();
  if (!jobDescription) {
    match.error = "Paste a job description before searching.";
    renderSection();
    return;
  }
  if (refine && (!followUp || jobDescription !== match.lastSearchedJd)) {
    match.error = followUp ? "Search the updated job description before refining it." : "Enter a search refinement first.";
    renderSection();
    return;
  }
  const refinements = refine ? [...match.refinements, followUp] : [];
  match.loading = "search";
  match.error = "";
  renderSection();
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.aiMatchScore), {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ jobDescription: [jobDescription, ...refinements.map((item) => `Recruiter search refinement: ${item}`)].join("\n\n"), topK: 15 })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || "Could not search candidates.");
    match.results = Array.isArray(payload.results) ? payload.results : [];
    match.explanation = String(payload.explanation || "Candidates ranked against the requirement.");
    match.refinements = refinements;
    match.lastSearchedJd = jobDescription;
    match.conversation = [];
    if (refine) match.followUp = "";
  } catch (error) {
    match.error = error instanceof Error ? error.message : "Could not search candidates.";
  } finally {
    match.loading = false;
    if (ui.activeSection === "jobs" && ui.jobs.mode !== "create") renderSection();
  }
}

async function askJdCandidateQuestion() {
  const match = ui.jobs.jdMatch;
  if (match.loading) return;
  const question = String(match.question || "").trim();
  const jobDescription = String(match.jobDescription || "").trim();
  const candidateIds = (Array.isArray(match.results) ? match.results : []).map((result) => String(result.id || result.candidateId || "")).filter(Boolean).slice(0, 10);
  if (!question || jobDescription !== match.lastSearchedJd || !candidateIds.length) {
    match.error = !question ? "Enter a question about the search results." : "Search the current job description before asking about its candidates.";
    renderSection();
    return;
  }
  const history = match.conversation.slice(-6).map((turn) => ({ role: turn.role, content: turn.content }));
  match.loading = "question";
  match.error = "";
  renderSection();
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.aiMatchScore), {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ jobDescription: [jobDescription, ...match.refinements.map((item) => `Recruiter search refinement: ${item}`)].join("\n\n"), question, candidateIds, history })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !String(payload.answer || "").trim()) throw new Error(payload?.error?.message || "Could not answer from the candidate evidence. Please try again.");
    match.conversation.push({ role: "user", content: question }, { role: "assistant", content: String(payload.answer).trim() });
    match.question = "";
  } catch (error) {
    match.error = error instanceof Error ? error.message : "Could not answer from the candidate evidence. Please try again.";
  } finally {
    match.loading = false;
    if (ui.activeSection === "jobs" && ui.jobs.mode !== "create") renderSection();
  }
}

function renderJobAiShortlistPanel() {
  const shortlist = ui.jobs.aiShortlist;
  const job = findById(state.jobs, ui.jobs.aiShortlistJobId);
  if (!job) return "";

  const results = Array.isArray(shortlist?.results) ? shortlist.results : [];
  return `
    <section class="panel" aria-live="polite">
      <div class="jobs-header">
        <div>
          <p class="jobs-eyebrow">AI-assisted shortlist</p>
          <h2 class="panel-title">Best-fit candidates for ${escapeHtml(job.title)}</h2>
          <p class="panel-subtitle">Ranked against the JD with CV-grounded evidence. Location and availability are visible for review but are not scored.</p>
        </div>
        <button class="tool-btn" type="button" data-action="run-job-ai-shortlist" data-job-id="${escapeHtml(job.id)}" ${ui.jobs.aiShortlistLoading ? "disabled" : ""}>${ui.jobs.aiShortlistLoading ? "Ranking…" : "Refresh shortlist"}</button>
      </div>
      ${shortlist?.error ? `<p class="form-error">${escapeHtml(shortlist.error)}</p>` : ""}
      ${shortlist?.explanation ? `<p class="panel-subtitle">${escapeHtml(shortlist.explanation)}</p>` : ""}
      <div class="job-shortlist-grid">
        ${results.length ? results.map((result) => renderJobShortlistCandidate(result, job)).join("") : `<p class="empty">${ui.jobs.aiShortlistLoading ? "Finding the strongest matches…" : "No suitable candidates were found for this requirement."}</p>`}
      </div>
    </section>
  `;
}

function renderJobShortlistCandidate(result, job) {
  const candidateId = String(result.id || result.candidateId || "");
  const savedCandidate = candidateId ? findCandidateByIdAnywhere(candidateId) : null;
  const candidate = savedCandidate || result;
  const score = Math.max(0, Math.min(100, Number(result.matchPercentage || 0)));
  const matchedMustHaves = uniqueStringsLocal(
    Array.isArray(result.matchedMustHaves) && result.matchedMustHaves.length ? result.matchedMustHaves : result.matchedSkills || []
  ).slice(0, 12);
  const missingMustHaves = uniqueStringsLocal(result.missingMustHaves || []).slice(0, 12);
  const experience = getShortlistExperienceFit(result, candidate);
  const locationFit = String(result.locationFit || getShortlistLocationFit(candidate, job));
  const availability = String(result.availability || getShortlistAvailability(candidate));
  const evidenceSource = String(result.evidenceSource || "Profile only");
  const cvEvidenceQuotes = uniqueStringsLocal(result.cvEvidenceQuotes || []).slice(0, 5);
  const breakdown = getShortlistScoreBreakdown(result.scoreBreakdown);
  const history = job?.id ? getJobShortlistDecisionHistory(candidate, job.id) : [];
  const lastDecision = history[0];
  const canDecide = Boolean(job?.id && candidateId && savedCandidate && canCurrentUserWriteRecords());

  return `
    <article class="confidence-card job-shortlist-card">
      <div class="job-shortlist-head">
        <div>
          <p><strong>${escapeHtml(candidate.name || result.name || "Candidate")}</strong> ${confidenceBadge(String(result.confidenceLabel || (score >= 80 ? "High" : score >= 55 ? "Medium" : "Low")))}</p>
          <p class="panel-subtitle">${escapeHtml([candidate.currentRole || result.currentRole, candidate.currentCompany || result.currentCompany, candidate.location || result.location].filter(Boolean).join(" · ") || "Profile details")}</p>
        </div>
        <strong class="job-shortlist-score">${Math.round(score)}<small>/100</small></strong>
      </div>

      <div class="job-shortlist-evidence-grid">
        ${renderShortlistEvidenceBlock("Must-have skills", matchedMustHaves, "matched", "Matched")}
        ${renderShortlistEvidenceBlock("Missing must-haves", missingMustHaves, "missing", "None missing")}
        ${renderShortlistEvidenceBlock(`CV evidence · ${evidenceSource}`, cvEvidenceQuotes, "matched", evidenceSource === "Profile only" ? "No readable CV evidence — verify CV" : "No specific CV excerpt returned")}
        <div class="job-shortlist-evidence"><strong>Experience fit</strong><span>${escapeHtml(experience)}</span></div>
        <div class="job-shortlist-evidence"><strong>Location · not scored</strong><span>${escapeHtml(locationFit)}</span></div>
        <div class="job-shortlist-evidence"><strong>Availability · not scored</strong><span>${escapeHtml(availability)}</span></div>
        <div class="job-shortlist-evidence"><strong>Score rationale</strong><span>${escapeHtml(`Must-have ${breakdown.mandatorySkills}/45 · CV projects ${breakdown.projectEvidence}/30 · Experience ${breakdown.relevantExperienceAndRecency}/20 · CV quality ${breakdown.cvCompleteness}/5`)}</span></div>
      </div>

      ${result.confidenceExplanation ? `<p class="confidence-note">${escapeHtml(result.confidenceExplanation)}</p>` : ""}
      ${job?.id ? `<div class="job-shortlist-decision">
        <strong>Recruiter decision</strong>
        ${lastDecision ? `<span>${escapeHtml(lastDecision.decision)} · ${escapeHtml(lastDecision.actor || "Recruiter")} · ${escapeHtml(formatShortDate(lastDecision.createdAt || ""))}${lastDecision.note ? ` · ${escapeHtml(lastDecision.note)}` : ""}</span>` : "<span>No decision recorded yet.</span>"}
        ${history.length > 1 ? `<small>${history.length - 1} earlier decision${history.length === 2 ? "" : "s"} recorded</small>` : ""}
      </div>` : ""}
      <div class="table-actions job-shortlist-actions">
        ${candidateId ? `<button class="tool-btn" type="button" data-action="open-job-shortlist-candidate" data-candidate-id="${escapeHtml(candidateId)}">Review candidate</button>` : ""}
        ${candidateId && canRecordRequirementSubmission() && isSharedRequirementOpen(job) ? `<button class="tool-btn" data-action="open-requirement-submit" data-job-id="${escapeHtml(job.id)}" data-candidate-id="${escapeHtml(candidateId)}">Record submission</button>` : ""}
        ${job?.id ? `<button class="tool-btn primary" type="button" data-action="record-job-shortlist-decision" data-candidate-id="${escapeHtml(candidateId)}" data-job-id="${escapeHtml(job.id)}" data-decision="Shortlisted" ${canDecide ? "" : "disabled"}>Shortlist</button><button class="tool-btn" type="button" data-action="record-job-shortlist-decision" data-candidate-id="${escapeHtml(candidateId)}" data-job-id="${escapeHtml(job.id)}" data-decision="Hold" ${canDecide ? "" : "disabled"}>Hold</button><button class="tool-btn danger" type="button" data-action="record-job-shortlist-decision" data-candidate-id="${escapeHtml(candidateId)}" data-job-id="${escapeHtml(job.id)}" data-decision="Not a fit" ${canDecide ? "" : "disabled"}>Not a fit</button>` : ""}
      </div>
    </article>
  `;
}

function renderShortlistEvidenceBlock(label, values, tone, emptyLabel) {
  return `<div class="job-shortlist-evidence"><strong>${escapeHtml(label)}</strong><div class="job-shortlist-tags ${escapeHtml(tone)}">${values.length ? values.map((value) => `<span>${escapeHtml(value)}</span>`).join("") : `<span class="is-empty">${escapeHtml(emptyLabel)}</span>`}</div></div>`;
}

function getShortlistExperienceFit(result, candidate) {
  const candidateExperience = candidate?.experienceYears == null || candidate.experienceYears === "" ? null : Number(candidate.experienceYears);
  const requiredExperience = result.minExperienceRequired == null || result.minExperienceRequired === "" ? null : Number(result.minExperienceRequired);
  const gap = Math.max(0, Number(result.experienceGapYears || 0));
  if (requiredExperience == null) return candidateExperience == null ? "Not specified" : `${candidateExperience} years recorded`;
  if (candidateExperience == null) return `${requiredExperience}+ years required · candidate experience not recorded`;
  return gap > 0 ? `${candidateExperience} years · short by ${gap} year${gap === 1 ? "" : "s"}` : `${candidateExperience} years · meets ${requiredExperience}+ year requirement`;
}

function getShortlistLocationFit(candidate, job) {
  if (normalizeWorkModeLabel(job?.workMode) === "Remote") return "Remote-compatible role";
  const candidateLocation = normalizePersonKey(candidate?.location);
  const jobLocations = Array.isArray(job?.locations) ? job.locations : splitMultiDelimiter(job?.location || "");
  if (!jobLocations.length) return "Job location not specified";
  if (!candidateLocation) return "Candidate location not recorded";
  return jobLocations.some((location) => candidateLocation.includes(normalizePersonKey(location)) || normalizePersonKey(location).includes(candidateLocation))
    ? "Matches job location"
    : "Different location — confirm mobility";
}

function getShortlistAvailability(candidate) {
  const parsedData = candidate?.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? candidate.parsedData
    : {};
  const tracking = parsedData.tracking && typeof parsedData.tracking === "object" ? parsedData.tracking : {};
  const explicit = [parsedData.availability, parsedData.noticePeriod, tracking.availability, tracking.noticePeriod]
    .map((value) => String(value || "").trim())
    .find(Boolean);
  if (explicit) return explicit;
  const status = String(candidate?.stage || tracking.trackingStatus || "").trim();
  if (/^(on hold|dropped|rejected)$/i.test(status)) return `Not active — ${status}`;
  if (status) return `Active in ATS — ${status}`;
  return "Availability not recorded";
}

function getShortlistScoreBreakdown(scoreBreakdown) {
  const points = scoreBreakdown?.weightedPoints && typeof scoreBreakdown.weightedPoints === "object" ? scoreBreakdown.weightedPoints : {};
  return {
    mandatorySkills: roundTo(points.mandatorySkills, 1),
    projectEvidence: roundTo(points.projectEvidence, 1),
    relevantExperienceAndRecency: roundTo(points.relevantExperienceAndRecency, 1),
    cvCompleteness: roundTo(points.cvCompleteness, 1)
  };
}

function getJobShortlistDecisionHistory(candidate, jobId) {
  const parsedData = candidate?.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? candidate.parsedData
    : {};
  const entries = Array.isArray(parsedData.shortlistDecisions) ? parsedData.shortlistDecisions : [];
  return entries
    .filter((entry) => entry && String(entry.jobId || "") === String(jobId || ""))
    .sort((left, right) => String(right.createdAt || "").localeCompare(String(left.createdAt || "")));
}

async function recordJobShortlistDecision({ candidateId, jobId, decision }) {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can review this shortlist but cannot record a recruiter decision.");
    return;
  }
  const candidate = findCandidateByIdAnywhere(candidateId);
  const job = findById(state.jobs, jobId);
  if (!candidate || !job || !decision) return;
  const note = prompt(`${decision} ${candidate.name} for ${job.title}. Add a note${decision === "Not a fit" ? " (recommended)" : " (optional)"}:`);
  if (note === null) return;
  const actor = getCurrentUser();
  const createdAt = new Date().toISOString();
  const parsedData = candidate.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? { ...candidate.parsedData }
    : {};
  const decisionEntry = {
    id: uid("shortlist-decision"),
    jobId: job.id,
    jobTitle: job.title,
    decision,
    note: String(note || "").trim().slice(0, 500),
    actor: actor?.name || actor?.email || "Recruiter",
    actorUserId: actor?.id || "",
    createdAt
  };
  const existingDecisions = Array.isArray(parsedData.shortlistDecisions) ? parsedData.shortlistDecisions : [];
  parsedData.shortlistDecisions = [decisionEntry, ...existingDecisions].slice(0, 100);
  parsedData.timeline = [{
    id: uid("evt"),
    eventType: "Shortlist decision",
    candidateId: candidate.id,
    jobId: job.id,
    timestamp: createdAt,
    user: decisionEntry.actor,
    remarks: `${decision}${decisionEntry.note ? `: ${decisionEntry.note}` : ""}`
  }, ...getCandidateTimeline(candidate)].slice(0, 200);
  try {
    await updateCandidateFields(candidate.id, { parsedData }, `Shortlist decision recorded: ${decision}`);
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Could not record the shortlist decision.");
  }
}

async function runJobAiShortlist(jobId) {
  const job = findById(state.jobs, jobId);
  if (!job || ui.jobs.aiShortlistLoading) return;

  const jobDescription = String(job.jdText || job.description || "").trim() || [
    job.title,
    Array.isArray(job.requiredSkills) ? `Required skills: ${job.requiredSkills.join(", ")}` : "",
    job.minExperience != null ? `Minimum experience: ${job.minExperience} years` : "",
    job.location ? `Location: ${job.location}` : ""
  ].filter(Boolean).join("\n");

  if (!jobDescription) {
    alert("Add a job description or requirements before creating a shortlist.");
    return;
  }

  ui.jobs.aiShortlistJobId = job.id;
  ui.jobs.aiShortlistLoading = true;
  ui.jobs.aiShortlist = null;
  renderSection();
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.aiMatchScore), {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        jobDescription,
        keywords: Array.isArray(job.requiredSkills) ? job.requiredSkills.join(", ") : undefined,
        jobLocation: Array.isArray(job.locations) ? job.locations.join(", ") : job.location || undefined,
        workMode: job.workMode || undefined,
        topK: 15
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || "Could not create an AI shortlist.");
    ui.jobs.aiShortlist = {
      explanation: String(payload.explanation || "Candidates ranked against this job."),
      results: Array.isArray(payload.results) ? payload.results : []
    };
  } catch (error) {
    ui.jobs.aiShortlist = { error: error instanceof Error ? error.message : "Could not create an AI shortlist." };
  } finally {
    ui.jobs.aiShortlistLoading = false;
    renderSection();
  }
}

function renderTitanIntakeReview() {
  const review = ui.jobs.titanReview;
  if (!review || !canManageRequirements()) return "";
  return `<section class="panel" id="titanIntakeReview">
    <div class="section-heading-row"><h2 class="panel-title">Titan messages to review</h2>
      <button class="tool-btn" type="button" data-action="close-titan-intake-review">Close</button>
    </div>
    ${review.loading ? '<p role="status">Loading messages…</p>' :
      review.error ? `<p role="alert">${escapeHtml(review.error)}</p>` :
      review.messages.length ? `<p class="panel-subtitle">Showing ${review.messages.length} of ${review.total}. Open the source in Titan to resolve the issue.</p>
        <ul class="job-audit-list">${review.messages.map(source => `<li><div>
          <strong>${escapeHtml(source.subject || "(No subject)")}</strong>
          <p>${escapeHtml(source.reason)} · ${escapeHtml(source.sender)} · ${escapeHtml(formatDate(source.receivedAt))}</p>
          <p>${escapeHtml(source.mailbox)} / ${escapeHtml(source.folder)}${source.messageId ? " · " + escapeHtml(source.messageId) : ""}</p>
        </div></li>`).join("")}</ul>` : '<p class="panel-subtitle">No Titan messages require manual review.</p>'}
  </section>`;
}

async function loadTitanIntakeReview() {
  const review = { loading: true, error: "", messages: [], total: 0 };
  ui.jobs.titanReview = review;
  renderSection();
  try {
    const result = await jobsApiRequest("/api/jobs/intake-review");
    review.messages = result.messages || [];
    review.total = result.total || 0;
  } catch (error) {
    review.error = error.message;
  } finally {
    review.loading = false;
    if (ui.activeSection === "jobs" && ui.jobs.titanReview === review) {
      renderSection();
      document.getElementById("titanIntakeReview")?.scrollIntoView({ block: "nearest" });
    }
  }
}

function renderJobAuditPanel() {
  if (!ui.jobs.auditJobId) return "";
  const job = findById(state.jobs, ui.jobs.auditJobId);
  return `
    <section class="panel job-audit-panel" aria-live="polite">
      <div class="jobs-header">
        <div><p class="jobs-eyebrow">Immutable activity history</p><h2 class="panel-title">${escapeHtml(job?.title || "Job")} audit trail</h2></div>
        <button class="tool-btn" type="button" data-action="close-job-audit">Close</button>
      </div>
      ${ui.jobs.auditLoading ? `<p class="panel-subtitle">Loading history…</p>` : ""}
      ${!ui.jobs.auditLoading && !ui.jobs.auditEntries.length ? `<p class="panel-subtitle">No audit entries recorded yet.</p>` : ""}
      ${ui.jobs.auditSourceError ? `<p class="panel-subtitle">${escapeHtml(ui.jobs.auditSourceError)}</p>` : ""}
      ${canManageRequirements() && ui.jobs.auditSources?.length ? `<h3 class="jobs-block-title">Titan email sources</h3>
        <ul class="job-audit-list">${ui.jobs.auditSources.map(source => `<li><div>
          <strong>${escapeHtml(source.subject || "(No subject)")}</strong>
          <p>${escapeHtml(source.sender)} · ${escapeHtml(formatDate(source.receivedAt))} · ${source.status === "DUPLICATE" ? "Duplicate linked" : "Draft source"}</p>
          <p>${escapeHtml(source.mailbox)} / ${escapeHtml(source.folder)}${source.messageId ? " · " + escapeHtml(source.messageId) : ""}</p>
        </div></li>`).join("")}</ul>` : ""}
      <ol class="job-audit-list">
        ${ui.jobs.auditEntries.map((entry) => `
          <li><span class="job-audit-dot"></span><div>
            <strong>${escapeHtml(String(entry.action || "Updated").replaceAll("_", " "))}</strong>
            <p>${escapeHtml(entry.actorName || "System")} · ${escapeHtml(formatDate(entry.createdAt))}</p>
            ${entry.fromStatus || entry.toStatus ? `<p>${escapeHtml(displayJobStatus(entry.fromStatus || "DRAFT"))} → ${escapeHtml(displayJobStatus(entry.toStatus || entry.fromStatus))}</p>` : ""}
            ${entry.reason ? `<p class="job-audit-reason">${escapeHtml(entry.reason)}</p>` : ""}
          </div></li>
        `).join("")}
      </ol>
    </section>
  `;
}

function renderCreateJobSection() {
  const draft = ui.jobs.draft;
  const step = Math.min(3, Math.max(1, Number(ui.jobs.createStep || 1)));
  const selectedLocations = Array.isArray(draft.locations) ? draft.locations : [];
  const jobType = normalizeJobType(draft.jobType);
  const role = normalizeUserRole(getCurrentUser()?.role);
  const canCreateClient = canCurrentUserAccessFounderWorkspace() || role === "TA Manager";
  const canSetOrganizationVisibility = canCurrentUserAccessFounderWorkspace() || role === "TA Manager";

  return `
    <section class="panel">
      <div class="jobs-create-header">
        <button class="tool-btn" type="button" data-action="back-to-jobs">&larr;</button>
        <div>
          <h2 class="panel-title">${draft.id ? "Edit Job" : "Create Job"}</h2>
          <p class="panel-subtitle">${draft.id ? "Review the requirement, then update routing and publish readiness." : "Create a structured requirement from a JD, then route it to the right recruiter."}</p>
        </div>
      </div>
      ${renderJobCreationProgress(step)}
    </section>

    ${step === 1 ? `<section class="panel jobs-jd-assist">
      <div class="jobs-subhead">
        <div>
          <p class="jobs-eyebrow">Step 1 · Source</p>
          <h3 class="jobs-block-title">Paste the job description</h3>
          <p class="panel-subtitle">We will extract the role, skills, experience, locations, work mode, and engagement type for you to review.</p>
        </div>
        <button class="tool-btn" type="button" data-action="autofill-job-from-jd">Extract &amp; review</button>
      </div>
      <textarea
        class="job-jd-textarea"
        data-action="job-jd-text"
        rows="10"
        placeholder="Paste your job description here..."
      >${escapeHtml(draft.jdText || "")}</textarea>
      <p class="panel-subtitle">Nothing is published from this text. You will review every extracted detail before assignment.</p>
    </section>` : ""}

    ${step === 2 ? `<section class="panel jobs-essential-panel">
      <p class="jobs-eyebrow">Quick create</p>
      <h3 class="jobs-block-title">Review extracted details</h3>
      ${renderJobExtractionReview(draft)}
      <div class="job-form-grid">
        <label class="dialog-field">
          <span>Job Title *</span>
          <input data-action="job-title" type="text" value="${escapeHtml(draft.title || "")}" placeholder="e.g. Senior React Developer" />
        </label>

        <label class="dialog-field">
          <span>Work Mode</span>
          <select data-action="job-work-mode">
            ${["Onsite", "Hybrid", "Remote"].map((mode) => `<option value="${mode}" ${draft.workMode === mode ? "selected" : ""}>${mode}</option>`).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Priority</span>
          <select data-action="job-priority">
            ${JOB_PRIORITY_OPTIONS.map((priority) => `<option value="${priority}" ${draft.priority === priority ? "selected" : ""}>${toTitleCase(priority.toLowerCase())}</option>`).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Role Type</span>
          <select data-action="job-type">
            ${JOB_TYPE_OPTIONS.map(
              (type) => `<option value="${type}" ${jobType === type ? "selected" : ""}>${type}</option>`
            ).join("")}
          </select>
        </label>

        <label class="dialog-field">
          <span>Openings</span>
          <input data-action="job-openings" min="1" step="1" type="number" value="${escapeHtml(String(draft.openings || 1))}" />
        </label>
      </div>
    </section>

    <section class="panel">
      <h3 class="jobs-block-title">Location &amp; time-zone coverage</h3>
      <div class="job-form-grid">
        ${draft.workMode === "Remote" ? `
          <label class="dialog-field">
            <span>Remote coverage</span>
            <select data-action="job-remote-scope">
              ${["City", "State", "India", "Selected countries", "Region", "Worldwide"].map((scope) => `<option value="${scope}" ${draft.remoteScope === scope ? "selected" : ""}>${scope}</option>`).join("")}
            </select>
          </label>
        ` : ""}
        <label class="dialog-field"><span>Country</span><input data-action="job-country" value="${escapeHtml(draft.country || "")}" placeholder="India" /></label>
        <label class="dialog-field"><span>State / region</span><input data-action="job-state" value="${escapeHtml(draft.state || "")}" placeholder="Karnataka" /></label>
        <label class="dialog-field"><span>Primary city</span><input data-action="job-city" value="${escapeHtml(draft.city || "")}" placeholder="Bengaluru" list="jobCityOptions" /></label>
        <div class="dialog-field job-wide">
          <span>Permitted cities / locations ${draft.workMode !== "Remote" ? "*" : ""}</span>
          <div class="jobs-skill-input">
            <input id="jobLocationEntry" data-action="job-location-entry" value="${escapeHtml(draft.locationEntry || "")}" placeholder="Add Bengaluru, Hyderabad, Pune…" list="jobCityOptions" />
            <button class="tool-btn" type="button" data-action="add-job-location">Add</button>
          </div>
          <datalist id="jobCityOptions">${INDIA_CITY_OPTIONS.map((city) => `<option value="${escapeHtml(city)}"></option>`).join("")}</datalist>
          <div class="jobs-chip-wrap">${selectedLocations.length ? selectedLocations.map((location) => `<span class="skill-pill">${escapeHtml(location)}<button class="jobs-chip-remove" type="button" data-action="remove-job-location" data-location="${escapeHtml(location)}" aria-label="Remove ${escapeHtml(location)}">×</button></span>`).join("") : `<span class="panel-subtitle">No locations added.</span>`}</div>
        </div>
        <label class="dialog-field">
          <span>Primary time zone *</span>
          <select data-action="job-primary-timezone">
            ${uniqueStringsLocal([draft.primaryTimeZone, ...JOB_TIME_ZONE_OPTIONS]).map((timeZone) => `<option value="${escapeHtml(timeZone)}" ${draft.primaryTimeZone === timeZone ? "selected" : ""}>${escapeHtml(timeZone)}</option>`).join("")}
          </select>
        </label>
        <div class="dialog-field">
          <span>Additional time zones</span>
          <div class="jobs-skill-input">
            <select id="jobSupportedTimeZoneEntry" data-action="job-supported-timezone-entry">${JOB_TIME_ZONE_OPTIONS.map((timeZone) => `<option value="${escapeHtml(timeZone)}">${escapeHtml(timeZone)}</option>`).join("")}</select>
            <button class="tool-btn" type="button" data-action="add-job-timezone">Add</button>
          </div>
          <div class="jobs-chip-wrap">${(draft.supportedTimeZones || []).map((timeZone) => `<span class="skill-pill">${escapeHtml(timeZone)}<button class="jobs-chip-remove" type="button" data-action="remove-job-timezone" data-time-zone="${escapeHtml(timeZone)}" aria-label="Remove ${escapeHtml(timeZone)}">×</button></span>`).join("")}</div>
        </div>
        <label class="dialog-field"><span>Required working hours</span><input data-action="job-working-hours" value="${escapeHtml(draft.workingHours || "")}" placeholder="09:00–18:00 IST" /></label>
        <label class="dialog-field"><span>Minimum overlap (hours)</span><input data-action="job-timezone-overlap" type="number" min="0" max="24" value="${escapeHtml(String(draft.minTimeZoneOverlap || ""))}" placeholder="4" /></label>
      </div>
    </section>

    <section class="panel">
      <h3 class="jobs-block-title">Requirements</h3>
      <div class="job-form-grid">
        <div class="dialog-field">
          <span>Experience (Years)</span>
          <div class="jobs-range">
            <input data-action="job-exp-min" type="number" min="0" step="0.5" placeholder="Min" value="${escapeHtml(String(draft.expMin || ""))}" />
            <span>to</span>
            <input data-action="job-exp-max" type="number" min="0" step="0.5" placeholder="Max" value="${escapeHtml(String(draft.expMax || ""))}" />
          </div>
        </div>

        <div class="dialog-field job-wide">
          <span>Required Skills</span>
          <div class="jobs-skill-input">
            <input
              id="jobRequiredSkillInput"
              data-action="job-skill-input"
              data-skill-type="requiredSkills"
              type="text"
              placeholder="Add a skill and press Enter"
            />
            <button class="tool-btn" type="button" data-action="add-job-skill" data-skill-type="requiredSkills">+</button>
          </div>
          <div class="jobs-chip-wrap">
            ${renderJobSkillChips(draft.requiredSkills, "requiredSkills")}
          </div>
        </div>

      </div>
    </section>

    <details class="panel jobs-advanced-panel">
      <summary><span><strong>Advanced options</strong><small>Commercials and preferred skills</small></span></summary>
      <div class="job-form-grid jobs-advanced-content">
        <label class="dialog-field">
          <span>Currency</span>
          <select data-action="job-currency">
            <option value="INR" ${draft.currency === "INR" ? "selected" : ""}>INR (₹)</option>
            <option value="USD" ${draft.currency === "USD" ? "selected" : ""}>USD ($)</option>
          </select>
        </label>
        ${renderJobCommercialFields(draft)}
        <div class="dialog-field job-wide">
          <span>Preferred Skills (Nice to have)</span>
          <div class="jobs-skill-input">
            <input id="jobPreferredSkillInput" data-action="job-skill-input" data-skill-type="preferredSkills" type="text" placeholder="Add a skill and press Enter" />
            <button class="tool-btn" type="button" data-action="add-job-skill" data-skill-type="preferredSkills">+</button>
          </div>
          <div class="jobs-chip-wrap">${renderJobSkillChips(draft.preferredSkills, "preferredSkills")}</div>
        </div>
      </div>
    </details>

    </section>` : ""}

    ${step === 3 ? renderJobAssignmentStep(draft, { canCreateClient, canSetOrganizationVisibility }) : ""}

    ${renderJobCreateFooter(step, draft)}
  `;
}

function renderJobCreationProgress(step) {
  const steps = ["Paste JD", "Review details", "Save for approval"];
  if (canApproveDraft(ui.jobs.draft.original)) steps[2] = "Approve";
  return `
    <ol class="job-create-progress" aria-label="Job creation progress">
      ${steps.map((label, index) => {
        const position = index + 1;
        const state = position === step ? "is-current" : position < step ? "is-complete" : "";
        return `<li class="${state}"><span>${position}</span>${escapeHtml(label)}</li>`;
      }).join("")}
    </ol>
  `;
}

function renderJobExtractionReview(draft) {
  const review = getJobExtractionReview(draft);
  if (!review.hasJd) {
    return `<div class="job-extraction-review is-empty"><strong>Manual review</strong><span>No JD was supplied, so these details are being entered manually.</span></div>`;
  }

  return `
    <div class="job-extraction-review">
      <div><strong>Extraction confidence: ${review.score}% · ${review.label}</strong><span>${review.summary}</span></div>
      <div class="job-extraction-signals">${review.signals.map((signal) => `<span>${escapeHtml(signal)}</span>`).join("") || "<span>No details detected yet</span>"}</div>
    </div>
  `;
}

function getJobExtractionReview(draft) {
  const jdText = String(draft?.jdText || "").trim();
  if (!jdText) return { hasJd: false, score: 0, label: "Manual", summary: "", signals: [] };

  const lower = jdText.toLowerCase();
  const title = inferJobTitleFromJd(jdText);
  const experience = extractExperienceRangeFromText(jdText);
  const analysis = analyzeJdInput(jdText, "");
  const skills = analysis.coreSkills.length ? analysis.coreSkills : analysis.requiredTerms;
  const locations = INDIA_CITY_OPTIONS.filter((city) => lower.includes(city.toLowerCase()));
  const signals = [];
  if (title) signals.push(`Role: ${title}`);
  if (skills.length) signals.push(`${skills.length} skills`);
  if (experience.min != null) signals.push(`Experience: ${experience.min}${experience.max != null ? `–${experience.max}` : "+"} years`);
  if (locations.length) signals.push(`Location: ${locations.join(", ")}`);
  if (/\bremote\b|\bhybrid\b|\bon-?site\b/.test(lower)) signals.push("Work arrangement");
  if (/\bc2c\b|\bc2h\b|contract|full[- ]time|permanent/.test(lower)) signals.push("Engagement type");

  const score = Math.min(95, 26 + signals.length * 12 + (jdText.length >= 400 ? 8 : 0));
  const label = score >= 80 ? "High" : score >= 58 ? "Medium" : "Low";
  return {
    hasJd: true,
    score,
    label,
    signals,
    summary: "Confirm these extracted details before routing the job. You can edit every field below."
  };
}

// Whole-name aliases are pinned to a visible client ID. A stale alias must
// never fall through to creating a client or selecting a namesake.
function resolveClientName(name, selected = null) {
  const key = value => String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const requested = key(name);
  if (!requested) return null;
  const aliases = ui.clientAliases.filter(link => key(link?.alias) === requested);
  if (!aliases.length && selected) return selected;
  const matches = state.clients.filter(client => aliases.length
    ? client.id === aliases[0].clientId : key(client.name) === requested);
  if (!aliases.length && !matches.length) return null;
  if (aliases.length > 1 || matches.length !== 1) {
    return { error: "Could not identify a single client. Refresh the client list and try again." };
  }
  return matches[0];
}

function jobClientSelection(value) {
  const id = String(value || "").trim();
  const selected = findById(state.clients, id);
  return resolveClientName(selected?.name || id, selected) || { id };
}

function selectJobClient(selection) {
  if (!selection.error) ui.jobs.draft.clientId = selection.id;
  ui.jobs.draft.saveError = selection.error || "";
  if (ui.jobs.createStep === 3) renderSection();
}

function renderJobAssignmentStep(draft, { canCreateClient, canSetOrganizationVisibility }) {
  const shared = isSharedRequirement(draft);
  const assignableRecruiters = shared ? [] : getAssignableRecruitersForJob();
  const assignedRecruiterId = getDraftAssignedRecruiterId(draft);
  const readiness = getJobPublishReadiness(draft, assignedRecruiterId);

  return `
    <section class="panel jobs-assignment-panel">
      <p class="jobs-eyebrow">Step 3 · Route &amp; publish</p>
      <h3 class="jobs-block-title">${canApproveDraft(draft.original) ? escapeHtml(draft.title) : shared ? "Review and save the requirement" : "Review job ownership"}</h3>
      <p class="panel-subtitle">${shared ? "Management approval activates the requirement for all active recruiters." : "Choose the recruiter and visibility for this legacy job."}</p>
      <div class="job-form-grid">
        <div class="dialog-field">
          <div class="jobs-inline-head">
            <span>Client *</span>
            ${canCreateClient ? '<button class="jobs-link-btn" type="button" data-action="create-client-inline">Create New Client</button>' : ""}
          </div>
          <select data-action="job-client" ${draft.conflict || ui.jobs.pendingJob ? "disabled" : ""}>
            <option value="">Select client</option>
            ${state.clients.map((client) => `<option value="${escapeHtml(client.id)}" ${draft.clientId === client.id ? "selected" : ""}>${escapeHtml(client.name)}</option>`).join("")}
          </select>
        </div>
        ${shared ? '<p class="panel-subtitle">Access after approval · Recruitment team</p>' : `
        <label class="dialog-field">
          <span>Assigned recruiter *</span>
          <select data-action="job-assigned-recruiter">
            <option value="">Select recruiter</option>
            ${assignableRecruiters.map((user) => `<option value="${escapeHtml(user.id)}" ${assignedRecruiterId === String(user.id) ? "selected" : ""}>${escapeHtml(user.name)} · ${escapeHtml(user.role)}</option>`).join("")}
          </select>
          <small>The assigned recruiter is accountable for progressing this requirement.</small>
        </label>
        <label class="dialog-field">
          <span>Job visibility *</span>
          ${canSetOrganizationVisibility ? `
            <select data-action="job-visibility-scope">
              <option value="DIRECT_TEAM" ${draft.visibilityScope === "DIRECT_TEAM" ? "selected" : ""}>My direct recruiting team</option>
              <option value="ORGANIZATION" ${draft.visibilityScope === "ORGANIZATION" ? "selected" : ""}>Everyone in the organisation</option>
            </select>
            <small>Direct team includes recruiters who report to the manager who created this job.</small>
          ` : `<input value="My direct recruiting team" disabled /><small>Only TA Managers can share jobs with the whole organisation.</small>`}
        </label>
        `}
      </div>
    </section>
    ${canApproveDraft(draft.original) ? renderApprovalReview(draft, readiness) : renderJobPublishReadiness(readiness)}
  `;
}

function getAssignableRecruitersForJob() {
  const currentUser = getCurrentUser();
  const eligible = state.users.filter((user) =>
    normalizeUserStatus(user.status) === "Active" && ["Recruiter", "TA Manager"].includes(normalizeUserRole(user.role))
  );
  if (currentUser && !eligible.some((user) => String(user.id) === String(currentUser.id))) {
    eligible.unshift({ ...currentUser, status: "Active" });
  }
  return eligible.sort((left, right) => String(left.name || "").localeCompare(String(right.name || "")));
}

function getDraftAssignedRecruiterId(draft) {
  const currentUser = getCurrentUser();
  return String(draft?.assignedRecruiterId || currentUser?.id || "");
}

function getJobPublishReadiness(draft, assignedRecruiterId = getDraftAssignedRecruiterId(draft)) {
  const missing = [];
  if (!String(draft?.title || "").trim()) missing.push("Job title");
  if (!String(draft?.clientId || "").trim()) missing.push("Client");
  if (!isSharedRequirement(draft) && !String(assignedRecruiterId || "").trim()) missing.push("Recruiter owner");
  if (!(draft?.requiredSkills || []).length) missing.push("At least one required skill");
  if (!String(draft?.primaryTimeZone || "").trim()) missing.push("Primary time zone");
  if (normalizeWorkModeLabel(draft?.workMode) !== "Remote" && !(draft?.locations || []).length) missing.push("At least one location");
  const recommendations = !String(draft?.jdText || "").trim() ? ["Add a JD to improve matching and shortlist quality."] : [];
  return { ready: missing.length === 0, missing, recommendations };
}

function renderJobPublishReadiness(readiness) {
  return `
    <section class="panel job-publish-readiness ${readiness.ready ? "is-ready" : "has-gaps"}">
      <div>
        <p class="jobs-eyebrow">Publish readiness</p>
        <h3 class="jobs-block-title">${readiness.ready ? "Ready to publish" : "Complete these essentials before publishing"}</h3>
      </div>
      ${readiness.missing.length ? `<ul>${readiness.missing.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}
      ${readiness.recommendations.length ? `<p class="panel-subtitle">${escapeHtml(readiness.recommendations.join(" "))}</p>` : ""}
    </section>
  `;
}

function renderJobCreateFooter(step, draft) {
  if (step === 1) {
    return `<section class="jobs-footer-actions"><button class="tool-btn" type="button" data-action="cancel-job-edit">Cancel</button><div class="jobs-footer-right"><button class="tool-btn" type="button" data-action="job-create-manual">Continue manually</button><button class="tool-btn jobs-publish-btn" type="button" data-action="job-create-next" data-step="1">Review extracted details</button></div></section>`;
  }
  if (step === 2) {
    return `<section class="jobs-footer-actions"><button class="tool-btn" type="button" data-action="job-create-back">Back</button><div class="jobs-footer-right"><button class="tool-btn jobs-publish-btn" type="button" data-action="job-create-next" data-step="2">Review requirement</button></div></section>`;
  }
  const approval = canApproveDraft(draft.original);
  const busy = ui.jobs.isSaving || Boolean(draft.id && ui.jobs.pendingJob === draft.id);
  return `${draft.saveError ? `<p class="job-save-error" role="alert">${escapeHtml(draft.saveError)}</p>` : ""}
    <section class="jobs-footer-actions"><button class="tool-btn" type="button" data-action="job-create-back" ${busy ? "disabled" : ""}>Back</button>
    <button class="tool-btn ${approval ? "" : "jobs-publish-btn"}" type="button" data-action="save-job-draft" ${busy || draft.conflict ? "disabled" : ""}>${busy ? "Saving…" : approval ? "Save draft" : draft.id ? "Save changes" : "Save for management review"}</button></section>`;
}

function renderAiMatchSection() {
  const prompt = String(ui.aiMatch.prompt || "");
  const jdText = String(ui.aiMatch.jdText || "");
  const keywordText = String(ui.aiMatch.keywordText || "");
  const response = ui.aiMatch.lastResponse;
  const results = Array.isArray(response?.results) ? response.results : [];
  const history = Array.isArray(ui.aiMatch.chatHistory) ? ui.aiMatch.chatHistory.slice(-20) : [];

  return `
    <section class="panel">
      <h2 class="panel-title">MY LLM</h2>
      <p class="panel-subtitle">
        Recruitment Copilot with tool access across ATS data. Just paste the JD below and run AI Match.
      </p>
      <div class="ai-match-controls ai-match-mini-form">
        <label class="dialog-field">
          <span class="panel-subtitle">Job Description</span>
          <textarea id="aiMatchJdInput" rows="8" placeholder="Paste full job description here...">${escapeHtml(jdText)}</textarea>
        </label>
        <label class="dialog-field">
          <span class="panel-subtitle">Keywords (Optional)</span>
          <input id="aiMatchKeywordsInput" type="text" value="${escapeHtml(keywordText)}" placeholder="e.g. node.js, react, aws" />
        </label>
      </div>
      <div class="candidate-panel-actions">
        <button class="tool-btn primary" type="button" data-action="run-ai-match-mini" ${ui.aiMatch.isLoading ? "disabled" : ""}>
          ${ui.aiMatch.isLoading ? "Matching..." : "Run AI Match from JD"}
        </button>
      </div>
      <p class="panel-subtitle">Tip: Paste JD and click run. Keywords are optional.</p>
    </section>

    <section class="panel">
      <h2 class="panel-title">Advanced Prompt (Optional)</h2>
      <p class="panel-subtitle">Use free-form prompt only for custom instructions.</p>
      <div class="ai-match-controls">
        <label class="dialog-field">
          <span class="panel-subtitle">Prompt</span>
          <textarea id="myLlmPrompt" rows="6" placeholder="e.g. Find backend candidates with Node.js, 5+ years, Bangalore">${escapeHtml(
            prompt
          )}</textarea>
        </label>
      </div>
      <div class="candidate-panel-actions">
        <button class="tool-btn primary" type="button" data-action="run-my-llm" ${ui.aiMatch.isLoading ? "disabled" : ""}>
          ${ui.aiMatch.isLoading ? "Thinking..." : "Run MY LLM"}
        </button>
      </div>
      <p class="panel-subtitle">Tip: Press Ctrl/Cmd + Enter to run.</p>
    </section>

    <section class="panel">
      <h2 class="panel-title">Chat</h2>
      <div class="myllm-chat-list">
        ${
          history.length
            ? history.map((item) => renderMyLlmChatMessage(item)).join("")
            : `<p class="empty">No chat history yet.</p>`
        }
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">AI Response</h2>
      <p>${escapeHtml(String(response?.explanation || "No response yet. Enter a prompt above to start."))}</p>
      ${
        response?.toolCalls?.length
          ? `<p class="panel-subtitle">Tools used: ${escapeHtml(response.toolCalls.join(", "))}</p>`
          : ""
      }
      ${
        ui.aiMatch.lastInteractionId
          ? `
            <div class="table-actions">
              <button class="tool-btn" type="button" data-action="myllm-feedback" data-helpful="true">Helpful</button>
              <button class="tool-btn" type="button" data-action="myllm-feedback" data-helpful="false">Needs Improvement</button>
            </div>
          `
          : ""
      }
    </section>

    <section class="panel">
      <h2 class="panel-title">Results</h2>
      <div class="myllm-card-grid">
        ${results.length ? results.map((item) => renderMyLlmResultCard(item)).join("") : `<p class="empty">No results available.</p>`}
      </div>
    </section>
  `;
}

function renderMyLlmChatMessage(item) {
  const role = String(item?.role || "assistant");
  const content = String(item?.content || "");
  const toolCalls = Array.isArray(item?.toolCalls) ? item.toolCalls : [];

  return `
    <article class="myllm-chat-item ${role === "user" ? "is-user" : "is-assistant"}">
      <p class="myllm-chat-role">${role === "user" ? "You" : "MY LLM"}</p>
      <p class="myllm-chat-content">${escapeHtml(content || "-")}</p>
      ${toolCalls.length ? `<p class="panel-subtitle">Tools: ${escapeHtml(toolCalls.join(", "))}</p>` : ""}
    </article>
  `;
}

function renderMyLlmResultCard(item) {
  const result = item && typeof item === "object" ? item : { value: item };
  const candidateId = String(result.id || result.candidateId || "");
  const name = String(result.name || result.candidateName || result.fullName || "");
  const role = String(result.currentRole || result.role || "");
  const company = String(result.currentCompany || result.company || "");
  const location = String(result.location || "");
  const skills = Array.isArray(result.skills) ? result.skills.map((skill) => String(skill)).filter(Boolean) : [];
  const experience =
    result.experienceYears == null || result.experienceYears === ""
      ? ""
      : `${Number(result.experienceYears)} years`;
  const score = result.matchPercentage == null ? "" : `${Math.round(Number(result.matchPercentage))}% match`;
  const message = String(result.message || "");
  const question = String(result.question || "");
  const summary =
    String(result.shortProfileSummary || result.experienceOverview || result.profileSummary || result.explanation || result.value || "").trim();

  return `
    <article class="confidence-card">
      ${name ? `<p><strong>${escapeHtml(name)}</strong></p>` : ""}
      ${role || company ? `<p class="panel-subtitle">${escapeHtml([role, company].filter(Boolean).join(" @ "))}</p>` : ""}
      ${location ? `<p class="panel-subtitle">Location: ${escapeHtml(location)}</p>` : ""}
      ${experience ? `<p class="panel-subtitle">Experience: ${escapeHtml(experience)}</p>` : ""}
      ${score ? `<p class="panel-subtitle">${escapeHtml(score)}</p>` : ""}
      ${skills.length ? `<p class="confidence-row">Skills: ${escapeHtml(skills.join(", "))}</p>` : ""}
      ${question ? `<p class="confidence-row">${escapeHtml(question)}</p>` : ""}
      ${message ? `<p class="confidence-note">${escapeHtml(message)}</p>` : ""}
      ${summary ? `<p class="confidence-note">${escapeHtml(summary)}</p>` : ""}
      ${
        candidateId
          ? `<div class="table-actions"><button class="tool-btn" type="button" data-action="open-candidate-profile" data-candidate-id="${escapeHtml(
              candidateId
            )}">Open Full Profile</button></div>`
          : ""
      }
    </article>
  `;
}

function buildAiMatchMiniPrompt() {
  const jdText = String(ui.aiMatch.jdText || "").trim();
  const keywordText = String(ui.aiMatch.keywordText || "").trim();
  if (!jdText) return "";

  return keywordText
    ? `Match candidates to this job description.\n\nJob Description:\n${jdText}\n\nKeywords:\n${keywordText}`
    : `Match candidates to this job description.\n\nJob Description:\n${jdText}`;
}

async function submitAiMatchMiniForm() {
  if (ui.aiMatch.isLoading) return;
  const prompt = buildAiMatchMiniPrompt();
  if (!prompt) {
    alert("Please paste a job description first.");
    return;
  }

  const jobDescription = String(ui.aiMatch.jdText || "").trim();
  const keywords = String(ui.aiMatch.keywordText || "").trim();

  ui.aiMatch.isLoading = true;
  renderSection();

  try {
    if (!ui.api.connected) {
      throw new Error("Backend unavailable");
    }

    const response = await fetch(buildApiUrl(API_ROUTES.aiMatchScore), {
      method: "POST",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify({
        jobDescription,
        keywords: keywords || undefined,
        topK: 15
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) {
      throw new Error(payload?.error?.message || "AI Match scoring failed");
    }

    const explanation = String(payload.explanation || "AI Match scoring completed.");
    const results = Array.isArray(payload.results) ? payload.results : [];
    const timestamp = new Date().toISOString();

    ui.aiMatch.lastResponse = {
      explanation,
      results,
      toolCalls: ["matchCandidatesToJob"]
    };
    ui.aiMatch.currentMatches = hydrateAiMatchPlacements(results);
    ui.aiMatch.lastInteractionId = "";
    ui.aiMatch.chatHistory = [
      ...(Array.isArray(ui.aiMatch.chatHistory) ? ui.aiMatch.chatHistory : []),
      {
        role: "user",
        content: prompt,
        createdAt: timestamp
      },
      {
        role: "assistant",
        content: explanation,
        toolCalls: ["matchCandidatesToJob"],
        interactionId: "",
        createdAt: timestamp
      }
    ].slice(-40);
  } catch (_error) {
    ui.aiMatch.isLoading = false;
    renderSection();
    await submitMyLlmPrompt(prompt);
    return;
  }

  ui.aiMatch.isLoading = false;
  renderSection();
}

async function submitMyLlmPrompt(explicitPrompt) {
  const promptSource = explicitPrompt !== undefined ? explicitPrompt : ui.aiMatch.prompt;
  const prompt = String(promptSource || "").trim();
  if (!prompt || ui.aiMatch.isLoading) return;

  ui.aiMatch.chatHistory = [
    ...(Array.isArray(ui.aiMatch.chatHistory) ? ui.aiMatch.chatHistory : []),
    {
      role: "user",
      content: prompt,
      createdAt: new Date().toISOString()
    }
  ].slice(-40);
  if (explicitPrompt === undefined) {
    ui.aiMatch.prompt = "";
  }
  ui.aiMatch.isLoading = true;
  renderSection();

  try {
    if (!ui.api.connected) {
      throw new Error("Backend unavailable");
    }

    const response = await fetch(buildApiUrl(API_ROUTES.aiChat), {
      method: "POST",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify({
        prompt,
        conversationId: ui.aiMatch.conversationId || undefined
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) {
      throw new Error(payload?.error?.message || "MY LLM request failed");
    }

    ui.aiMatch.lastResponse = {
      explanation: String(payload.explanation || "Completed"),
      results: Array.isArray(payload.results) ? payload.results : [],
      toolCalls: Array.isArray(payload.toolCalls) ? payload.toolCalls.map((item) => String(item)) : []
    };
    ui.aiMatch.currentMatches = hydrateAiMatchPlacements(ui.aiMatch.lastResponse.results);
    ui.aiMatch.lastInteractionId = String(payload.interactionId || "");
    ui.aiMatch.conversationId = String(payload.conversationId || ui.aiMatch.conversationId || "");
    ui.aiMatch.chatHistory = [
      ...(Array.isArray(ui.aiMatch.chatHistory) ? ui.aiMatch.chatHistory : []),
      {
        role: "assistant",
        content: String(payload.explanation || "Completed"),
        toolCalls: Array.isArray(payload.toolCalls) ? payload.toolCalls.map((item) => String(item)) : [],
        interactionId: String(payload.interactionId || ""),
        createdAt: new Date().toISOString()
      }
    ].slice(-40);
  } catch (_error) {
    ui.aiMatch.lastResponse = await runLocalMyLlmFallback(prompt);
    ui.aiMatch.currentMatches = hydrateAiMatchPlacements(ui.aiMatch.lastResponse.results);
    ui.aiMatch.lastInteractionId = "";
    ui.aiMatch.chatHistory = [
      ...(Array.isArray(ui.aiMatch.chatHistory) ? ui.aiMatch.chatHistory : []),
      {
        role: "assistant",
        content: String(ui.aiMatch.lastResponse?.explanation || "Local fallback response"),
        toolCalls: Array.isArray(ui.aiMatch.lastResponse?.toolCalls) ? ui.aiMatch.lastResponse.toolCalls : [],
        interactionId: "",
        createdAt: new Date().toISOString()
      }
    ].slice(-40);
  } finally {
    ui.aiMatch.isLoading = false;
    renderSection();
  }
}

async function submitMyLlmFeedback(helpful) {
  const interactionId = String(ui.aiMatch.lastInteractionId || "");
  if (!interactionId) return;

  let correction = "";
  if (!helpful) {
    const text = prompt("What should MY LLM improve for this answer?");
    correction = String(text || "").trim();
  }

  if (!ui.api.connected) return;

  try {
    await fetch(buildApiUrl(API_ROUTES.aiFeedback), {
      method: "POST",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify({
        interactionId,
        helpful: Boolean(helpful),
        correction: correction || undefined
      })
    });
  } catch (_error) {
    // Silent feedback failure to avoid interrupting recruiter flow.
  }
}

async function runLocalMyLlmFallback(prompt) {
  const lower = String(prompt || "").toLowerCase();
  const hasJobSignal = /\b(job|jd|job description|requirement|requirements)\b/i.test(prompt);
  const hasSkillBlock = /\b(?:skills?|keywords?)\s*[:=-]/i.test(prompt);

  if ((lower.includes("match") && lower.includes("job")) || (hasJobSignal && hasSkillBlock)) {
    const analysis = analyzeJdInput(prompt, "");
    const matches = buildAiMatches(analysis).slice(0, 10);
    return {
      explanation: matches.length
        ? `Local fallback: ranked ${matches.length} candidates by JD signal matching.`
        : "Local fallback: no candidates matched the provided job context.",
      results: matches.map((item) => ({
        id: item.candidate.id,
        name: item.candidate.name,
        currentRole: getCandidateCurrentRole(item.candidate),
        location: item.candidate.location || "",
        experienceYears: item.candidate.experienceYears,
        skills: item.matchedSkills,
        matchPercentage: item.score,
        shortProfileSummary: item.explanation
      })),
      toolCalls: ["localMatchCandidatesToJob"]
    };
  }

  const searchIntent = parseLocalCandidateSearchIntent(prompt);
  const filtered = filteredCandidates()
    .filter((candidate) => {
      const candidateSkills = (candidate.skills || []).map((skill) => String(skill).toLowerCase());
      const candidateRole = String(getCandidateCurrentRole(candidate) || "").toLowerCase();
      const candidateLocation = String(candidate.location || "").toLowerCase();
      const candidateCompany = String(candidate.currentCompany || "").toLowerCase();
      const expYears = Number(candidate.experienceYears || 0);
      const haystack = `${candidate.name} ${candidate.email} ${candidate.phone} ${candidateRole} ${candidateLocation} ${candidateCompany} ${
        candidate.profileSummary || ""
      } ${candidateSkills.join(" ")}`.toLowerCase();

      if (searchIntent.skills.length) {
        const matchedSkillCount = searchIntent.skills.filter((skill) =>
          candidateSkills.some((candidateSkill) => candidateSkill.includes(skill) || skill.includes(candidateSkill))
        ).length;
        if (searchIntent.requireAllSkills ? matchedSkillCount < searchIntent.skills.length : matchedSkillCount === 0) return false;
      }
      if (searchIntent.role && !candidateRole.includes(searchIntent.role)) return false;
      if (searchIntent.location && !candidateLocation.includes(searchIntent.location)) return false;
      if (searchIntent.company && !candidateCompany.includes(searchIntent.company)) return false;
      if (searchIntent.minExperience != null && expYears < searchIntent.minExperience) return false;
      if (searchIntent.queryTerms.length) {
        const queryHits = searchIntent.queryTerms.filter((term) => haystack.includes(term)).length;
        if (queryHits === 0) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aSkills = (a.skills || []).map((skill) => String(skill).toLowerCase());
      const bSkills = (b.skills || []).map((skill) => String(skill).toLowerCase());
      const aHits = searchIntent.skills.filter((skill) =>
        aSkills.some((candidateSkill) => candidateSkill.includes(skill) || skill.includes(candidateSkill))
      ).length;
      const bHits = searchIntent.skills.filter((skill) =>
        bSkills.some((candidateSkill) => candidateSkill.includes(skill) || skill.includes(candidateSkill))
      ).length;
      if (bHits !== aHits) return bHits - aHits;
      return Number(b.experienceYears || 0) - Number(a.experienceYears || 0);
    })
    .slice(0, 12);

  return {
    explanation: filtered.length
      ? `Local fallback: found ${filtered.length} candidate(s) from current ATS data.`
      : "Local fallback: no candidates found for this request.",
    results: filtered.map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      currentRole: getCandidateCurrentRole(candidate),
      currentCompany: candidate.currentCompany,
      location: candidate.location,
      experienceYears: candidate.experienceYears,
      skills: candidate.skills,
      shortProfileSummary: candidate.profileSummary || candidate.source
    })),
    toolCalls: ["localSearchCandidates"]
  };
}

function parseLocalCandidateSearchIntent(prompt) {
  const text = String(prompt || "");
  const lower = text.toLowerCase();
  const keywordBlock = text.match(/\b(?:keywords?|skills?)\s*[:=-]\s*([^\n]+)/i);
  const explicitKeywords = keywordBlock
    ? keywordBlock[1]
        .split(/[|,;/]+/g)
        .map((item) => item.trim().toLowerCase())
        .filter((item) => item.length >= 2)
    : [];
  const freeformSkillBlock = text.match(/\bwith\s+([A-Za-z0-9+.#/\-&,\s]{3,120})/i);
  const freeformSkills = freeformSkillBlock
    ? freeformSkillBlock[1]
        .split(/[|,;/]+|\band\b/gi)
        .map((item) => item.trim().toLowerCase())
        .filter((item) => item.length >= 2 && item.length <= 40)
        .filter((item) => !/^\d/.test(item))
        .filter((item) => !/\b(year|years|yr|yrs|experience|exp|location|city|based)\b/.test(item))
        .filter((item) => !LOCAL_QUERY_STOP_WORDS.has(item))
    : [];
  const skills = uniqueStringsLocal([...extractCatalogSkills(text), ...freeformSkills]).map((item) => item.toLowerCase());
  const role = (ROLE_HINTS.find((item) => lower.includes(item.toLowerCase())) || "").toLowerCase();
  const location =
    INDIA_CITY_OPTIONS.find((city) => lower.includes(city.toLowerCase())) ||
    (lower.includes("remote") ? "remote" : "");
  const companyMatch = text.match(/\b(?:from|at|company)\s+([A-Za-z0-9&.\- ]{2,50})/i);
  const expMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years|year|yrs|yr)/i);
  const queryTerms = uniqueStringsLocal([
    ...text
      .toLowerCase()
      .replace(/[^a-z0-9+.#/\s-]/g, " ")
      .split(/\s+/g)
      .map((item) => item.trim())
      .filter((item) => item.length >= 3 && !LOCAL_QUERY_STOP_WORDS.has(item)),
    ...explicitKeywords
  ])
    .map((item) => item.toLowerCase())
    .slice(0, 10);

  return {
    skills: uniqueStringsLocal(skills),
    role,
    location: location.toLowerCase(),
    company: companyMatch ? companyMatch[1].trim().toLowerCase() : "",
    minExperience: expMatch ? Number(expMatch[1]) : null,
    requireAllSkills: /\b(all|must have|mandatory)\b/i.test(text),
    queryTerms
  };
}

function hydrateAiMatchPlacements(results) {
  const rows = Array.isArray(results) ? results : [];

  return rows
    .map((item) => {
      const result = item && typeof item === "object" ? item : {};
      const candidateId = String(result.id || result.candidateId || "").trim();
      if (!candidateId) return null;

      const existing = findById(state.candidates, candidateId);
      const candidate = existing
        ? existing
        : {
            id: candidateId,
            name: String(result.name || result.candidateName || result.fullName || "Unknown Candidate"),
            email: String(result.email || ""),
            phone: String(result.phone || ""),
            currentRole: String(result.currentRole || ""),
            currentCompany: String(result.currentCompany || ""),
            location: String(result.location || ""),
            education: String(result.education || ""),
            profileSummary: String(result.shortProfileSummary || result.profileSummary || ""),
            source: "AI Match",
            skills: Array.isArray(result.skills) ? result.skills.map(String) : [],
            keywords: [],
            experienceYears: parseNullableNumber(result.experienceYears),
            stage: "Identified",
            jobId: "",
            recruiter: "AI",
            createdAt: todayISO(),
            status: "ACTIVE",
            deletedAt: null
          };

      const score = Math.max(0, Math.min(100, Number(result.matchPercentage || 0)));
      const matchedTerms = Array.isArray(result.matchedTerms) ? result.matchedTerms.map(String) : [];
      const missingMustHaves = Array.isArray(result.missingMustHaves) ? result.missingMustHaves.map(String) : [];
      const matchedSkills = Array.isArray(result.matchedSkills)
        ? result.matchedSkills.map(String)
        : Array.isArray(result.skills)
          ? result.skills.map(String)
          : [];
      const confidenceLabel = String(result.confidenceLabel || (score >= 80 ? "High" : score >= 55 ? "Medium" : "Low"));
      const experienceGapYears = Number(result.experienceGapYears || 0);

      return {
        candidate,
        candidateId: candidate.id,
        score,
        confidenceLabel,
        matchedTerms,
        matchedSkills,
        matchedMustHaves: matchedSkills,
        missingMustHaves,
        experienceGapYears,
        explanation: String(result.confidenceExplanation || result.shortProfileSummary || result.profileSummary || ""),
        bestJobTitle: String(result.bestJobTitle || "General Fit"),
        scoreBreakdown:
          result.scoreBreakdown && typeof result.scoreBreakdown === "object"
            ? result.scoreBreakdown
            : {
                weights: { terms: 0.65, skills: 0.25, experience: 0.1 },
                normalized: { terms: 0, skills: 0, experience: 0 },
                weightedPoints: { terms: 0, skills: 0, experience: 0 }
              }
      };
    })
    .filter(Boolean);
}

function getPipelineBoardStage(candidate, asOf = getFinanceTodayISO()) {
  if (candidate?.stage !== "Onboarded") return String(candidate?.stage || "Identified");
  const placement = findPlacementForCandidate(candidate.id);
  const job = findById(state.jobs, placement?.jobId || candidate.jobId);
  const engagementType = getPlacementEngagementType(placement, job, candidate);
  if (engagementType === "FTE") return "FTE Onboarded";
  const endDate = engagementType === "Contractual" ? getPlacementFinanceEndDate(placement) : "";
  if (endDate && endDate < asOf) return "Contract Closed";
  return isContractBillingEnabled(placement, asOf) ? "Active Onboarded" : "Scheduled Onboarding";
}

function matchesPipelineBoardStage(candidate, stage) {
  if (stage === "all") return true;
  // Preserve the dashboard's existing Onboarded quick-filter: it deliberately
  // shows both active and closed deployments when invoked from elsewhere.
  if (stage === "Onboarded") return candidate?.stage === "Onboarded";
  return getPipelineBoardStage(candidate) === stage;
}

function renderPipelineSection() {
  const visibleCandidates = filteredCandidates();
  const recruiterOptions = getPipelineRecruiterOptions(visibleCandidates);
  const jobOptions = getPipelineJobOptions(visibleCandidates);
  const candidates = visibleCandidates
    .filter((item) => matchesPipelineBoardStage(item, ui.pipelineFilter))
    .filter((item) => (ui.pipelineRecruiterFilter === "all" ? true : getPipelineRecruiterKey(item) === ui.pipelineRecruiterFilter))
    .filter((item) => (ui.pipelineJobFilter === "all" ? true : getPipelineJobFilterValue(item) === ui.pipelineJobFilter))
    .sort(comparePipelineCandidates);
  const visibleStages = PIPELINE_BOARD_STAGES;
  const canWrite = canCurrentUserWriteRecords();
  const activeStageCount = new Set(candidates.map((item) => getPipelineBoardStage(item))).size;
  const submittedCount = candidates.filter((item) => ["Submitted", "Interview", "Offer"].includes(String(item.stage || ""))).length;

  const board = visibleStages
    .map((stage) => {
      const stageCandidates = candidates.filter((item) => getPipelineBoardStage(item) === stage);
      return `
        <section class="pipeline-col">
          <h3>${stage} (${stageCandidates.length})</h3>
          ${stageCandidates.length
            ? stageCandidates
                .map((item) => {
                  const job = findById(state.jobs, item.jobId);
                  const role = job?.title || getCandidateCurrentRole(item) || "Unassigned role";
                  const skills = Array.isArray(item.skills) ? item.skills.slice(0, 3) : [];
                  const placement = findPlacementForCandidate(item.id);
                  const displayedStage = getPipelineBoardStage(item);
                  const contractEndDate = displayedStage === "Contract Closed" ? getPlacementFinanceEndDate(placement) : "";
                  return `
                  <article class="pipeline-item">
                    <div class="pipeline-card-head">
                      <span class="pipeline-avatar" aria-hidden="true">${escapeHtml(initials(item.name))}</span>
                      <div><strong>${escapeHtml(item.name)}</strong><p class="meta">${escapeHtml(role)}</p></div>
                    </div>
                    <p class="meta">${item.experienceYears == null ? "Experience not set" : `${escapeHtml(String(item.experienceYears))} yrs`} · ${escapeHtml(item.location || "Location not set")}</p>
                    ${
                      skills.length
                        ? `<div class="pipeline-skill-row">${skills.map((skill) => `<span>${escapeHtml(skill)}</span>`).join("")}</div>`
                        : ""
                    }
                    <p class="meta">Recruiter: ${escapeHtml(getPipelineRecruiterName(item))}</p>
                    ${contractEndDate ? `<p class="meta">Contract ended: ${escapeHtml(contractEndDate)}</p>` : ""}
                    <select data-action="move-stage" data-candidate-id="${item.id}" ${canWrite ? "" : "disabled"}>
                      ${PIPELINE_STAGES.map((option) => `<option value="${option}" ${option === item.stage ? "selected" : ""}>${option}</option>`).join("")}
                    </select>
                  </article>
                `;
                })
                .join("")
            : `<p class="empty">No candidates</p>`}
        </section>
      `;
    })
    .join("");

  return `
    <section class="panel pipeline-workspace-panel">
      <div class="pipeline-workspace-head">
        <div>
          <p class="workspace-kicker">Hiring momentum</p>
          <h2 class="panel-title">Pipeline Board</h2>
          <p class="panel-subtitle">A focused view of candidate movement, ownership, and next decisions.</p>
        </div>
        <div class="pipeline-summary" aria-label="Pipeline summary"><span><strong>${candidates.length}</strong> candidates</span><span><strong>${submittedCount}</strong> in decision stages</span><span><strong>${activeStageCount}</strong> active stages</span></div>
      </div>
      <div class="pipeline-toolbar">
        <label class="pipeline-filter-field">
          <span>Stage</span>
          <select data-action="pipeline-filter" aria-label="Filter pipeline by stage">
          <option value="all" ${ui.pipelineFilter === "all" ? "selected" : ""}>All stages</option>
          ${PIPELINE_BOARD_STAGES.map((stage) => `<option value="${stage}" ${ui.pipelineFilter === stage ? "selected" : ""}>${stage}</option>`).join("")}
          </select>
        </label>
        <label class="pipeline-filter-field">
          <span>Recruiter</span>
          <select data-action="pipeline-recruiter-filter" aria-label="Filter pipeline by recruiter">
            <option value="all" ${ui.pipelineRecruiterFilter === "all" ? "selected" : ""}>All recruiters</option>
            ${recruiterOptions
              .map(
                (option) =>
                  `<option value="${escapeHtml(option.value)}" ${ui.pipelineRecruiterFilter === option.value ? "selected" : ""}>${escapeHtml(option.label)}</option>`
              )
              .join("")}
          </select>
        </label>
        <label class="pipeline-filter-field">
          <span>Job role</span>
          <select data-action="pipeline-job-filter" aria-label="Filter pipeline by job role">
            <option value="all" ${ui.pipelineJobFilter === "all" ? "selected" : ""}>All job roles</option>
            ${jobOptions
              .map(
                (option) =>
                  `<option value="${escapeHtml(option.value)}" ${ui.pipelineJobFilter === option.value ? "selected" : ""}>${escapeHtml(option.label)}</option>`
              )
              .join("")}
          </select>
        </label>
        <button class="tool-btn" type="button" data-action="clear-pipeline-filter">Clear filters</button>
        <span class="pipeline-filter-count" aria-live="polite">Showing ${candidates.length} of ${visibleCandidates.length} candidates</span>
        <div class="pipeline-scroll-controls" aria-label="Pipeline horizontal navigation">
          <button class="tool-btn" type="button" data-action="pipeline-scroll" data-direction="left" aria-label="Scroll pipeline left">← Left</button>
          <span>Drag, swipe, Shift + wheel, or use arrow keys</span>
          <button class="tool-btn" type="button" data-action="pipeline-scroll" data-direction="right" aria-label="Scroll pipeline right">Right →</button>
        </div>
      </div>
      <div class="pipeline-board" tabindex="0" role="region" aria-label="Pipeline stages. Scroll horizontally to view all stages.">${board}</div>
    </section>
  `;
}

function getPipelineRecruiterName(candidate) {
  return String(candidate?.recruiter || "").trim() || "Unassigned";
}

function getPipelineRecruiterKey(candidate) {
  return normalizePersonKey(getPipelineRecruiterName(candidate)) || "__unassigned__";
}

function getPipelineRecruiterOptions(candidates) {
  const options = new Map();
  candidates.forEach((candidate) => {
    const value = getPipelineRecruiterKey(candidate);
    if (!options.has(value)) options.set(value, getPipelineRecruiterName(candidate));
  });
  return [...options.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: "base" }));
}

function getPipelineJobFilterValue(candidate) {
  return String(candidate?.jobId || "").trim() || "__unassigned__";
}

function getPipelineJobRole(candidate) {
  const jobId = getPipelineJobFilterValue(candidate);
  if (jobId === "__unassigned__") return "Unassigned";
  return findById(state.jobs, jobId)?.title || jobId;
}

function getPipelineJobOptions(candidates) {
  const options = new Map();
  candidates.forEach((candidate) => {
    const value = getPipelineJobFilterValue(candidate);
    if (!options.has(value)) options.set(value, getPipelineJobRole(candidate));
  });
  return [...options.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((left, right) => left.label.localeCompare(right.label, undefined, { sensitivity: "base" }));
}

function comparePipelineCandidates(left, right) {
  return (
    getPipelineRecruiterName(left).localeCompare(getPipelineRecruiterName(right), undefined, { sensitivity: "base" }) ||
    getPipelineJobRole(left).localeCompare(getPipelineJobRole(right), undefined, { sensitivity: "base" }) ||
    String(left?.name || "").localeCompare(String(right?.name || ""), undefined, { sensitivity: "base" })
  );
}

function renderInterviewsSection() {
  const interviews = filteredInterviews();

  return `
    <section class="panel">
      <h2 class="panel-title">Interviews</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Job</th>
              <th>Round</th>
              <th>Scheduled</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${interviews.length
              ? interviews
                  .map((item) => {
                    const candidate = findById(state.candidates, item.candidateId);
                    const job = findById(state.jobs, item.jobId);
                    return `
                      <tr>
                        <td>${escapeHtml(candidate?.name || item.candidateId)}</td>
                        <td>${escapeHtml(job?.title || item.jobId)}</td>
                        <td>${escapeHtml(item.round)}</td>
                        <td>${escapeHtml(item.scheduledAt)}</td>
                        <td>${statusBadge(item.status)}</td>
                      </tr>
                    `;
                  })
                  .join("")
              : `<tr><td colspan="5" class="empty">No interviews found.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

async function loadMissingCVs() {
  if (!ui.driveBackup || !ui.api.connected || !auth.token) return;
  const queue = ui.missingCVs ||= { rows: null, error: "", message: "" };
  if (queue.loading || queue.saving || queue.selection) return;
  const session = auth.token;
  queue.loading = true;
  queue.error = "";
  try {
    const response = await fetch(buildApiUrl("/api/candidates/missing-cvs"), {
      headers: getAuthHeaders({ Accept: "application/json" }),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success || !Array.isArray(data.candidates)) {
      throw new Error(data.error?.message || "Could not load the missing-CV list.");
    }
    if (auth.token === session && ui.missingCVs === queue) queue.rows = data.candidates;
  } catch (error) {
    queue.error = error.message;
  } finally {
    queue.loading = false;
    if (auth.token === session && ui.missingCVs === queue && ui.activeSection === "bulk-upload") renderSection();
  }
}

async function attachMissingCandidateCV() {
  const queue = ui.missingCVs;
  if (!queue?.selection || queue.saving || !auth.token || !ui.driveBackup) return;
  const { candidate, file } = queue.selection;
  const session = auth.token;
  queue.saving = true;
  queue.error = "";
  renderSection();
  try {
    const form = new FormData();
    form.append("resume", file, file.name);
    form.append("missingOnly", "true");
    const response = await fetch(buildApiUrl(API_ROUTES.candidateResume(candidate.id)), {
      method: "PUT", headers: getAuthHeaders(), body: form
    });
    const data = await response.json().catch(() => ({}));
    if (auth.token !== session || ui.missingCVs !== queue) return;
    if (!response.ok || !data.success || data.attachment?.id !== candidate.id) {
      if (response.status === 404 || response.status === 409) {
        queue.selection = null;
        queue.rows = queue.rows.filter(row => row.id !== candidate.id);
      }
      throw new Error(data.error?.message || "Could not attach the CV. Refresh your list and try again.");
    }
    queue.rows = queue.rows.filter(row => row.id !== candidate.id);
    queue.selection = null;
    queue.message = "CV attached to " + candidate.name + ". Google Drive backup queued." +
      (data.attachment.parsingStatus === "FAILED" ? " Automatic extraction could not read the CV." : "");
    await hydrateStateFromBackend({ background: true });
  } catch (error) {
    queue.error = error.message;
  } finally {
    queue.saving = false;
    if (auth.token === session && ui.missingCVs === queue && ui.activeSection === "bulk-upload") renderSection();
  }
}

function renderMissingCVQueue() {
  if (!ui.driveBackup || !ui.api.connected) return "";
  const queue = ui.missingCVs;
  const rows = queue?.rows;
  const selection = queue?.selection;
  return `<section class="cv-folder" aria-labelledby="missing-cv-title">
    <div class="intake-tools"><h3 id="missing-cv-title">My missing CVs${rows ? " (" + rows.length + ")" : ""}</h3>
      <button type="button" class="tool-btn" data-action="missing-cv-refresh" ${queue?.loading || queue?.saving || selection ? "disabled" : ""}>Refresh list</button></div>
    <p class="panel-subtitle">Choose a PDF or DOCX from your computer to attach to an existing profile.</p>
    ${queue?.error ? `<p role="alert">${escapeHtml(queue.error)}</p>` : ""}
    ${queue?.message ? `<p role="status">${escapeHtml(queue.message)}</p>` : ""}
    ${selection ? `<p>Attach <strong>${escapeHtml(selection.file.name)}</strong> to <strong>${escapeHtml(selection.candidate.name)}</strong>?</p>
      <div class="intake-tools">
        <button type="button" class="tool-btn primary" data-action="missing-cv-attach" ${queue.saving ? "disabled" : ""}>${queue.saving ? "Attaching…" : "Confirm attachment"}</button>
        <button type="button" class="tool-btn" data-action="missing-cv-cancel" ${queue.saving ? "disabled" : ""}>Cancel</button>
      </div>` : ""}
    ${rows?.length ? `<div class="missing-cv-list"><ul role="list">${rows.map(row => `<li>
        <div><strong>${escapeHtml(row.name || "Unnamed candidate")}</strong>
          <div class="panel-subtitle">${[row.currentRole, row.currentCompany, row.location].filter(Boolean).map(escapeHtml).join(" · ")}</div></div>
        <label class="tool-btn candidate-upload-label ${selection ? "disabled" : ""}">
          <input type="file" accept=".pdf,.docx" data-missing-cv-file="${escapeHtml(row.id)}"
            aria-label="Choose CV for ${escapeHtml(row.name || "candidate")}" ${selection ? "disabled" : ""} />Choose CV
        </label></li>`).join("")}</ul></div>` : `<p>${queue?.loading ? "Loading…" : rows ? "No profiles in your queue are missing a CV." : "Select Refresh list to try again."}</p>`}
    </section>`;
}

function previewRecruiterFolder(fileList) {
  const selected = Array.from(fileList || []);
  const files = [], skipped = [];
  for (const file of selected) {
    const relative = file.webkitRelativePath || file.name;
    const reason = relative.split("/").some(part=>part.startsWith(".") || part.startsWith("~$")) ? "Hidden or temporary file" :
      /\.(csv|xlsx?|xlsm)$/i.test(file.name) ? "Spreadsheet · reconcile separately" :
      !/\.(pdf|docx?)$/i.test(file.name) ? "Unsupported format" :
      !file.size || file.size > 10485760 ? "Empty or over 10 MB" : "";
    if (reason) skipped.push({name:file.name,reason});
    else files.push(file);
  }
  if (!selected.length || !auth.token || ui.cvFolder?.running) return;
  ui.cvFolder = {files, skipped, excluded:new Set(), offset:0, id:crypto.randomUUID(), user:auth.user?.id, message:""};
  renderSection();
}

async function repositoryAction(action) {
  if (!ui.driveCounts || !canCurrentUserAccessExecutiveFinance() || ui.repository?.busy) return;
  const view=ui.repository ||= {};
  const token=auth.token;
  if (action==="backup" && !view.plan?.fingerprint) return;
  view.busy=true;
  view.error="";
  renderSection();
  try {
    const response=await fetch(buildApiUrl("/api/bulk-upload/repository"),{method:"POST",headers:getAuthHeaders({"Content-Type":"application/json"}),
      body:JSON.stringify({action,fingerprint:view.plan?.fingerprint})});
    const result=await response.json();
    if (!response.ok || !result.success) throw Error(result.error?.message || "Preview again before backing up.");
    view.plan=result.plan;
    if(result.plan.queued && auth.token===token) await hydrateStateFromBackend({background:true});
  } catch (err) { view.error=err.message; view.plan=null; }
  finally { view.busy=false; if(auth.token===token && ui.activeSection==="bulk-upload") renderSection(); }
}

function renderRepositoryCounts(counts) {
  const view=ui.repository || {}, plan=view.plan;
  return `<div class="intake-tools"><strong>Drive backup</strong> ${counts.verified} verified · ${counts.pending} pending · ${counts.attention} awaiting retry
    <button class="tool-btn" data-action="repository-preview" ${view.busy?"disabled":""}>${view.busy?"Checking…":"Preview existing ATS CVs"}</button>
    ${plan ? `<p>${plan.versions} readable versions · ${plan.distinct} distinct files · ${plan.missing} profiles without CVs · ${plan.unreadable} unavailable files.
      ${plan.queued?"Backup queued. Existing profiles are unchanged.": "Only active, undeleted profiles are included."}</p>
      ${plan.distinct && !plan.queued ? '<button class="tool-btn" data-action="repository-backup" '+(view.busy?'disabled':'')+'>Back up these originals</button>' : ""}` : ""}
    ${view.error ? `<p role="alert">${escapeHtml(view.error)}</p>` : ""}</div>`;
}

function renderRecruiterFolder() {
  if (!ui.driveBackup) return "";
  const v = ui.cvFolder;
  const n = v ? v.files.length - v.excluded.size : 0;
  const counts = ui.driveCounts;
  return `<section class="cv-folder">
    <div class="intake-tools"><h3>Import older CVs</h3>
      <input type="file" id="recruiterFolder" webkitdirectory multiple hidden>
      <button class="tool-btn" data-action="folder-choose" ${v?.running ? "disabled" : ""}>Choose a folder</button></div>
    <p class="panel-subtitle">Choose your CV folder on this computer. Review the files before uploading. Spreadsheets stay separate.</p>
    ${counts ? renderRepositoryCounts(counts) : ""}
    ${v ? `<p>Uploading as <strong>${escapeHtml(auth.user?.name || "")}</strong> · ${n} selected · ${v.skipped.length} skipped · ${v.excluded.size} excluded</p>
    ${!v.batch ? `<details open><summary>Check the selection</summary><div class="folder-files">
      ${v.files.map((f,i)=>`<label><input type="checkbox" data-folder-file="${i}" ${v.excluded.has(i)?"":"checked"}> ${escapeHtml(f.webkitRelativePath || f.name)}</label>`).join("")}
      ${v.skipped.map(f=>`<small>${escapeHtml(f.name)} · ${f.reason}</small>`).join("")}</div></details>` : ""}
    <div class="intake-actions">
    ${!v.done ? `<button class="tool-btn primary" data-action="folder-start" ${!n || v.running || ui.bulkUpload.isProcessing?"disabled":""}>${v.running ? "Saving…" : v.batch ? "Resume upload" : "Upload selected CVs"}</button>` : ""}
    <button class="tool-btn" data-action="folder-clear" ${v.running?"disabled":""}>${v.done ? "Done" : "Cancel"}</button></div>
    ${v.results?.length ? `<details><summary>Upload results · ${v.results.filter(r=>r.status!=="Completed").length} exceptions</summary><div class="folder-files">${v.results.map(r=>`<small>${escapeHtml(r.fileName)} · ${escapeHtml(r.status)} · ${escapeHtml(r.message)}</small>`).join("")}</div></details>` : ""}
    <p role="status">${escapeHtml(v.message || "Only select CVs you are authorised to store. Nothing has been sent yet.")}</p>` : ""}
  </section>`;
}

async function recruiterFolderAction(action) {
  const v = ui.cvFolder;
  if (v?.running || !auth.token || (!ui.driveBackup)) return;
  if (action === "choose") return document.getElementById("recruiterFolder")?.click();
  if (action === "clear") { ui.cvFolder=null; return renderSection(); }
  if (action !== "start" || !v || v.done || v.user !== auth.user?.id || ui.bulkUpload.isProcessing) return;
  const session = auth.token;
  v.batch ||= v.files.filter((_,i)=>!v.excluded.has(i));
  if (!v.batch.length) return;
  v.running = true;
  const current=()=>v===ui.cvFolder && auth.token===session;
  const repaint=()=>{if(current() && ui.activeSection==="bulk-upload") renderSection();};
  try {
    while (current() && v.offset < v.batch.length) {
      v.message = v.offset+" of "+v.batch.length+" received. Keep this tab open.";
      repaint();
      const group=v.batch.slice(v.offset,v.offset+5);
      const payload=await requestBulkUploadBackend(group,{batch:v.id+"-"+v.offset,source:"historical"});
      if (!current()) return;
      if (payload.ids?.length !== group.length && payload.staged !== group.length) throw Error();
      if (Array.isArray(payload.results)) {
        v.results=[...(v.results || []), ...payload.results];
      }
      v.offset+=group.length;
    }
    if (!current()) return;
    v.done=true;
    v.message=v.offset+(v.offset===1?" original received. ":" originals received. ")+"Drive verification continues in the background. Check upload results for exceptions.";
    await hydrateStateFromBackend({background:true});
  } catch {
    v.message=v.offset+" files confirmed. Resume to retry the remaining files.";
  } finally {
    v.running=false;
    repaint();
  }
}

function renderBulkUploadSection() {
  const summary = state.bulkUpload;
  const results = Array.isArray(summary?.results) ? summary.results : [];
  const duplicates = Array.isArray(summary?.duplicates) ? summary.duplicates : [];
  const blockedDuplicates = Array.isArray(summary?.blockedDuplicates) ? summary.blockedDuplicates : [];
  const notes = Array.isArray(summary?.candidateNotes) ? summary.candidateNotes : [];

  return `
    <section class="panel">
      <h2 class="panel-title">Bulk Upload</h2>
      <p class="panel-subtitle">Preview Excel/CSV data before it is saved, or upload CV files for automatic extraction.</p>
      <div class="bulk-toolbar">
        <button class="tool-btn primary" type="button" data-action="open-bulk-spreadsheet-picker">Import Excel / CSV</button>
        <button class="tool-btn primary" type="button" data-action="open-bulk-cv-picker">Upload CV Files</button>
        <button class="tool-btn" type="button" data-action="open-bulk-csv-picker">Upload CSV</button>
        <button class="tool-btn" type="button" data-action="download-bulk-template">Download CSV Template</button>
        <button class="tool-btn" type="button" data-action="open-bulk-picker">Upload Mixed Files</button>
      </div>
      <p class="panel-subtitle">
        Parser mode: ${ui.api.connected ? "Backend Deep Parsing" : "Local Fallback Parser"}
        ${ui.bulkUpload.isProcessing || ui.bulkUpload.isPreviewing ? "<span class='bulk-processing-chip'>Processing upload...</span>" : ""}
      </p>
      <p class="panel-subtitle">AI-grade CV extraction is available when backend is connected and OPENAI key is configured.</p>
      <p class="panel-subtitle">${summary.lastRunAt ? `Last run: ${escapeHtml(formatDate(summary.lastRunAt))}` : "No uploads yet"}</p>
      <input id="bulkUploadInput" type="file" accept=".csv,.xlsx,.pdf,.doc,.docx" multiple hidden />
      <input id="bulkUploadCvInput" type="file" accept=".pdf,.doc,.docx" multiple hidden />
      <input id="bulkUploadCsvInput" type="file" accept=".csv" multiple hidden />
      <input id="bulkUploadSpreadsheetInput" type="file" accept=".csv,.xlsx" multiple hidden />
    </section>

    ${renderMissingCVQueue()}
    ${renderRecruiterFolder()}
    ${renderBulkImportPreview()}

    <section class="panel bulk-upload-layout">
      <div
        class="bulk-dropzone"
        data-dropzone="bulk-upload"
        data-action="open-bulk-picker"
        role="button"
        tabindex="0"
        aria-label="Drop CV, Excel, and CSV files here or click to upload"
      >
        <div class="bulk-drop-icon">+</div>
        <p class="bulk-drop-title">Drop files here or click to upload</p>
        <p class="bulk-drop-sub">Supported: PDF, DOC, DOCX, CSV, XLSX up to 10MB</p>
      </div>

      <aside class="bulk-side">
        <section class="panel compact">
          <h3 class="panel-subtitle">Upload Stats</h3>
          <div class="bulk-stats-grid">
            ${metricCard("Total Files", summary.totalFiles || 0)}
            ${metricCard("Pending", summary.pending || 0)}
            ${metricCard("Completed", summary.completed || 0)}
            ${metricCard("Failed", summary.failed || 0)}
            ${metricCard("Blocked Duplicates", Number(summary.blockedCount || 0))}
          </div>
        </section>

        <section class="panel compact">
          <h3 class="panel-subtitle">Tips</h3>
          <ul class="bulk-tips">
            <li>Max file size 10MB</li>
            <li>Supported PDF, DOC, DOCX, CSV, XLSX</li>
            <li>Avoid encrypted PDFs</li>
            <li>Clear text resumes work best</li>
          </ul>
        </section>
      </aside>
    </section>

    <section class="panel">
      <h2 class="panel-title">Recent Upload Results</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>File</th>
              <th>Type</th>
              <th>Status</th>
              <th>Candidates Added</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            ${
              results.length
                ? results
                    .slice(0, 30)
                    .map(
                      (item) =>
                        `<tr><td>${escapeHtml(item.fileName)}</td><td>${escapeHtml(item.kind)}</td><td>${statusBadge(item.status)}</td><td>${Number(item.added || 0)}</td><td>${escapeHtml(item.message || "-")}</td></tr>`
                    )
                    .join("")
                : `<tr><td colspan="5" class="empty">No upload activity yet.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Blocked Duplicate Uploads</h2>
      <p class="panel-subtitle">These candidates were not saved because their email address or phone number already exists in the database.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            ${
              blockedDuplicates.length
                ? blockedDuplicates
                    .slice(0, 40)
                    .map(
                      (candidate) =>
                        `<tr><td>${escapeHtml(candidate.name || "Unknown")}</td><td>${escapeHtml(candidate.email || "-")}</td><td>${escapeHtml(candidate.phone || "-")}</td><td>${escapeHtml(candidate.reason || "Blocked duplicate")}</td></tr>`
                    )
                    .join("")
                : `<tr><td colspan="4" class="empty">No duplicate uploads were blocked in recent runs.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Extracted Candidate Notes</h2>
      <p class="panel-subtitle">Auto-captured from uploaded CV and CSV files.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Contact</th>
              <th>Current Role</th>
              <th>Experience</th>
              <th>Skills</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            ${
              notes.length
                ? notes
                    .slice(0, 40)
                    .map(
                      (candidate) =>
                        `<tr>
                          <td>${escapeHtml(candidate.name || "Unknown")}</td>
                          <td>${escapeHtml(candidate.email || "-")}<br />${escapeHtml(candidate.phone || "-")}</td>
                          <td>${escapeHtml(getCandidateCurrentRole(candidate) || "-")}</td>
                          <td>${candidate.experienceYears == null ? "-" : `${candidate.experienceYears} yrs`}</td>
                          <td>${escapeHtml((candidate.skills || []).join(", ") || "-")}</td>
                          <td>${escapeHtml(candidate.profileSummary || candidate.source || "-")}</td>
                        </tr>`
                    )
                    .join("")
                : `<tr><td colspan="6" class="empty">No extracted candidate notes yet.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Duplicate Review</h2>
      <p class="panel-subtitle">Detected by email or phone across historical uploads.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Pending Candidate</th>
              <th>Detected Match</th>
              <th>Reason</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              duplicates.length
                ? duplicates
                    .map((group) => {
                      const pending = group.duplicateCandidate || {};
                      const matches = Array.isArray(group.matchedCandidates) ? group.matchedCandidates : [];

                      return matches
                        .map((match) => {
                          return `
                            <tr>
                              <td>
                                ${escapeHtml(pending.name || "Unknown")}<br />
                                <span class="panel-subtitle">${escapeHtml(pending.email || pending.phone || "No contact")}</span>
                              </td>
                              <td>
                                ${escapeHtml(match.name || "Unknown")}<br />
                                <span class="panel-subtitle">${escapeHtml(match.email || match.phone || "No contact")}</span>
                              </td>
                              <td>${escapeHtml(group.reason || "Potential duplicate")}</td>
                              <td>
                                <div class="table-actions">
                                  <button
                                    class="tool-btn"
                                    type="button"
                                    data-action="merge-duplicate"
                                    data-primary-id="${escapeHtml(match.id || "")}"
                                    data-duplicate-id="${escapeHtml(pending.id || "")}"
                                  >
                                    Merge
                                  </button>
                                  <button
                                    class="tool-btn"
                                    type="button"
                                    data-action="ignore-duplicate"
                                    data-duplicate-id="${escapeHtml(pending.id || "")}"
                                  >
                                    Ignore
                                  </button>
                                </div>
                              </td>
                            </tr>
                          `;
                        })
                        .join("");
                    })
                    .join("")
                : `<tr><td colspan="4" class="empty">No duplicate candidates pending review.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderBulkImportPreview() {
  const preview = ui.bulkUpload.preview;
  if (!preview) return "";
  const candidates = Array.isArray(preview.previewCandidates) ? preview.previewCandidates : [];
  const duplicates = Array.isArray(preview.blockedDuplicates) ? preview.blockedDuplicates : [];
  const summary = preview.summary || {};
  return `
    <section class="panel import-preview-panel">
      <div class="candidate-list-head">
        <div><p class="panel-kicker">Safe import preview</p><h2 class="panel-title">Review before saving</h2><p class="panel-subtitle">Recognized columns are mapped to ATS fields. Nothing below has been written to the database yet.</p></div>
        <div class="table-actions"><button class="tool-btn" type="button" data-action="cancel-bulk-import">Cancel</button><button class="tool-btn primary" type="button" data-action="confirm-bulk-import" ${candidates.length ? "" : "disabled"}>Import ${candidates.length} candidate(s)</button></div>
      </div>
      <div class="metrics-grid">
        ${metricCard("Files checked", Number(summary.totalFiles || 0))}
        ${metricCard("Ready to add", candidates.length)}
        ${metricCard("Duplicates blocked", Number(summary.duplicateCandidates || duplicates.length))}
        ${metricCard("Errors", Number(summary.failed || 0))}
      </div>
      <div class="table-wrap">
        <table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Experience</th><th>Location</th><th>Skills</th></tr></thead>
        <tbody>${candidates.length ? candidates.slice(0, 50).map((candidate) => `<tr><td>${escapeHtml(candidate.name || "-")}</td><td>${escapeHtml(candidate.email || "-")}</td><td>${escapeHtml(candidate.phone || "-")}</td><td>${escapeHtml(candidate.currentRole || "-")}</td><td>${candidate.experienceYears ?? "-"}</td><td>${escapeHtml(candidate.location || "-")}</td><td>${escapeHtml((candidate.skills || []).join(", ") || "-")}</td></tr>`).join("") : `<tr><td colspan="7" class="empty">No new rows are ready to import.</td></tr>`}</tbody></table>
      </div>
      ${duplicates.length ? `<details><summary>${duplicates.length} duplicate row(s) will stay unchanged</summary><ul class="bulk-tips">${duplicates.slice(0, 20).map((item) => `<li>${escapeHtml(item.name || "Unknown")}: ${escapeHtml(item.reason || "Existing email or phone")}</li>`).join("")}</ul></details>` : ""}
    </section>`;
}

function renderUsersSection() {
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const users = filteredUsers();
  const activeUsers = users.filter((item) => normalizeUserStatus(item.status) === "Active").length;
  const inactiveUsers = users.filter((item) => normalizeUserStatus(item.status) === "Inactive").length;
  const archivedUsers = users.filter((item) => normalizeUserStatus(item.status) === "Archived").length;
  const recruiters = users.filter((item) => item.role === "Recruiter").length;
  const admins = users.filter((item) => USER_CREATOR_ROLES.has(item.role)).length;
  const canManageUsers = canCurrentUserManageUsers();
  const currentUser = getCurrentUser();
  const selectedUser = findById(state.users, ui.users.selectedId);

  return `
    <section class="panel">
      <div class="metrics-grid">
        ${metricCard("Total Users", users.length)}
        ${metricCard("Active Users", activeUsers)}
        ${metricCard("Inactive", inactiveUsers)}
        ${metricCard("Archived", archivedUsers)}
        ${metricCard("Recruiters", recruiters)}
        ${metricCard("Founder Access", admins)}
      </div>
    </section>

    ${canManageUsers ? renderTeamVisibilityHealth() : ""}

    <section class="panel">
      <div class="section-head-row">
        <div>
          <h2 class="panel-title">Team Users</h2>
          <p class="panel-subtitle">${
            canManageUsers
              ? "Create accounts, edit access, reset passwords, and archive users without losing audit history."
              : "Only CEO and Managing Director can create users or change user access."
          }</p>
        </div>
        <div class="access-chip">Current access: ${escapeHtml(currentUser ? currentUser.role : "None")}</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Contact</th>
              <th>Role</th>
              <th>Team</th>
              <th>Manager</th>
              <th>Monthly Candidate Target</th>
              ${canViewFinance ? "<th>Monthly Revenue Target</th>" : ""}
              <th>Status</th>
              <th>Password</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${users.length
              ? users
                  .map((user) => {
                    const isSelected = user.id === ui.users.selectedId;
                    const status = normalizeUserStatus(user.status);
                    const phone = String(user.phone || "").trim();
                    const environmentManaged = isEnvironmentManagedUser(user);
                    return `
                      <tr class="${isSelected ? "is-selected-row" : ""}">
                        <td>${escapeHtml(user.name)}</td>
                        <td>${escapeHtml(user.email)}${phone ? `<br />${escapeHtml(phone)}` : ""}</td>
                        <td>${statusBadge(user.role)}</td>
                        <td>${escapeHtml(user.team || "Unassigned")}</td>
                        <td>${renderUserManagerCell(user)}</td>
                        <td>${Number(user.monthlyTarget || 0) || "-"}</td>
                        ${canViewFinance ? `<td>${formatCurrency(user.revenueTarget || 0)}</td>` : ""}
                        <td>${statusBadge(status)}</td>
                        <td>${environmentManaged ? "Server managed" : user.passwordConfigured ? `Set<br /><span class="muted-small">${escapeHtml(formatShortDate(user.passwordSetAt || user.updatedAt || ""))}</span>` : "Not set"}</td>
                        <td>${escapeHtml(user.createdAt)}</td>
                        <td>
                          <div class="table-actions">
                            <button class="tool-btn" type="button" data-action="open-user-editor" data-user-id="${user.id}" ${
                              !canManageUsers || environmentManaged ? "disabled" : ""
                            }>
                              Manage
                            </button>
                            <button class="tool-btn" type="button" data-action="toggle-user-status" data-user-id="${user.id}" ${
                              !canManageUsers || environmentManaged || status === "Archived" ? "disabled" : ""
                            }>
                              ${status === "Active" ? "Deactivate" : "Activate"}
                            </button>
                            <button class="tool-btn danger" type="button" data-action="delete-user" data-user-id="${user.id}" ${
                              status === "Archived" || !canManageUsers || environmentManaged ? "disabled" : ""
                            }>
                              Archive
                            </button>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join("")
              : `<tr><td colspan="${canViewFinance ? 11 : 10}" class="empty">No users found. Click Add User to create a login account.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>

    ${canManageUsers ? renderUserManagementPanel(selectedUser) : ""}
  `;
}

function renderTeamVisibilityHealth() {
  const health = getTeamVisibilityHealth();
  const hasIssues = health.needsSetup.length > 0;

  return `
    <section class="panel team-visibility-health ${hasIssues ? "has-issues" : "is-ready"}">
      <div class="section-head-row">
        <div>
          <p class="panel-kicker">Job visibility health</p>
          <h2 class="panel-title">Direct-team access is ${hasIssues ? "incomplete" : "ready"}</h2>
          <p class="panel-subtitle">Recruiters can see a direct-team job only when they report to the manager who owns it. Organisation-wide jobs remain visible to everyone.</p>
        </div>
        <div class="access-chip">${health.ready.length}/${health.recruiters.length} recruiters ready</div>
      </div>
      <div class="metrics-grid">
        ${metricCard("Recruiters", health.recruiters.length)}
        ${metricCard("Ready for manager jobs", health.ready.length)}
        ${metricCard("Needs reporting setup", health.needsSetup.length)}
        ${metricCard("Direct-team jobs reachable", health.reachableJobCount)}
      </div>
      ${hasIssues ? `
        <div class="team-visibility-issue-list">
          <p><strong>Action needed:</strong> assign each recruiter to an active CEO, Managing Director, Admin, or TA Manager account.</p>
          ${health.needsSetup.map(({ user, reason }) => `
            <div class="team-visibility-issue">
              <span><strong>${escapeHtml(user.name || user.email || "Recruiter")}</strong><small>${escapeHtml(reason)}</small></span>
              <button class="tool-btn" type="button" data-action="open-user-editor" data-user-id="${escapeHtml(user.id)}">Fix reporting line</button>
            </div>
          `).join("")}
        </div>
      ` : `<p class="team-visibility-success">All active recruiters have an account-based reporting line. Direct-team job access is ready to use.</p>`}
    </section>
  `;
}

function renderUserManagerCell(user) {
  const manager = getReportingManagerForUser(user);
  if (manager) return `${escapeHtml(manager.name)}<br /><span class="muted-small">${escapeHtml(manager.role)}</span>`;
  if (normalizeUserRole(user?.role) === "Recruiter") return `<span class="manager-missing">Needs reporting line</span>`;
  return escapeHtml(user?.manager || "-");
}

function getTeamVisibilityHealth() {
  const recruiters = state.users.filter((user) =>
    normalizeUserStatus(user.status) === "Active" && normalizeUserRole(user.role) === "Recruiter"
  );
  const ready = [];
  const needsSetup = [];

  recruiters.forEach((user) => {
    const manager = getReportingManagerForUser(user);
    if (manager) {
      ready.push({ user, manager, reachableJobs: getDirectTeamJobCountForManager(manager) });
      return;
    }

    const hasLegacyReference = Boolean(String(user.manager || user.managerEmail || "").trim());
    needsSetup.push({
      user,
      reason: hasLegacyReference
        ? "The saved manager name is not linked to an active manager account."
        : "No manager account is assigned."
    });
  });

  return {
    recruiters,
    ready,
    needsSetup,
    reachableJobCount: ready.reduce((total, item) => total + item.reachableJobs, 0)
  };
}

function getReportingManagerForUser(user) {
  const managerId = resolveManagerIdForUser(user);
  const manager = managerId ? findById(state.users, managerId) : null;
  return isEligibleReportingManager(manager, user?.id, user?.role) ? manager : null;
}

function getEligibleReportingManagers(excludedUserId = "", role = "") {
  return state.users
    .filter((user) => isEligibleReportingManager(user, excludedUserId, role))
    .sort((left, right) => String(left.name || "").localeCompare(String(right.name || "")));
}

function isEligibleReportingManager(user, excludedUserId = "", role = "") {
  if (!user || String(user.id || "") === String(excludedUserId || "")) return false;
  if (normalizeUserStatus(user.status) !== "Active") return false;
  if (role === "BD Executive") return ["CEO", "Managing Director", "BD Manager"].includes(user.role);
  if (role === "BD Manager") return ["CEO", "Managing Director"].includes(user.role);
  return ["CEO", "Managing Director", "Admin", "TA Manager"].includes(normalizeUserRole(user.role));
}

function getDirectTeamJobCountForManager(manager) {
  return state.jobs.filter((job) => normalizeJobVisibilityScope(job.visibilityScope) === "DIRECT_TEAM" && jobIsOwnedByUser(job, manager)).length;
}

function jobIsOwnedByUser(job, user) {
  const userIds = new Set([String(user?.id || "").trim()].filter(Boolean));
  const userAliases = new Set([user?.name, user?.email].map(normalizePersonKey).filter(Boolean));
  const ownerIds = [job?.ownerUserId, job?.createdByUserId].map((value) => String(value || "").trim()).filter(Boolean);
  const ownerAliases = [job?.owner, job?.createdBy, job?.createdByEmail].map(normalizePersonKey).filter(Boolean);
  return ownerIds.some((id) => userIds.has(id)) || ownerAliases.some((alias) => userAliases.has(alias));
}

function renderUserManagementPanel(user) {
  if (!user || !ui.users.editDraft) {
    return `
      <section class="panel">
        <h2 class="panel-title">User Management</h2>
        <p class="panel-subtitle">Select Manage on any user row to edit profile, role, targets, status, or reset password.</p>
      </section>
    `;
  }

  const draft = ui.users.editDraft;
  const isFounderUser = FOUNDER_ROLES.has(normalizeUserRole(user.role));
  const status = normalizeUserStatus(user.status);
  const canViewFinance = canCurrentUserAccessExecutiveFinance();

  return `
    <section class="panel user-management-panel">
      <div class="section-head-row">
        <div>
          <h2 class="panel-title">Manage User</h2>
          <p class="panel-subtitle">Editing ${escapeHtml(user.name)}. Founder accounts are protected so the workspace never loses CEO/MD access.</p>
        </div>
        <button class="tool-btn" type="button" data-action="close-user-editor">Close</button>
      </div>

      <div class="user-management-grid">
        <article class="user-edit-card">
          <h3>Profile & Access</h3>
          <div class="dialog-fields">
            ${userTextField("Full Name", "name", draft.name)}
            ${userTextField("Agodly Email", "email", draft.email, "email")}
            ${userTextField("Phone", "phone", draft.phone)}
            ${userSelectField("Role", "role", draft.role, USER_ROLE_OPTIONS)}
            ${userSelectField("Status", "status", draft.status, ["Active", "Inactive", "Archived"])}
            ${userTextField("Team", "team", draft.team)}
            ${userManagerSelectField(draft, user)}
            ${userTextField("Monthly Candidate Target", "monthlyTarget", draft.monthlyTarget, "number")}
            ${canViewFinance ? userTextField("Monthly Revenue Target (INR)", "revenueTarget", draft.revenueTarget, "number") : ""}
          </div>
          <div class="dialog-actions">
            <button class="tool-btn" type="button" data-action="close-user-editor">Cancel</button>
            <button class="tool-btn primary" type="button" data-action="save-user-profile">Save User</button>
          </div>
        </article>

        <article class="user-edit-card">
          <h3>Password Reset</h3>
          <p class="panel-subtitle">Set a temporary password and ask the user to change it after login.</p>
          <div class="dialog-field">
            <label for="userResetPassword">New Password</label>
            <input
              id="userResetPassword"
              type="password"
              minlength="8"
              autocomplete="new-password"
              placeholder="Minimum 8 characters"
              data-action="user-reset-password"
              value="${escapeHtml(ui.users.resetPassword)}"
            />
          </div>
          <div class="user-security-list">
            <p><strong>Email domain:</strong> ${isAgodlyCompanyEmail(user.email) ? "Valid @agodly.com" : "Needs @agodly.com"}</p>
            <p><strong>Password:</strong> ${isEnvironmentManagedUser(user) ? "Managed through server environment" : user.passwordConfigured ? "Password set" : "Password not set"}</p>
            <p><strong>Access status:</strong> ${escapeHtml(status)}</p>
            <p><strong>Founder protected:</strong> ${isFounderUser ? "Yes" : "No"}</p>
          </div>
          <div class="dialog-actions">
            <button class="tool-btn primary" type="button" data-action="reset-user-password">Reset Password</button>
          </div>
        </article>
      </div>
    </section>
  `;
}

function userTextField(label, field, value, type = "text") {
  return `
    <div class="dialog-field">
      <label for="user_${field}">${escapeHtml(label)}</label>
      <input id="user_${field}" type="${escapeHtml(type)}" data-action="user-profile-field" data-field="${escapeHtml(field)}" value="${escapeHtml(value ?? "")}" />
    </div>
  `;
}

function userSelectField(label, field, value, options) {
  return `
    <div class="dialog-field">
      <label for="user_${field}">${escapeHtml(label)}</label>
      <select id="user_${field}" data-action="user-profile-field" data-field="${escapeHtml(field)}">
        ${options.map((option) => `<option value="${escapeHtml(option)}" ${String(value) === option ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}
      </select>
    </div>
  `;
}

function userManagerSelectField(draft, editedUser) {
  return renderReportingManagerSelect({
    managerId: draft.managerId,
    role: draft.role,
    excludedUserId: editedUser.id,
    id: "user_managerId",
    action: "user-profile-field",
    requiredForRecruiter: normalizeUserRole(draft.role) === "Recruiter"
  });
}

function renderReportingManagerSelect({ role = "", managerId = "", excludedUserId = "", id, action = "", requiredForRecruiter = false }) {
  const eligibleManagers = getEligibleReportingManagers(excludedUserId, role);
  const selectedManagerId = String(managerId || "");
  return `
    <div class="dialog-field">
      <label for="${escapeHtml(id)}">Reports to${requiredForRecruiter ? " *" : ""}</label>
      <select id="${escapeHtml(id)}" ${action ? `data-action="${escapeHtml(action)}"` : ""} name="managerId" ${action ? 'data-field="managerId"' : ""}>
        <option value="">No manager assigned</option>
        ${eligibleManagers.map((manager) => `<option value="${escapeHtml(manager.id)}" ${selectedManagerId === String(manager.id) ? "selected" : ""}>${escapeHtml(manager.name)} · ${escapeHtml(manager.role)}</option>`).join("")}
      </select>
      <small>${requiredForRecruiter ? "Recruiters require a manager account to see direct-team jobs." : BD_ROLES.has(role) ? "This determines which BD manager can view the account pipeline." : "Choose the reporting manager. This controls direct-team job visibility."}</small>
    </div>
  `;
}

function getAnalyticsDate(value) {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  if (!text || Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function isAnalyticsDateInPeriod(value, bounds) {
  const date = getAnalyticsDate(value);
  return Boolean(date && date >= bounds.startDate && date <= bounds.endDate);
}

function getPerformanceRequirementSubmissions() {
  return (state.requirementSubmissions || []).map(submission => {
    const owner = findById(state.users, submission.submittedByUserId);
    const job = findById(state.jobs, submission.jobId);
    const candidate = submission.candidateId ? findById(state.candidates, submission.candidateId) : null;
    return {
      ...submission, owner, job, candidate, recruiter: owner?.name || submission.submittedByName,
      team: owner?.team || "Unassigned", clientId: String(job?.clientId || ""),
      stage: candidate ? getPipelineBoardStage(candidate) : "Submitted"
    };
  });
}

function getRecruitingCandidateEvents(candidate, interviews, placement, bounds, filters = {}) {
  const history = Array.isArray(candidate?.parsedData?.stageHistory) ? candidate.parsedData.stageHistory : [];
  const reached = (stage) => history.some((event) => event?.newStage === stage && (stage !== "Submitted" || !filters.sharedJobIds?.has(String(event.jobId || candidate.jobId || ""))) && (!filters.jobId || filters.jobId === "all" || String(event.jobId || "") === filters.jobId) && (!filters.clientId || filters.clientId === "all" || String(event.clientId || "") === filters.clientId) && isAnalyticsDateInPeriod(event.movementDate || event.timestamp, bounds));
  const placements = Array.isArray(placement) ? placement : placement ? [placement] : [];
  const starts = placements.map((item) => getPlacementRecognitionDate(item)).filter(Boolean);
  const joined = starts.length ? starts.some((start) => isAnalyticsDateInPeriod(start, bounds)) : reached("Onboarded");
  return {
    added: isAnalyticsDateInPeriod(candidate.createdAt, bounds),
    qualified: reached("Qualified"),
    submitted: reached("Submitted"),
    offers: reached("Offer"),
    joined,
    interviews: interviews.filter((interview) => String(interview.candidateId) === String(candidate.id) && isAnalyticsDateInPeriod(interview.scheduledAt, bounds)).length
  };
}

function getRecruitingAnalytics() {
  const filter = ui.performance;
  const bounds = getAnalyticsPeriodBounds(filter.period);
  const sharedJobIds = new Set(state.jobs.filter(isSharedRequirement).map(job => String(job.id)));
  const interviews = state.interviews.filter((interview) => (filter.jobId === "all" || String(interview.jobId || "") === filter.jobId) && (filter.clientId === "all" || String(findById(state.jobs, interview.jobId)?.clientId || "") === filter.clientId));
  const accessible = state.candidates.filter((candidate) => !isCandidateDeleted(candidate) && canCurrentUserAccessCandidate(candidate));
  const candidates = accessible.map((candidate) => {
    const placements = state.placements.filter((item) => String(item.candidateId) === String(candidate.id));
    const links = placements.length ? placements.map((placement) => { const job = findById(state.jobs, placement.jobId || candidate.jobId); return { placement, job, jobId: String(job?.id || placement.jobId || candidate.jobId || ""), clientId: String(placement.clientId || job?.clientId || "") }; }) : [{ placement: null, job: findById(state.jobs, candidate.jobId), jobId: String(candidate.jobId || ""), clientId: String(findById(state.jobs, candidate.jobId)?.clientId || "") }];
    const matchingLinks = links.filter((link) => (filter.clientId === "all" || link.clientId === filter.clientId) && (filter.jobId === "all" || link.jobId === filter.jobId));
    const link = matchingLinks[0] || links[0];
    const owner = state.users.find((user) => [user.name, user.email].some((value) => normalizePersonKey(value) === normalizePersonKey(candidate.recruiter)));
    return { candidate, placement: link.placement, job: link.job, links, matchesLink: matchingLinks.length > 0, owner, recruiter: String(owner?.name || candidate.recruiter || "Unassigned"), team: String(owner?.team || "Unassigned"), jobId: link.jobId, clientId: link.clientId, stage: getPipelineBoardStage(candidate), events: getRecruitingCandidateEvents(candidate, interviews, matchingLinks.map((item) => item.placement).filter(Boolean), bounds, { ...filter, sharedJobIds }) };
  });
  const scoped = candidates.filter((row) => (filter.team === "all" || row.team === filter.team) && (filter.recruiter === "all" || row.recruiter === filter.recruiter) && row.matchesLink && (filter.stage === "all" || row.stage === filter.stage) && (!ui.search || `${row.candidate.name} ${row.recruiter} ${row.team} ${row.job?.title || ""}`.toLowerCase().includes(ui.search)));
  const grouped = new Map();
  const groupFor = (row) => {
    const key = row.owner?.id || row.submittedByUserId || row.recruiter;
    const existing = grouped.get(key);
    if (existing) return existing;
    const item = { name: row.recruiter, team: row.team, monthlyTarget: row.owner ? normalizeMonthlyTarget(row.owner.monthlyTarget, row.owner.role) : 0, candidates: 0, qualified: 0, submitted: 0, interviews: 0, offers: 0, joined: 0, cohortJoined: 0, active: 0, revenue: 0, cost: 0, members: [], submissions: [] };
    grouped.set(key, item);
    return item;
  };
  scoped.forEach((row) => {
    const item = groupFor(row);
    const e = row.events;
    item.candidates += Number(e.added); item.qualified += Number(e.qualified); item.submitted += Number(e.submitted); item.interviews += e.interviews; item.offers += Number(e.offers); item.joined += Number(e.joined); item.cohortJoined += Number(e.added && e.joined);
    item.active += Number(!PIPELINE_INACTIVE_STAGES.has(row.candidate.stage));
    item.members.push(row);
  });
  const submissions = getPerformanceRequirementSubmissions();
  for (const row of submissions) {
    if (!isAnalyticsDateInPeriod(row.submittedAt, bounds) ||
        (filter.jobId !== "all" && row.jobId !== filter.jobId) ||
        (filter.clientId !== "all" && row.clientId !== filter.clientId) ||
        (filter.team !== "all" && row.team !== filter.team) ||
        (filter.recruiter !== "all" && row.recruiter !== filter.recruiter) ||
        (filter.stage !== "all" && row.stage !== filter.stage) ||
        (ui.search && !`${row.candidate?.name || ""} ${row.recruiter} ${row.team} ${row.job?.title || ""}`.toLowerCase().includes(ui.search))) continue;
    const item = groupFor(row);
    item.submitted += 1;
    item.submissions.push(row);
  }
  if (canCurrentUserAccessExecutiveFinance()) {
    const ids = new Set(scoped.map((row) => String(row.candidate.id)));
    buildFinanceLedger().filter((entry) => ids.has(entry.candidateId) && (filter.clientId === "all" || entry.clientId === filter.clientId) && (filter.jobId === "all" || entry.jobId === filter.jobId) && isFinanceEntryInPeriod(entry, filter.period)).forEach((entry) => {
      const row = scoped.find((item) => String(item.candidate.id) === entry.candidateId);
      const item = row && groupFor(row);
      if (item) { item.revenue += entry.revenue; item.cost += entry.cost; }
    });
  }
  const rows = [...grouped.values()].map((row) => ({ ...row, margin: row.revenue - row.cost, conversion: row.candidates ? Math.round(row.cohortJoined / row.candidates * 100) : null })).sort((a,b) => b.joined - a.joined || b.submitted - a.submitted || b.interviews - a.interviews || b.candidates - a.candidates || a.name.localeCompare(b.name));
  return { candidates, scoped, submissions, rows, bounds, periodLabel: getFinancePeriodLabel(filter.period) };
}

function renderRecruitingAnalyticsFilters(data) {
  const filter = ui.performance;
  const options = (items, selected) => [...new Set(items.filter(Boolean))].sort((a,b) => String(a).localeCompare(String(b))).map((item) => `<option value="${escapeHtml(item)}" ${String(item) === String(selected) ? "selected" : ""}>${escapeHtml(item)}</option>`).join("");
  const links = [...data.candidates.flatMap((row) => row.links), ...data.submissions];
  const jobs = [...new Map(links.filter((link) => link.jobId).map((link) => [link.jobId, link.job?.title || link.jobId])).entries()];
  const clients = [...new Map(links.filter((link) => link.clientId).map((link) => [link.clientId, findById(state.clients, link.clientId)?.name || link.clientId])).entries()];
  const current = getFinancePeriod(getFinanceTodayISO());
  const months = Array.from({ length: 36 }, (_, index) => getFinanceMonthKeyOffset(current.monthKey, -index));
  const quarters = [...new Map(months.map((month) => { const period = getFinancePeriod(`${month}-01`); return [period.quarterKey, period]; })).values()];
  const financialYears = [...new Set(months.map((month) => getFinancePeriod(`${month}-01`).financialYearStart))];
  const historicalPeriods = `<optgroup label="Financial year · Apr–Mar">${financialYears.map((year) => `<option value="fy:${year}" ${filter.period === `fy:${year}` ? "selected" : ""}>FY ${year}–${String(year + 1).slice(-2)}</option>`).join("")}</optgroup><optgroup label="Financial quarter">${quarters.map((period) => `<option value="${period.quarterKey}" ${filter.period === period.quarterKey ? "selected" : ""}>${escapeHtml(period.quarterLabel)}</option>`).join("")}</optgroup><optgroup label="Month">${months.map((month) => `<option value="fm:${month}" ${filter.period === `fm:${month}` ? "selected" : ""}>${escapeHtml(getFinanceMonthLabel(month))}</option>`).join("")}</optgroup>`;
  const idOptions = (items, selected) => items.sort((a,b) => a[1].localeCompare(b[1])).map(([id, label]) => `<option value="${escapeHtml(id)}" ${id === selected ? "selected" : ""}>${escapeHtml(label)}</option>`).join("");
  const chips = [data.periodLabel, filter.team === "all" ? "All teams" : filter.team, filter.recruiter === "all" ? "All recruiters" : filter.recruiter, filter.clientId === "all" ? "All clients" : clients.find(([id]) => id === filter.clientId)?.[1] || "Selected client", filter.jobId === "all" ? "All jobs" : jobs.find(([id]) => id === filter.jobId)?.[1] || "Selected job", filter.stage === "all" ? "All current stages" : filter.stage, ui.search ? `Search: ${ui.search}` : ""].filter(Boolean);
  return `<section class="panel finance-filter-panel"><div class="section-heading-row"><div><p class="panel-kicker">Recruiting analytics</p><h2 class="panel-title">Filters &amp; scope</h2><p class="panel-subtitle">Client and job select candidates by linked placements or jobs; stage and recruiter use current values. Historical stage events may not identify their job.</p></div><button class="tool-btn" type="button" data-action="clear-performance-filters">Reset filters</button></div><div class="finance-filters"><label><span>Period</span><select data-performance-filter="period"><option value="current-month" ${filter.period === "current-month" ? "selected" : ""}>Current month</option><option value="previous-month" ${filter.period === "previous-month" ? "selected" : ""}>Previous month</option><option value="current-quarter" ${filter.period === "current-quarter" ? "selected" : ""}>Current quarter</option><option value="previous-quarter" ${filter.period === "previous-quarter" ? "selected" : ""}>Previous quarter</option><option value="fytd" ${filter.period === "fytd" ? "selected" : ""}>FY to date</option><option value="all" ${filter.period === "all" ? "selected" : ""}>All time</option>${historicalPeriods}</select></label><label><span>Team</span><select data-performance-filter="team"><option value="all">All teams</option>${options([...data.candidates, ...data.submissions].map((row) => row.team), filter.team)}</select></label><label><span>Recruiter</span><select data-performance-filter="recruiter"><option value="all">All recruiters</option>${options([...data.candidates, ...data.submissions].map((row) => row.recruiter), filter.recruiter)}</select></label><label><span>Client</span><select data-performance-filter="clientId"><option value="all">All clients</option>${idOptions(clients, filter.clientId)}</select></label><label><span>Job</span><select data-performance-filter="jobId"><option value="all">All jobs</option>${idOptions(jobs, filter.jobId)}</select></label><label><span>Current stage</span><select data-performance-filter="stage"><option value="all">All stages</option>${options([...data.candidates, ...data.submissions].map((row) => row.stage), filter.stage)}</select></label></div><div class="analytics-filter-chips" aria-label="Selected recruiting filters">${chips.map((chip) => `<span>${escapeHtml(chip)}</span>`).join("")}</div></section>`;
}

function renderRecruitingAnalyticsSection(mode) {
  const data = getRecruitingAnalytics();
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const sum = (key) => data.rows.reduce((total, row) => total + row[key], 0);
  const cohortConversion = sum("candidates") ? `${Math.round(sum("cohortJoined") / sum("candidates") * 100)}%` : "No cohort data";
  const title = mode === "team" ? "Team performance" : mode === "leaderboard" ? "Recruiter leaderboard" : "Recruiter performance";
  const teams = new Map();
  data.rows.forEach((row) => { const team = teams.get(row.team) || { name: row.team, candidates: 0, submitted: 0, interviews: 0, offers: 0, joined: 0, cohortJoined: 0, revenue: 0, cost: 0, members: [], submissions: [] }; ["candidates", "submitted", "interviews", "offers", "joined", "cohortJoined", "revenue", "cost"].forEach((key) => { team[key] += row[key]; }); team.members.push(...row.members); team.submissions.push(...row.submissions); teams.set(row.team, team); });
  const displayRows = mode === "team" ? [...teams.values()].map((team) => ({ ...team, team: team.name, margin: team.revenue - team.cost, conversion: team.candidates ? Math.round(team.cohortJoined / team.candidates * 100) : null })).sort((a,b) => b.joined - a.joined || b.submitted - a.submitted || b.interviews - a.interviews || b.candidates - a.candidates || a.name.localeCompare(b.name)) : data.rows;
  const isOneMonth = getFinanceMonthKey(data.bounds.startDate) === getFinanceMonthKey(data.bounds.endDate);
  const targetColumns = mode !== "team";
  const breakdown = displayRows.map((row) => {
    const detail = row.members.filter((member) => member.events.added || member.events.submitted || member.events.interviews || member.events.offers || member.events.joined).map((member) => `<li>${escapeHtml(member.candidate.name)} · ${[member.events.added && "added", member.events.submitted && "submitted", member.events.interviews && `${member.events.interviews} interview(s)`, member.events.offers && "offer", member.events.joined && "joined"].filter(Boolean).join(" · ")}</li>`).join("");
    const submissions = row.submissions.map(submission => `<li>${escapeHtml(submission.candidate?.name || "Candidate outside your scope")} · submitted to ${escapeHtml(submission.job?.title || "shared requirement")}${mode === "team" ? " by " + escapeHtml(submission.recruiter) : ""}</li>`).join("");
    const target = row.monthlyTarget ? `${row.monthlyTarget}${isOneMonth ? ` · ${formatPercent(row.candidates / row.monthlyTarget * 100)}` : " · monthly reference"}` : "Not set";
    return `<tr><td><details><summary>${escapeHtml(row.name)}</summary><ul>${detail || submissions ? detail + submissions : "<li>No dated activity in this period.</li>"}</ul></details>${mode !== "team" ? `<span class="muted-cell">${escapeHtml(row.team)}</span>` : ""}</td><td>${row.candidates}</td><td>${row.submitted}</td><td>${row.interviews}</td><td>${row.offers}</td><td>${row.joined}</td><td>${row.conversion == null ? "No cohort data" : formatPercent(row.conversion)}</td>${targetColumns ? `<td>${escapeHtml(target)}</td>` : ""}${canViewFinance ? `<td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.margin)}</td>` : ""}</tr>`;
  }).join("");
  return `
    ${renderRecruitingAnalyticsFilters(data)}
    <section class="panel">
      <div class="section-heading-row"><div><h2 class="panel-title">${title}</h2><p class="panel-subtitle">${escapeHtml(data.periodLabel)} · ranked by joins, then submissions, interviews and candidates added. Shared submissions credit the recruiter who recorded them. Other candidate activity uses the current recruiter.</p></div></div>
      <div class="metrics-grid">${metricCard("Candidates added", sum("candidates"))}${metricCard("Candidates submitted", sum("submitted"))}${metricCard("Interview rounds scheduled", sum("interviews"))}${metricCard("Candidates offered", sum("offers"))}${metricCard("Candidates joined", sum("joined"))}${metricCard("Same-period cohort conversion", cohortConversion)}${canViewFinance ? metricCard("Recognised revenue", formatCurrency(sum("revenue"))) : ""}</div>
      <p class="panel-subtitle">Conversion = candidates added and joined within the selected period ÷ candidates added in that period. Legacy submissions and offers use recorded stage changes; interviews use scheduled dates; joins use saved placement dates or a recorded onboarding event when no placement date exists. When a job or client filter is selected, events without that recorded association are excluded. Missing historical events are not inferred. Monthly targets use the current saved target, not a historical snapshot.</p>
    </section>
    <section class="panel"><h2 class="panel-title">${mode === "team" ? "Team breakdown" : "Recruiter breakdown"}</h2>
      <div class="graph-grid">${horizontalChart("Joins", "Candidates joined in the selected period", displayRows.map((row) => ({ label: row.name, value: row.joined, meta: `${row.submitted} submitted` })))}${horizontalChart("Submissions", "Submission records and legacy submission stage changes", displayRows.map((row) => ({ label: row.name, value: row.submitted, meta: `${row.interviews} interview rounds` })))}</div>
      <div class="table-wrap"><table><thead><tr><th>${mode === "team" ? "Team" : "Recruiter"}</th><th>Added</th><th>Submitted</th><th>Interviews</th><th>Offers</th><th>Joined</th><th>Cohort conversion</th>${targetColumns ? "<th>Monthly target</th>" : ""}${canViewFinance ? "<th>Recognised revenue</th><th>Margin</th>" : ""}</tr></thead><tbody>${breakdown || `<tr><td colspan="${7 + Number(targetColumns) + (canViewFinance ? 2 : 0)}" class="empty">No recruiting activity matches these filters.</td></tr>`}</tbody></table></div>
    </section>
    ${mode === "team" ? `<section class="panel"><h2 class="panel-title">Access Categories</h2><div class="table-wrap"><table><thead><tr><th>Category</th><th>Users</th><th>Allowed Scope</th><th>Key Controls</th></tr></thead><tbody>${getAccessControlRows().map((row) => `<tr><td>${statusBadge(row.role)}</td><td>${row.count}</td><td>${escapeHtml(row.scope)}</td><td>${escapeHtml(row.controls)}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
  `;
}

function renderTeamDashboardSection() {
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const rows = getRecruiterPerformanceRows({ currentMonthOnly: true });
  const teams = getTeamPerformanceRows(rows);
  const activeUsers = state.users.filter((item) => item.status === "Active");
  const founderUsers = activeUsers.filter((item) => FOUNDER_ROLES.has(item.role));
  const totalSubmissions = rows.reduce((acc, item) => acc + item.submitted, 0);
  const totalInterviews = rows.reduce((acc, item) => acc + item.interviews, 0);
  const totalJoined = rows.reduce((acc, item) => acc + item.joined, 0);
  const totalRevenue = rows.reduce((acc, item) => acc + item.revenue, 0);
  const totalMargin = rows.reduce((acc, item) => acc + item.margin, 0);
  const avgConversion = average(rows.map((item) => item.conversion));
  const teamChartRows = teams.map((team) => ({
    label: team.team,
    value: team.candidates,
    meta: `${team.members} member(s), ${team.joined} joined`
  }));
  const revenueChartRows = teams.map((team) => ({
    label: team.team,
    value: team.revenue,
    meta: formatCurrency(team.revenue)
  }));
  const conversionChartRows = teams.map((team) => ({
    label: team.team,
    value: team.conversion,
    meta: formatPercent(team.conversion)
  }));

  return `
    <section class="panel">
      <div class="metrics-grid">
        ${metricCard("Active Users", activeUsers.length)}
        ${metricCard("Recruiting Members", rows.length)}
        ${metricCard("Submissions", totalSubmissions)}
        ${metricCard("Interviews", totalInterviews)}
        ${metricCard("Joined", totalJoined)}
        ${canViewFinance ? metricCard("Margin", formatCurrency(totalMargin)) : ""}
      </div>
    </section>

    <section class="panel founder-panel">
      <div>
        <p class="panel-kicker">Founder Access</p>
        <h2 class="panel-title">CEO and Managing Director have 100% workspace access</h2>
        <p class="panel-subtitle">Founder roles can view and manage recruiting, operations, finance, users, exports, deleted records, and all performance dashboards.</p>
      </div>
      <div class="founder-access-grid">
        ${donutMetric("Founder Users", founderUsers.length, activeUsers.length || 1, "blue")}
        ${donutMetric("Data Scope", 100, 100, "green", "100%")}
        ${donutMetric("Finance + Ops", 100, 100, "yellow", "Full")}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Team Command Center</h2>
      <p class="panel-subtitle">Graphical view of team workload and conversion quality${canViewFinance ? ", plus revenue contribution" : ""}</p>
      <div class="graph-grid">
        ${horizontalChart("Candidate Load", "Candidates owned by each team", teamChartRows)}
        ${canViewFinance ? horizontalChart("Revenue Impact", "Placement revenue by team", revenueChartRows, formatCurrency) : ""}
        ${horizontalChart("Conversion Quality", `Average recruiter conversion: ${formatPercent(avgConversion)}`, conversionChartRows, formatPercent, 100)}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Team Performance</h2>
      <p class="panel-subtitle">Current-month output across candidates, submissions, interviews, and joins${canViewFinance ? ", recognised revenue, and margin" : ""}</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Team</th>
              <th>Members</th>
              <th>Candidates</th>
              <th>Submitted</th>
              <th>Interviews</th>
              <th>Joined</th>
              <th>Conversion</th>
              ${canViewFinance ? "<th>Revenue</th><th>Margin</th>" : ""}
            </tr>
          </thead>
          <tbody>
            ${teams.length
              ? teams
                  .map(
                    (team) => `
                      <tr>
                        <td><strong>${escapeHtml(team.team)}</strong></td>
                        <td>${team.members}</td>
                        <td>${team.candidates}</td>
                        <td>${team.submitted}</td>
                        <td>${team.interviews}</td>
                        <td>${team.joined}</td>
                        <td>${formatPercent(team.conversion)}</td>
                        ${canViewFinance ? `<td>${formatCurrency(team.revenue)}</td><td>${formatCurrency(team.margin)}<br /><span class="muted-cell">${formatPercent(team.marginPercent)}</span></td>` : ""}
                      </tr>
                    `
                  )
                  .join("")
              : `<tr><td colspan="${canViewFinance ? 9 : 7}" class="empty">No team performance data available.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Access Categories</h2>
      <p class="panel-subtitle">Two-category access model for Agodly ATS production control</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Users</th>
              <th>Allowed Scope</th>
              <th>Key Controls</th>
            </tr>
          </thead>
          <tbody>
            ${getAccessControlRows()
              .map(
                (row) => `
                  <tr>
                    <td>${statusBadge(row.role)}</td>
                    <td>${row.count}</td>
                    <td>${escapeHtml(row.scope)}</td>
                    <td>${escapeHtml(row.controls)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Tracking Coverage</h2>
      <div class="insight-grid">
        <article class="insight-card"><p>Activity Events</p><strong>${state.activities.length}</strong></article>
        <article class="insight-card"><p>Latest Event</p><strong>${escapeHtml(formatShortDate(state.activities[0]?.timestamp || ""))}</strong></article>
        ${canViewFinance ? `<article class="insight-card"><p>Revenue Tracked</p><strong>${formatCurrency(totalRevenue)}</strong></article>` : ""}
      </div>
    </section>
  `;
}

function renderRecruiterPerformanceSection() {
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const rows = getRecruiterPerformanceRows({ currentMonthOnly: true });
  const ranked = rankRecruiterPerformanceRows(rows);
  const top = ranked[0];
  const atRisk = ranked.filter((item) => item.targetAttainment < 50 && item.monthlyTarget > 0).length;
  const avgConversion = average(rows.map((item) => item.conversion));
  const avgTarget = average(rows.filter((item) => item.monthlyTarget > 0).map((item) => item.targetAttainment));
  const topScoreRows = ranked.slice(0, 8).map((item) => ({
    label: item.name,
    value: item.score,
    meta: `${item.joined} joined, ${formatPercent(item.conversion)} conversion`
  }));
  const targetRows = ranked.slice(0, 8).map((item) => ({
    label: item.name,
    value: Math.min(item.targetAttainment, 100),
    meta: `${item.candidates}/${item.monthlyTarget || "-"} monthly target`
  }));
  const stageTotals = [
    { label: "Qualified", value: rows.reduce((acc, item) => acc + item.qualified, 0), meta: "Ready profiles" },
    { label: "Submitted", value: rows.reduce((acc, item) => acc + item.submitted, 0), meta: "Client submissions" },
    { label: "Interviews", value: rows.reduce((acc, item) => acc + item.interviews, 0), meta: "Scheduled rounds" },
    { label: "Offers", value: rows.reduce((acc, item) => acc + item.offers, 0), meta: "Offer stage" },
    { label: "Joined", value: rows.reduce((acc, item) => acc + item.joined, 0), meta: "Onboarded" }
  ];

  return `
    <section class="panel">
      <div class="metrics-grid">
        ${metricCard("Recruiters Tracked", rows.length)}
        ${metricCard("Top Performer", top ? top.name : "-")}
        ${metricCard("At Risk Targets", atRisk)}
        ${canViewFinance ? metricCard("Total Revenue", formatCurrency(rows.reduce((acc, item) => acc + item.revenue, 0))) : ""}
        ${canViewFinance ? metricCard("Total Margin", formatCurrency(rows.reduce((acc, item) => acc + item.margin, 0))) : ""}
        ${metricCard("Avg Conversion", formatPercent(avgConversion))}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Performance Snapshot</h2>
      <p class="panel-subtitle">Current-month recruiter score, candidate-target attainment, and funnel movement</p>
      <div class="graph-grid">
        ${horizontalChart("Score Leaderboard", "Weighted by candidates, submissions, interviews, and joins", topScoreRows)}
        ${horizontalChart("Monthly Target Attainment", `Average monthly target attainment: ${formatPercent(avgTarget)}`, targetRows, formatPercent, 100)}
        ${horizontalChart("Team Funnel Output", "Total movement across recruiter-owned candidates", stageTotals)}
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Recruiter Performance</h2>
      <p class="panel-subtitle">Current-month output, conversion, pipeline quality and target attainment by recruiter</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Recruiter</th>
              <th>Team</th>
              <th>Candidates</th>
              <th>Qualified</th>
              <th>Submitted</th>
              <th>Interviews</th>
              <th>Offers</th>
              <th>Joined</th>
              <th>Conversion</th>
              <th>Monthly Target</th>
              ${canViewFinance ? "<th>Monthly Revenue Target</th><th>Revenue</th><th>Margin</th>" : ""}
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            ${ranked.length
              ? ranked
                  .map(
                    (item, index) => `
                      <tr>
                        <td><span class="rank-pill">${index + 1}</span></td>
                        <td><strong>${escapeHtml(item.name)}</strong><br /><span class="muted-cell">${escapeHtml(item.role)}</span></td>
                        <td>${escapeHtml(item.team)}</td>
                        <td>${item.candidates}</td>
                        <td>${item.qualified}</td>
                        <td>${item.submitted}</td>
                        <td>${item.interviews}</td>
                        <td>${item.offers}</td>
                        <td>${item.joined}</td>
                        <td>${formatPercent(item.conversion)}</td>
                        <td>
                          <div class="target-cell">
                            <span>${item.candidates}/${item.monthlyTarget || "-"}</span>
                            ${progressBar(item.targetAttainment)}
                          </div>
                        </td>
                        ${canViewFinance ? `<td>${formatCurrency(item.revenueTarget)}</td><td>${formatCurrency(item.revenue)}</td><td>${formatCurrency(item.margin)}<br /><span class="muted-cell">${formatPercent(item.marginPercent)}</span></td>` : ""}
                        <td><strong>${item.score}</strong></td>
                      </tr>
                    `
                  )
                  .join("")
              : `<tr><td colspan="${canViewFinance ? 15 : 12}" class="empty">No recruiter performance data available.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function rankRecruiterPerformanceRows(rows) {
  return [...rows].sort(
    (a, b) =>
      b.score - a.score ||
      b.joined - a.joined ||
      b.submitted - a.submitted ||
      b.targetAttainment - a.targetAttainment ||
      String(a.name || "").localeCompare(String(b.name || ""))
  );
}

function getRecruiterPerformanceRows(options = {}) {
  const includeAll = Boolean(options.includeAll);
  const currentMonthOnly = Boolean(options.currentMonthOnly);
  const ignoreSearch = Boolean(options.ignoreSearch);
  const recruitingRoles = RECRUITING_ROLES;
  const inPerformancePeriod = (value) => currentMonthOnly ? isCurrentMonth(value) : inSelectedPeriod(value);
  const activeCandidates = state.candidates.filter((item) => !isCandidateDeleted(item) && inPerformancePeriod(item.createdAt));
  const periodInterviews = state.interviews.filter((item) => inPerformancePeriod(item.scheduledAt));
  const periodSubmissions = getPerformanceRequirementSubmissions().filter(row => inPerformancePeriod(row.submittedAt));
  const periodPlacements = state.placements.filter((item) => isPlacementLinkedToActiveCandidate(item) && inPerformancePeriod(getPlacementRecognitionDate(item)));
  const periodFinanceEntries = buildFinanceLedger().filter((entry) =>
    currentMonthOnly ? entry.monthKey === getFinanceCurrentMonthKey() : isFinanceEntryInPeriod(entry, ui.revenue.period)
  );
  const recruitingUsers = state.users.filter((user) => recruitingRoles.has(user.role));
  const usersByIdentity = new Map();
  const participants = new Map();

  recruitingUsers.forEach((user) => {
    [user.name, user.email].map(normalizePersonKey).filter(Boolean).forEach((key) => usersByIdentity.set(key, user));
  });

  const addParticipant = (identity, userHint = null) => {
    const identityKey = normalizePersonKey(identity);
    if (!identityKey && !userHint) return;
    const user = userHint || usersByIdentity.get(identityKey) || null;
    if (!user && ["bulk upload", "unassigned", "unknown user", "system"].includes(identityKey)) return;
    const canonicalIdentity = user?.id || normalizePersonKey(user?.email) || normalizePersonKey(user?.name) || identityKey;
    const participantKey = `recruiter:${canonicalIdentity}`;
    const participant = participants.get(participantKey) || {
      name: user?.name || String(identity || "Unassigned"),
      user: user || {},
      aliases: new Set()
    };

    [identity, user?.name, user?.email].map(normalizePersonKey).filter(Boolean).forEach((key) => participant.aliases.add(key));
    participants.set(participantKey, participant);
  };

  recruitingUsers.forEach((user) => addParticipant(user.name || user.email, user));
  activeCandidates.forEach((candidate) => addParticipant(candidate.recruiter));
  periodPlacements.forEach((placement) => addParticipant(placement.recruiter));
  periodFinanceEntries.forEach((entry) => addParticipant(entry.recruiter));
  periodSubmissions.forEach(row => addParticipant(row.recruiter, row.owner));

  return Array.from(participants.values())
    .map((participant) => {
      const user = participant.user || {};
      const name = participant.name;
      const candidates = activeCandidates.filter((candidate) => participant.aliases.has(normalizePersonKey(candidate.recruiter)));
      const candidateIds = new Set(candidates.map((candidate) => candidate.id));
      const interviews = periodInterviews.filter((interview) => candidateIds.has(interview.candidateId));
      const placements = periodPlacements.filter((placement) => participant.aliases.has(normalizePersonKey(placement.recruiter)));
      const joinedCandidateIds = new Set([
        ...candidates.filter((candidate) => candidate.stage === "Onboarded").map((candidate) => candidate.id),
        ...placements.map((placement) => placement.candidateId).filter(Boolean)
      ]);
      const qualified = candidates.filter((candidate) => candidateHasReachedStage(candidate, "Qualified")).length;
      const legacySubmissions = candidates.filter(candidate => {
        const submissions = getCandidateStageHistory(candidate).filter(event => event.newStage === "Submitted");
        if (submissions.length) return submissions.some(event => !isSharedRequirement(findById(state.jobs, event.jobId || candidate.jobId)));
        return !isSharedRequirement(findById(state.jobs, candidate.jobId)) && candidateHasReachedStage(candidate, "Submitted");
      }).length;
      const submitted = legacySubmissions + periodSubmissions.filter(row =>
        user.id ? row.submittedByUserId === user.id : !row.owner && row.recruiter === name).length;
      const offers = candidates.filter((candidate) => ["Offer", "Onboarded"].includes(candidate.stage)).length;
      const joined = joinedCandidateIds.size;
      const dropped = candidates.filter((candidate) => candidate.stage === "Dropped").length;
      const financeEntries = periodFinanceEntries.filter((entry) => participant.aliases.has(normalizePersonKey(entry.recruiter)));
      const revenue = financeEntries.reduce((acc, entry) => acc + entry.revenue, 0);
      const cost = financeEntries.reduce((acc, entry) => acc + entry.cost, 0);
      const margin = revenue - cost;
      const monthlyTarget = normalizeMonthlyTarget(user.monthlyTarget, user.role || "Recruiter");
      const revenueTarget = normalizeRevenueTarget(user.revenueTarget);
      const conversion = candidates.length ? Math.round((joined / candidates.length) * 100) : 0;
      const targetAttainment = monthlyTarget ? Math.round((candidates.length / monthlyTarget) * 100) : 0;
      const revenueAttainment = revenueTarget ? Math.round((revenue / revenueTarget) * 100) : 0;
      const marginPercent = revenue ? Math.round((margin / revenue) * 100) : 0;
      const score = Math.max(
        0,
        Math.round(
          candidates.length * 1.2 +
            qualified * 2 +
            submitted * 4 +
            interviews.length * 5 +
            offers * 9 +
            joined * 18 +
            revenue / 25000 -
            Math.max(0, -margin) / 25000 -
            dropped * 3
        )
      );

      return {
        userId: user.id || "",
        name,
        role: user.role || "Recruiter",
        team: user.team || "Unassigned",
        manager: user.manager || "-",
        monthlyTarget,
        revenueTarget,
        candidates: candidates.length,
        qualified,
        submitted,
        interviews: interviews.length,
        offers,
        joined,
        dropped,
        activePipeline: candidates.filter((candidate) => !PIPELINE_INACTIVE_STAGES.has(candidate.stage)).length,
        revenue,
        cost,
        margin,
        marginPercent,
        conversion,
        targetAttainment,
        revenueAttainment,
        score
      };
    })
    .filter((row) => includeAll || canCurrentUserManageTaRow(row))
    .filter((row) => ignoreSearch || matchesSearch(`${row.name} ${row.role} ${row.team} ${row.manager}`));
}

function getTeamPerformanceRows(recruiterRows) {
  const byTeam = new Map();

  recruiterRows.forEach((row) => {
    const teamName = row.team || "Unassigned";
    const current =
      byTeam.get(teamName) || {
        team: teamName,
        members: 0,
        candidates: 0,
        submitted: 0,
        interviews: 0,
        joined: 0,
        revenue: 0,
        cost: 0,
        margin: 0
      };

    current.members += 1;
    current.candidates += row.candidates;
    current.submitted += row.submitted;
    current.interviews += row.interviews;
    current.joined += row.joined;
    current.revenue += row.revenue;
    current.cost += row.cost;
    current.margin += row.margin;
    byTeam.set(teamName, current);
  });

  return Array.from(byTeam.values())
    .map((team) => ({
      ...team,
      conversion: team.candidates ? Math.round((team.joined / team.candidates) * 100) : 0,
      marginPercent: team.revenue ? Math.round((team.margin / team.revenue) * 100) : 0
    }))
    .sort((a, b) => b.revenue - a.revenue || b.joined - a.joined || b.submitted - a.submitted);
}

function getOnboardedRevenueRows(finance = getFinanceContext()) {
  return finance.placements
    .map((scope) => {
      const candidate = findById(state.candidates, scope.candidateId);
      if (!candidate || isCandidateDeleted(candidate) || candidate.stage !== "Onboarded" || !canCurrentUserAccessCandidate(candidate)) return null;
      const placement = state.placements.find((item) => String(item.id) === String(scope.placementId)) || null;
      const job = findById(state.jobs, placement?.jobId || candidate.jobId);
      const engagementType = getPlacementEngagementType(placement, job, candidate);
      const revenue = getPlacementRevenue(placement);
      const cost = calculatePlacementCost(placement);
      const margin = revenue - cost;
      const projectStartDate = String(placement?.projectStartDate || placement?.startDate || "");
      const projectEndDate = String(placement?.projectEndDate || placement?.endDate || "");
      const clientId = String(placement?.clientId || "");
      const client = findById(state.clients, clientId);

      return {
        candidateId: candidate.id,
        placementId: scope.placementId,
        multiplePlacements: state.placements.filter((item) => String(item.candidateId) === String(candidate.id)).length > 1,
        candidateName: candidate.name,
        recruiter: placement?.recruiter || candidate.recruiter || "Unassigned",
        jobId: placement?.jobId || candidate.jobId || "",
        jobTitle: job?.title || candidate.jobId || "Unassigned",
        clientId,
        clientName: client?.name || "",
        date: placement?.date || "",
        engagementType,
        projectStartDate,
        billableStartDate: String(placement?.billableStartDate || projectStartDate || ""),
        billingStatus: engagementType === "Contractual" ? getPlacementBillingStatusValue(placement) : "",
        billingEnabled: engagementType !== "Contractual" || isContractBillingEnabled(placement),
        projectEndDate,
        recognitionDate: getPlacementFinanceStartDate(placement, engagementType),
        contractStatus: engagementType === "Contractual" ? getFinanceContractStatus(placement, engagementType) : "Permanent",
        revenue,
        cost,
        margin,
        marginPercent: revenue ? Math.round((margin / revenue) * 100) : 0
      };
    }).filter(Boolean)
    .sort((a, b) => String(b.projectEndDate || b.projectStartDate || b.date).localeCompare(String(a.projectEndDate || a.projectStartDate || a.date)) || a.candidateName.localeCompare(b.candidateName));
}

function getContractualRevenueByTa(rows) {
  const grouped = new Map();
  rows.forEach((row) => {
    const recruiter = row.recruiter || "Unassigned";
    const current = grouped.get(recruiter) || { recruiter, activeProjects: 0, completedProjects: 0, revenue: 0, cost: 0, margin: 0 };
    current.activeProjects += row.contractStatus === "Active" ? 1 : 0;
    current.completedProjects += row.contractStatus === "Completed" ? 1 : 0;
    current.revenue += Number(row.revenue || 0);
    current.cost += Number(row.cost || 0);
    current.margin += Number(row.margin || 0);
    grouped.set(recruiter, current);
  });
  return Array.from(grouped.values())
    .map((row) => ({ ...row, marginPercent: row.revenue ? Math.round((row.margin / row.revenue) * 100) : 0 }))
    .sort((left, right) => right.revenue - left.revenue || left.recruiter.localeCompare(right.recruiter));
}

function findPlacementForCandidate(candidateId) {
  return state.placements.find((placement) => String(placement.candidateId) === String(candidateId));
}

function getPlacementEngagementType(placement, job, candidate) {
  const explicit = String(placement?.engagementType || "").trim().toLowerCase();
  if (explicit === "contractual") return "Contractual";
  if (explicit === "fte") return "FTE";
  const resolvedJob = job || findById(state.jobs, placement?.jobId || candidate?.jobId || "");
  if (normalizeJobType(resolvedJob?.jobType) !== "FTE") return "Contractual";
  return normalizeClosureType(candidate?.closureType) === "Contractual" ? "Contractual" : "FTE";
}

function getPlacementRecognitionDate(placement) {
  const candidate = findById(state.candidates, placement?.candidateId);
  const job = findById(state.jobs, placement?.jobId || candidate?.jobId);
  const engagementType = getPlacementEngagementType(placement, job, candidate);
  return getPlacementFinanceStartDate(placement, engagementType);
}

function getPlacementRevenue(placement) {
  return Number(placement?.revenue || 0);
}

function calculatePlacementCost(placement) {
  if (!placement) return 0;
  const explicitCost = Number(placement.cost || 0);
  if (Number.isFinite(explicitCost) && explicitCost > 0) return explicitCost;

  const revenue = getPlacementRevenue(placement);
  const explicitMargin = Number(placement.margin);
  if (Number.isFinite(explicitMargin)) return Math.max(0, revenue - explicitMargin);
  return 0;
}

function calculatePlacementMargin(placement) {
  if (!placement) return 0;
  const revenue = getPlacementRevenue(placement);
  const explicitMargin = Number(placement.margin);
  if (Number.isFinite(explicitMargin)) return explicitMargin;
  return revenue - calculatePlacementCost(placement);
}

function canCurrentUserManageTaRow(row) {
  if (canCurrentUserAccessFounderWorkspace()) return true;
  return canCurrentUserManageTaName(row?.name);
}

function canCurrentUserManageTaName(name) {
  const user = getCurrentUser();
  if (!user) return false;
  if (canUserAccessFounderWorkspace(user)) return true;

  const targetKey = normalizePersonKey(name);
  return Boolean(targetKey && (targetKey === normalizePersonKey(user.name) || targetKey === normalizePersonKey(user.email)));
}

function saveTaTargetRow(userId) {
  if (!canCurrentUserAccessExecutiveFinance()) {
    alert("Only the CEO and Managing Director can update revenue targets.");
    return;
  }
  const user = findById(state.users, userId);
  if (!user) return;

  const row = { userId: user.id, name: user.name };
  if (!canCurrentUserManageTaRow(row)) {
    alert("You can update only your own target. CEO and Managing Director can update all TA targets.");
    return;
  }

  const monthlyTargetInput = findDashboardInput("monthlyTarget", user.id);
  const revenueTargetInput = findDashboardInput("revenueTarget", user.id);
  const monthlyTarget = normalizeMonthlyTarget(monthlyTargetInput?.value, user.role);
  const revenueTarget = normalizeRevenueTarget(revenueTargetInput?.value);

  user.monthlyTarget = monthlyTarget;
  user.revenueTarget = revenueTarget;
  recordActivity("targets", `Target updated for ${user.name}: ${monthlyTarget} candidates, ${formatCurrency(revenueTarget)} revenue`);
  saveAndRender();
}

function savePlacementFinanceRow(candidateId, placementId = "") {
  if (!canCurrentUserAccessExecutiveFinance()) {
    alert("Only the CEO and Managing Director can update revenue or margin.");
    return;
  }
  const candidate = findById(state.candidates, candidateId);
  if (!candidate) return;

  const draftKey = placementId || candidate.id;
  const revenueInput = findFinanceInput("revenue", candidate.id, placementId);
  const costInput = findFinanceInput("cost", candidate.id, placementId);
  const startDateInput = findFinanceInput("projectStartDate", candidate.id, placementId);
  const endDateInput = findFinanceInput("projectEndDate", candidate.id, placementId);
  const recognitionDateInput = findFinanceInput("recognitionDate", candidate.id, placementId);
  const clientInput = findFinanceInput("clientId", candidate.id, placementId);
  const billingStatusInput = findFinanceInput("billingStatus", candidate.id, placementId);
  const billableStartDateInput = findFinanceInput("billableStartDate", candidate.id, placementId);
  const draftValue = (field, input, fallback = "") => getFinanceEditDraftValue(draftKey, field, input?.value ?? fallback);
  const revenue = normalizeMoneyValue(draftValue("revenue", revenueInput));
  const cost = normalizeMoneyValue(draftValue("cost", costInput));
  const margin = revenue - cost;
  let placement = placementId && !placementId.startsWith("missing:") ? findById(state.placements, placementId) : placementId ? null : findPlacementForCandidate(candidate.id);
  if ((placementId && !placementId.startsWith("missing:") && (!placement || String(placement.candidateId) !== String(candidate.id))) || (placementId.startsWith("missing:") && (placementId !== `missing:${candidate.id}` || findPlacementForCandidate(candidate.id)))) {
    alert("This placement changed. Refresh the ledger before saving.");
    return;
  }
  const job = findById(state.jobs, placement?.jobId || candidate.jobId);
  const engagementType = getPlacementEngagementType(placement, job, candidate);
  const projectStartDate = String(draftValue("projectStartDate", startDateInput, placement?.projectStartDate || placement?.startDate || "")).trim();
  const projectEndDate = String(draftValue("projectEndDate", endDateInput, placement?.projectEndDate || placement?.endDate || "")).trim();
  const recognitionDate = String(draftValue("recognitionDate", recognitionDateInput, placement?.recognitionDate || placement?.date || "")).trim();
  const clientId = String(draftValue("clientId", clientInput, placement?.clientId || "")).trim();
  const billingStatus = String(draftValue("billingStatus", billingStatusInput, getPlacementBillingStatusValue(placement))).trim();
  const billableStartDate = String(draftValue("billableStartDate", billableStartDateInput, placement?.billableStartDate || projectStartDate)).trim();

  if (!clientId || !findById(state.clients, clientId)) {
    alert("Assign a valid client before saving deployed candidate finance.");
    return;
  }

  if (engagementType === "Contractual" && !projectStartDate) {
    alert("A contractual placement needs its project start date before finance can be saved.");
    return;
  }
  if (engagementType === "Contractual" && !["Not Started", "Active"].includes(billingStatus)) {
    alert("Choose whether the contractual placement is Not Started or Active for billing.");
    return;
  }
  if (engagementType === "Contractual" && billingStatus === "Active" && !billableStartDate) {
    alert("An active contractual placement needs its actual billable start date before finance can be saved.");
    return;
  }
  if (billableStartDate && projectStartDate && billableStartDate < projectStartDate) {
    alert("Billable start date cannot be earlier than the planned project start date.");
    return;
  }
  if (engagementType === "FTE" && !recognitionDate) {
    alert("An FTE placement needs its recognition date before finance can be saved.");
    return;
  }
  if (projectEndDate && projectStartDate && projectEndDate < projectStartDate) {
    alert("Project end date cannot be earlier than the start date.");
    return;
  }

  if (!placement) {
    placement = {
      id: uid("plc"),
      candidateId: candidate.id,
      jobId: candidate.jobId || "",
      clientId,
      recruiter: candidate.recruiter || getCurrentUser()?.name || "Unassigned",
      revenue: 0,
      cost: 0,
      margin: 0,
      date: todayISO(),
      engagementType,
      projectStartDate: engagementType === "Contractual" ? projectStartDate : "",
      billableStartDate: "",
      billingStatus: engagementType === "Contractual" ? "Not Started" : "",
      projectEndDate: "",
      recognitionDate: engagementType === "FTE" ? recognitionDate || todayISO() : "",
      rateHistory: [],
      actualWorkedDaysByMonth: []
    };
    state.placements.push(placement);
  }

  placement.jobId = placement.jobId || candidate.jobId || "";
  placement.clientId = clientId;
  placement.recruiter = candidate.recruiter || placement.recruiter || "Unassigned";
  placement.engagementType = engagementType;
  if (engagementType === "Contractual") {
    placement.projectStartDate = projectStartDate;
    placement.billableStartDate = billingStatus === "Active" ? billableStartDate : "";
    placement.billingStatus = billingStatus;
    placement.projectEndDate = projectEndDate;
    placement.closureDate = projectEndDate;
    placement.monthlyRevenue = revenue;
    placement.monthlyCost = cost;
  } else {
    placement.recognitionDate = recognitionDate || placement.date || todayISO();
    placement.oneTimeRevenue = revenue;
    placement.oneTimeCost = cost;
  }
  placement.revenue = revenue;
  placement.cost = cost;
  placement.margin = margin;
  placement.date = placement.date || projectStartDate || todayISO();
  const rateEffectiveDate = engagementType === "Contractual" ? projectStartDate : placement.recognitionDate;
  const existingRateHistory = Array.isArray(placement.rateHistory) ? placement.rateHistory.filter((entry) => entry && String(entry.effectiveDate || "") !== rateEffectiveDate) : [];
  placement.rateHistory = [...existingRateHistory, { effectiveDate: rateEffectiveDate, revenue, cost, changedAt: new Date().toISOString(), changedBy: getCurrentUser()?.name || "Executive finance" }]
    .sort((left, right) => String(left.effectiveDate).localeCompare(String(right.effectiveDate)));
  candidate.stage = "Onboarded";

  recordActivity("revenue", `${engagementType === "Contractual" ? `C2C ${billingStatus.toLowerCase()} billing` : "FTE one-time fee"} updated for ${candidate.name}: ${formatCurrency(revenue)} revenue, ${formatCurrency(margin)} margin${billableStartDate && billingStatus === "Active" ? ` · billing started ${billableStartDate}` : ""}${projectEndDate ? ` · closed ${projectEndDate}` : ""}`);
  clearFinanceEditDraft(draftKey);
  saveAndRender();
}

function financeWorkdayDraftKey(candidateId, monthKey) {
  return `${String(candidateId || "")}:${String(monthKey || "")}`;
}

function getFinanceWorkdayDraftValue(candidateId, monthKey, fallback = "") {
  const key = financeWorkdayDraftKey(candidateId, monthKey);
  return financeWorkdayDrafts.has(key) ? financeWorkdayDrafts.get(key) : fallback;
}

function setFinanceWorkdayDraftValue(candidateId, monthKey, value) {
  const key = financeWorkdayDraftKey(candidateId, monthKey);
  if (!candidateId || !/^\d{4}-\d{2}$/.test(String(monthKey || ""))) return;
  financeWorkdayDrafts.set(key, value);
}

function clearFinanceWorkdayDraft(candidateId, monthKey) {
  financeWorkdayDrafts.delete(financeWorkdayDraftKey(candidateId, monthKey));
}

function hasFinanceWorkdayDrafts() {
  return financeWorkdayDrafts.size > 0;
}

function getPlacementActualWorkedDays(placement, monthKey) {
  const entry = (Array.isArray(placement?.actualWorkedDaysByMonth) ? placement.actualWorkedDaysByMonth : [])
    .find((item) => String(item?.monthKey || "") === String(monthKey || ""));
  const days = Number(entry?.workedDays);
  return Number.isInteger(days) && days >= 0 ? days : null;
}

function saveContractWorkdays(candidateId, monthKey, placementId = "") {
  if (!canCurrentUserAccessExecutiveFinance()) {
    alert("Only the CEO and Managing Director can update contractual workdays.");
    return;
  }
  const candidate = findById(state.candidates, candidateId);
  const placement = placementId ? findById(state.placements, placementId) : findPlacementForCandidate(candidateId);
  if (!candidate || !placement || String(placement.candidateId) !== String(candidateId) || !/^\d{4}-\d{2}$/.test(String(monthKey || ""))) return;
  const job = findById(state.jobs, placement.jobId || candidate.jobId);
  if (getPlacementEngagementType(placement, job, candidate) !== "Contractual") return;

  const workdays = getContractWorkdayContext(placement, monthKey, getFinanceTodayISO());
  const draftKey = placementId || candidateId;
  const inputValue = getFinanceWorkdayDraftValue(draftKey, monthKey, "");
  const actualWorkedDays = Number(inputValue);
  if (!Number.isInteger(actualWorkedDays) || actualWorkedDays < 0 || actualWorkedDays > workdays.eligibleWorkingDays) {
    alert(`Enter whole actual worked days from 0 to ${workdays.eligibleWorkingDays} for ${getFinanceMonthLabel(monthKey)}.`);
    return;
  }

  const existing = Array.isArray(placement.actualWorkedDaysByMonth) ? placement.actualWorkedDaysByMonth : [];
  placement.actualWorkedDaysByMonth = [
    ...existing.filter((item) => String(item?.monthKey || "") !== monthKey),
    { monthKey, workedDays: actualWorkedDays, savedAt: new Date().toISOString(), savedBy: getCurrentUser()?.name || "Executive finance" }
  ].sort((left, right) => String(left.monthKey).localeCompare(String(right.monthKey)));
  recordActivity("revenue", `Actual C2C workdays saved for ${candidate.name}: ${actualWorkedDays}/${workdays.eligibleWorkingDays} billable weekdays in ${getFinanceMonthLabel(monthKey)}.`);
  clearFinanceWorkdayDraft(draftKey, monthKey);
  saveAndRender();
}

function findDashboardInput(field, userId) {
  return Array.from(el.sectionContainer.querySelectorAll("[data-tracker-field]")).find(
    (input) => input.dataset.trackerField === field && input.dataset.userId === userId
  );
}

function findFinanceInput(field, candidateId, placementId = "") {
  return Array.from(el.sectionContainer.querySelectorAll("[data-finance-field]")).find(
    (input) => input.dataset.financeField === field && input.dataset.candidateId === candidateId && (!placementId || input.closest("[data-finance-placement-id]")?.dataset.financePlacementId === placementId)
  );
}

function getFinanceEditDraftValue(candidateId, field, fallback = "") {
  const draft = financeEditDrafts.get(String(candidateId));
  return draft && Object.prototype.hasOwnProperty.call(draft, field) ? draft[field] : fallback;
}

function setFinanceEditDraftValue(candidateId, field, value) {
  const id = String(candidateId || "");
  if (!id || !field) return;
  financeEditDrafts.set(id, { ...(financeEditDrafts.get(id) || {}), [field]: value });
}

function clearFinanceEditDraft(candidateId) {
  financeEditDrafts.delete(String(candidateId));
}

function hasFinanceEditDrafts() {
  return financeEditDrafts.size > 0;
}

function normalizeMoneyValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function getClosureTrackerMetrics(candidates) {
  const visibleCandidates = Array.isArray(candidates) ? candidates.filter((candidate) => !isCandidateDeleted(candidate)) : [];
  const closureRows = CLOSURE_TYPE_OPTIONS.map((type) => {
    const rows = visibleCandidates.filter((candidate) => candidate.stage === "Onboarded" && normalizeClosureType(candidate.closureType) === type);
    const ytdRows = rows.filter((candidate) => isCurrentYear(getCandidateClosureDate(candidate)));
    const mtdRows = rows.filter((candidate) => isCurrentMonth(getCandidateClosureDate(candidate)));

    return {
      type,
      ytd: ytdRows.length,
      mtd: mtdRows.length,
        revenue: ytdRows.reduce((acc, candidate) => acc + getPlacementRevenue(findPlacementForCandidate(candidate.id)), 0),
      margin: ytdRows.reduce((acc, candidate) => acc + calculatePlacementMargin(findPlacementForCandidate(candidate.id)), 0)
    };
  });

  const screenedYtd = visibleCandidates.filter((candidate) => isCurrentYear(getCandidateTrackingDate(candidate, "screened"))).length;
  const submittedYtd = visibleCandidates.filter((candidate) => isCurrentYear(getCandidateTrackingDate(candidate, "submitted"))).length;
  const rejectedYtd = visibleCandidates.filter((candidate) => isCurrentYear(getCandidateTrackingDate(candidate, "rejected"))).length;
  const screenedMtd = visibleCandidates.filter((candidate) => isCurrentMonth(getCandidateTrackingDate(candidate, "screened"))).length;
  const submittedMtd = visibleCandidates.filter((candidate) => isCurrentMonth(getCandidateTrackingDate(candidate, "submitted"))).length;
  const rejectedMtd = visibleCandidates.filter((candidate) => isCurrentMonth(getCandidateTrackingDate(candidate, "rejected"))).length;
  const ratings = visibleCandidates.map((candidate) => normalizeCandidateTracking(candidate));
  const technicalRatings = ratings.map((item) => item.technicalRating).filter((item) => item != null);
  const communicationRatings = ratings.map((item) => item.communicationRating).filter((item) => item != null);
  const overallRatings = ratings.map((item) => item.overallRating).filter((item) => item != null);

  return {
    byType: closureRows,
    ytdClosures: closureRows.reduce((acc, item) => acc + item.ytd, 0),
    mtdClosures: closureRows.reduce((acc, item) => acc + item.mtd, 0),
    ytdScreened: screenedYtd,
    ytdSubmitted: submittedYtd,
    ytdRejected: rejectedYtd,
    mtdScreened: screenedMtd,
    mtdSubmitted: submittedMtd,
    mtdRejected: rejectedMtd,
    avgTechnicalRating: average(technicalRatings),
    avgCommunicationRating: average(communicationRatings),
    avgOverallRating: average(overallRatings),
    ratingRows: [
      { label: "Technical", value: average(technicalRatings), meta: `${technicalRatings.length} rated` },
      { label: "Communication", value: average(communicationRatings), meta: `${communicationRatings.length} rated` },
      { label: "Overall", value: average(overallRatings), meta: `${overallRatings.length} rated` }
    ],
    stageSteps: PIPELINE_STAGES.map((stage) => ({
      label: stage,
      value: visibleCandidates.filter((candidate) => candidate.stage === stage).length,
      meta: `${formatPercent(getStepConversion(visibleCandidates, stage))} of active pool`
    }))
  };
}

function getStepConversion(candidates, stage) {
  const total = Math.max(Array.isArray(candidates) ? candidates.length : 0, 1);
  const count = candidates.filter((candidate) => candidate.stage === stage).length;
  return (count / total) * 100;
}

function getCandidateClosureDate(candidate) {
  const placement = findPlacementForCandidate(candidate?.id);
  return getPlacementRecognitionDate(placement) || candidate?.onboardedAt || candidate?.updatedAt || candidate?.createdAt || "";
}

function getCandidateTrackingDate(candidate, type) {
  const tracking = normalizeCandidateTracking(candidate);
  if (type === "screened") {
    if (tracking.screenedAt) return tracking.screenedAt;
    return candidateHasReachedStage(candidate, "Qualified") ? candidate?.createdAt || "" : "";
  }
  if (type === "submitted") {
    if (tracking.submittedAt) return tracking.submittedAt;
    return candidateHasReachedStage(candidate, "Submitted") ? candidate?.createdAt || "" : "";
  }
  if (type === "rejected") {
    if (tracking.rejectedAt) return tracking.rejectedAt;
    return candidate?.stage === "Dropped" ? candidate?.updatedAt || candidate?.createdAt || "" : "";
  }
  return "";
}

function normalizeCandidateTracking(candidate) {
  const input = candidate || {};
  const parsedTracking = getParsedTracking(input);
  const merged = { ...parsedTracking, ...input };
  const stage = PIPELINE_STAGES.includes(input.stage) ? input.stage : "Identified";

  return {
    closureType: normalizeClosureType(merged.closureType || inferClosureTypeFromJob(input.jobId)),
    trackingStatus: normalizeTrackingStatus(merged.trackingStatus, stage),
    screenedAt: normalizeDateOnly(merged.screenedAt),
    submittedAt: normalizeDateOnly(merged.submittedAt),
    rejectedAt: normalizeDateOnly(merged.rejectedAt),
    rejectionReason: sanitizeLine(merged.rejectionReason || "", 160),
    nextStep: sanitizeLine(merged.nextStep || "", 160),
    nextStepDate: normalizeDateOnly(merged.nextStepDate),
    technicalRating: normalizeRating(merged.technicalRating),
    communicationRating: normalizeRating(merged.communicationRating),
    overallRating: normalizeRating(merged.overallRating),
    ratingNotes: sanitizeLine(merged.ratingNotes || "", 240)
  };
}

function getCandidateLinkedIn(candidate) {
  const input = candidate || {};
  const parsedData = input.parsedData && typeof input.parsedData === "object" && !Array.isArray(input.parsedData) ? input.parsedData : {};
  return normalizeLinkedInUrl(input.linkedin || parsedData.linkedin || parsedData.linkedIn || parsedData.linkedinUrl || "");
}

function normalizeLinkedInUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  try {
    const url = new URL(withProtocol);
    if (!url.hostname.toLowerCase().includes("linkedin.com")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

function getCandidateResumeMeta(candidate) {
  const input = candidate || {};
  const parsedData = input.parsedData && typeof input.parsedData === "object" && !Array.isArray(input.parsedData) ? input.parsedData : {};
  const originalResume =
    parsedData.originalResume && typeof parsedData.originalResume === "object" && !Array.isArray(parsedData.originalResume)
      ? parsedData.originalResume
      : {};
  const fileName = String(originalResume.fileName || deriveResumeFileNameFromSource(input.source) || "").trim();
  const resumeUrl = String(originalResume.resumeUrl || input.resumeUrl || "").trim();
  const fileType = String(originalResume.fileType || getFileExtension(fileName || resumeUrl).toUpperCase() || "").trim();

  return {
    fileName,
    fileType,
    resumeUrl,
    sizeBytes: Number(originalResume.sizeBytes || 0) || 0
  };
}

function getCandidateResumeExtraction(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return null;
  const extraction = parsedData.resumeExtraction;
  return extraction && typeof extraction === "object" && !Array.isArray(extraction) ? extraction : null;
}

function getCandidateResumeVersions(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return [];
  return Array.isArray(parsedData.resumeVersions)
    ? parsedData.resumeVersions.filter((item) => item && typeof item === "object" && !Array.isArray(item))
    : [];
}

function getCandidateImportSource(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return null;
  const uploadType = String(parsedData.uploadFileType || "").toUpperCase();
  const source = String(candidate?.source || "");
  if (!["CSV", "XLSX"].includes(uploadType) && !/^(CSV|Excel) Upload \(/i.test(source)) return null;
  const sourceMatch = source.match(/^(?:CSV|Excel) Upload \((.+)\)$/i);
  return { fileName: String(parsedData.uploadFileName || sourceMatch?.[1] || "Spreadsheet import") };
}

function renderResumeExtraction(extraction) {
  if (!extraction) {
    return `<section class="resume-extraction-card"><h4>CV Summary</h4><p class="panel-subtitle">No CV extraction is available. Manual candidate fields remain unchanged.</p></section>`;
  }
  const list = (value) => (Array.isArray(value) ? value.map(String).filter(Boolean) : []);
  const skills = list(extraction.skills);
  const employment = list(extraction.employment);
  const education = list(extraction.education);
  const projects = list(extraction.projects);
  const missing = list(extraction.missingInformation);
  return `
    <section class="resume-extraction-card">
      <div class="resume-extraction-head"><h4>CV Summary</h4><span>${escapeHtml(String(extraction.status || "Extracted"))}</span></div>
      <p>${escapeHtml(String(extraction.profileSummary || "No summary was extracted."))}</p>
      <div class="resume-extraction-grid">
        <div><strong>Skills</strong><span>${escapeHtml(skills.join(", ") || "Not extracted")}</span></div>
        <div><strong>Current employment</strong><span>${escapeHtml([extraction.currentRole, extraction.currentCompany].filter(Boolean).join(" at ") || "Not extracted")}</span></div>
        <div><strong>Employment history</strong><span>${escapeHtml(employment.join(", ") || "Not extracted")}</span></div>
        <div><strong>Education</strong><span>${escapeHtml(education.join(" · ") || "Not extracted")}</span></div>
        <div><strong>Projects</strong><span>${escapeHtml(projects.join(" · ") || "Not extracted")}</span></div>
        <div><strong>Missing information</strong><span>${escapeHtml(missing.join(", ") || "None identified")}</span></div>
      </div>
      <p class="resume-extraction-note">Parsed information is a suggestion. Use “Apply Parsed Data to Draft”, review it, then Save Changes.</p>
    </section>`;
}

function renderResumeVersions(versions) {
  if (!versions.length) return "";
  return `
    <details class="resume-version-card">
      <summary>CV version history (${versions.length})</summary>
      <div class="resume-version-list">
        ${versions
          .map(
            (version, index) => `<p><strong>${index === 0 ? "Current · " : ""}${escapeHtml(String(version.fileName || "CV"))}</strong><span>${escapeHtml(formatShortDate(String(version.uploadedAt || "")))} · ${escapeHtml(String(version.uploadedBy || "Unknown"))}</span></p>`
          )
          .join("")}
      </div>
    </details>`;
}

function renderResumeDiagnostics(candidate) {
  if (!canCurrentUserAccessFounderWorkspace()) return "";
  const data = candidate?.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? candidate.parsedData
    : {};
  const extraction = getCandidateResumeExtraction(candidate) || {};
  const rows = [
    ["Status", candidate?.parsingStatus || extraction.status || "Unknown"],
    ["Parser", extraction.parser || data.parser || "Unknown"],
    ["Provider", extraction.provider || data.provider || "Not reported"],
    ["Model", extraction.model || data.model || "Not reported"],
    ["Parsed", extraction.parsedAt || data.reparsedAt || data.parsedAt || "Not reported"],
    ["Retained versions", getCandidateResumeVersions(candidate).length]
  ];
  return `<details class="resume-version-card"><summary>Admin parsing diagnostics</summary><div class="resume-diagnostic-grid">${rows.map(([label, value]) => `<p><strong>${escapeHtml(String(label))}</strong><span>${escapeHtml(String(value))}</span></p>`).join("")}</div></details>`;
}

function deriveResumeFileNameFromSource(source) {
  const match = String(source || "").match(/Resume Upload \((.+)\)/i);
  return match ? String(match[1] || "").trim() : "";
}

function getCandidateResumeDownloadUrl(candidate) {
  const id = String(candidate?.id || "").trim();
  const resumeMeta = getCandidateResumeMeta(candidate);
  if (!id || !resumeMeta.resumeUrl || !ui.api.connected) return "";
  return buildApiUrl(API_ROUTES.candidateResume(id));
}

function getCandidateStageHistory(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return [];
  return normalizeStageHistory(parsedData.stageHistory);
}

function normalizeStageHistory(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || uid("stage")),
      oldStage: PIPELINE_STAGES.includes(item.oldStage) ? item.oldStage : String(item.oldStage || ""),
      newStage: PIPELINE_STAGES.includes(item.newStage) ? item.newStage : String(item.newStage || ""),
      actorName: String(item.actorName || "System"),
      actorEmail: String(item.actorEmail || ""),
      actorRole: String(item.actorRole || ""),
      comment: String(item.comment || ""),
      source: String(item.source || "ATS"),
      movementDate: String(item.movementDate || ""),
      jobId: String(item.jobId || ""),
      clientId: String(item.clientId || ""),
      timestamp: String(item.timestamp || "")
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function getCandidateTimeline(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return [];
  return normalizeTimelineEvents(parsedData.timeline);
}

function getCandidateDecisionTimeline(candidateId) {
  const events = ui.candidates.decisionTimelineByCandidateId?.[candidateId];
  return Array.isArray(events) ? events : [];
}

function formatDecisionAuditAction(action) {
  const labels = {
    SHORTLIST_DECISION: "Shortlist decision",
    REJECTION: "Rejected / dropped",
    STAGE_MOVED: "Stage moved",
    RATING: "Rating recorded",
    OWNERSHIP_CHANGED: "Ownership changed",
    FEEDBACK: "Feedback recorded"
  };
  return labels[String(action || "")] || "Decision recorded";
}

function describeDecisionAuditChange(event) {
  const before = event?.before && typeof event.before === "object" ? event.before : {};
  const after = event?.after && typeof event.after === "object" ? event.after : {};
  if (before.stage || after.stage) return `${before.stage || "Unstaged"} → ${after.stage || "-"}`;
  if (event?.action === "RATING") {
    const values = [
      after.overallRating != null ? `overall ${after.overallRating}/10` : "",
      after.technicalRating != null ? `technical ${after.technicalRating}/10` : "",
      after.communicationRating != null ? `communication ${after.communicationRating}/10` : "",
      after.rating != null ? `overall ${after.rating}/10` : ""
    ].filter(Boolean);
    return values.join(" · ");
  }
  if (event?.action === "SHORTLIST_DECISION") return [after.decision, after.jobTitle].filter(Boolean).join(" · ");
  if (event?.action === "OWNERSHIP_CHANGED") return after.recruiter || after.assignedRecruiterId || after.ownerUserId || "Owner updated";
  if (event?.action === "FEEDBACK") return after.feedbackType || "Feedback";
  return "";
}

function renderCandidateDecisionTimeline(candidate) {
  const candidateId = String(candidate?.id || "");
  const events = getCandidateDecisionTimeline(candidateId);
  const loading = Boolean(ui.candidates.decisionTimelineLoading?.[candidateId]);
  const hasLoaded = Object.prototype.hasOwnProperty.call(ui.candidates.decisionTimelineByCandidateId || {}, candidateId);
  return `
    <div class="candidate-timeline-card decision-audit-card">
      <div class="candidate-timeline-head">
        <div>
          <h4>Immutable Decision Timeline</h4>
          <p>Server-recorded decisions cannot be edited from the ATS.</p>
        </div>
        <button class="tool-btn" type="button" data-action="reload-candidate-decision-timeline" data-candidate-id="${escapeHtml(candidateId)}" ${loading ? "disabled" : ""}>${loading ? "Loading…" : hasLoaded ? "Refresh" : "Load"}</button>
      </div>
      <div class="candidate-timeline-list decision-audit-list">
        ${
          loading && !hasLoaded
            ? `<p class="panel-subtitle">Loading decision history…</p>`
            : events.length
              ? events.slice(0, 20).map((event) => {
                  const change = describeDecisionAuditChange(event);
                  return `<article class="timeline-event decision-audit-event">
                    <strong>${escapeHtml(formatDecisionAuditAction(event.action))}</strong>
                    <span>${escapeHtml(formatShortDate(event.createdAt || ""))} · ${escapeHtml(event.actorName || "System")}${event.actorRole ? ` · ${escapeHtml(event.actorRole)}` : ""}</span>
                    ${change ? `<em>${escapeHtml(change)}</em>` : ""}
                    <p>${escapeHtml(event.reason || "No reason recorded")}</p>
                  </article>`;
                }).join("")
              : hasLoaded
                ? `<p class="panel-subtitle">No audited decisions yet. New shortlist, rejection, stage, rating, ownership, and feedback actions will appear here.</p>`
                : `<p class="panel-subtitle">Load the protected history for this candidate.</p>`
        }
      </div>
    </div>
  `;
}

function getCandidateCollaborationNotes(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return [];
  return Array.isArray(parsedData.collaborationNotes)
    ? parsedData.collaborationNotes.filter((item) => item && typeof item === "object").sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    : [];
}

function normalizeTimelineEvents(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || uid("evt")),
      eventType: String(item.eventType || "Activity"),
      candidateId: String(item.candidateId || ""),
      jobId: String(item.jobId || ""),
      clientId: String(item.clientId || ""),
      vendor: String(item.vendor || ""),
      endClient: String(item.endClient || ""),
      recruiter: String(item.recruiter || ""),
      user: String(item.user || item.actorName || "System"),
      timestamp: String(item.timestamp || new Date().toISOString()),
      previousStage: String(item.previousStage || ""),
      currentStage: String(item.currentStage || ""),
      remarks: String(item.remarks || ""),
      attachments: Array.isArray(item.attachments) ? item.attachments.map(String) : []
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function getCandidateFeedbackHistory(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return [];
  return normalizeFeedbackHistory(parsedData.feedbackHistory);
}

function normalizeFeedbackHistory(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || uid("fb")),
      feedbackDate: String(item.feedbackDate || todayISO()),
      feedbackType: String(item.feedbackType || "Internal"),
      feedback: String(item.feedback || ""),
      clientFeedback: String(item.clientFeedback || ""),
      dropReason: String(item.dropReason || ""),
      addedBy: String(item.addedBy || "System"),
      version: Number(item.version || 1),
      attachments: Array.isArray(item.attachments) ? item.attachments.map(String) : [],
      timestamp: String(item.timestamp || new Date().toISOString())
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function getCandidateSubmissions(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return [];
  return normalizeCandidateSubmissions(parsedData.submissions);
}

function normalizeCandidateSubmissions(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      submissionId: String(item.submissionId || uid("sub")),
      clientId: String(item.clientId || ""),
      vendor: String(item.vendor || ""),
      endClient: String(item.endClient || ""),
      jobId: String(item.jobId || ""),
      submissionVersion: Number(item.submissionVersion || 1),
      cvVersion: String(item.cvVersion || "Current CV"),
      submittedBy: String(item.submittedBy || ""),
      submissionDate: String(item.submissionDate || todayISO()),
      submissionStatus: String(item.submissionStatus || "Submitted"),
      currentStage: String(item.currentStage || "Submitted"),
      interviewStatus: String(item.interviewStatus || "Not Scheduled"),
      offerStatus: String(item.offerStatus || "Not Offered"),
      joiningStatus: String(item.joiningStatus || "Not Joined"),
      billingStatus: String(item.billingStatus || "Not Started"),
      feedback: String(item.feedback || ""),
      remarks: String(item.remarks || ""),
      createdAt: String(item.createdAt || new Date().toISOString())
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function appendCandidateStageHistory(candidate, oldStage, newStage, movement = {}) {
  if (!candidate || oldStage === newStage || !PIPELINE_STAGES.includes(newStage)) return candidate;
  const parsedData =
    candidate.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
      ? { ...candidate.parsedData }
      : {};
  const actor = getActivityActor();
  const movementDate = sanitizeLine(movement.movementDate || todayISO(), 20);
  const movementTime = sanitizeLine(movement.movementTime || new Date().toTimeString().slice(0, 5), 20);
  const timestamp = toMovementTimestamp(movementDate, movementTime);
  const attachmentName = getMovementAttachmentName(movement.attachment);
  const attachments = attachmentName ? [attachmentName] : [];
  const feedback = sanitizeLine(movement.feedback || movement.comment || "", 800);
  const reason = sanitizeLine(movement.reason || "", 240);
  parsedData.stageHistory = [
    {
      id: uid("stage"),
      oldStage: PIPELINE_STAGES.includes(oldStage) ? oldStage : "",
      newStage,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      movementDate,
      movementTime,
      clientId: sanitizeLine(movement.clientId || "", 80),
      vendor: sanitizeLine(movement.vendor || "", 120),
      endClient: sanitizeLine(movement.endClient || "", 120),
      jobId: sanitizeLine(movement.jobId || candidate.jobId || "", 80),
      recruiter: sanitizeLine(movement.recruiter || candidate.recruiter || "", 120),
      feedback,
      reason,
      nextFollowUpDate: sanitizeLine(movement.nextFollowUpDate || "", 20),
      priority: sanitizeLine(movement.priority || "Medium", 20),
      movementOwner: sanitizeLine(movement.movementOwner || actor.name, 120),
      attachments,
      comment: feedback || reason,
      source: "ATS",
      timestamp
    },
    ...getCandidateStageHistory({ parsedData })
  ].slice(0, 100);
  parsedData.feedbackHistory = [
    {
      id: uid("fb"),
      feedbackDate: movementDate,
      feedbackType:
        newStage === "Dropped"
          ? "Drop Reason"
          : newStage === "On Hold"
            ? "Hold Reason"
            : newStage === "Pool"
              ? "Pool Reason"
              : newStage === "Interview"
                ? "Interview"
                : "Internal",
      feedback,
      clientFeedback: ["Submitted", "Client Review", "Interview", "Offer"].includes(newStage) ? feedback : "",
      dropReason: newStage === "Dropped" ? reason : "",
      addedBy: actor.name,
      version: getCandidateFeedbackHistory({ parsedData }).length + 1,
      attachments,
      timestamp
    },
    ...getCandidateFeedbackHistory({ parsedData })
  ].slice(0, 200);
  parsedData.timeline = [
    {
      id: uid("evt"),
      eventType: `Stage Movement: ${oldStage} → ${newStage}`,
      candidateId: candidate.id,
      jobId: sanitizeLine(movement.jobId || candidate.jobId || "", 80),
      clientId: sanitizeLine(movement.clientId || "", 80),
      vendor: sanitizeLine(movement.vendor || "", 120),
      endClient: sanitizeLine(movement.endClient || "", 120),
      recruiter: sanitizeLine(movement.recruiter || candidate.recruiter || "", 120),
      user: actor.name,
      timestamp,
      previousStage: oldStage,
      currentStage: newStage,
      remarks: [feedback, reason].filter(Boolean).join(" | "),
      attachments
    },
    ...getCandidateTimeline({ parsedData })
  ].slice(0, 300);
  if (["Submitted", "Client Review", "Interview", "Offer", "Onboarded"].includes(newStage)) {
    const submissions = getCandidateSubmissions({ parsedData });
    const existingSubmission = submissions.find(
      (item) => String(item.jobId || "") === String(movement.jobId || candidate.jobId || "") && String(item.clientId || "") === String(movement.clientId || "")
    );
    const submissionRecord = {
      submissionId: existingSubmission?.submissionId || uid("sub"),
      clientId: sanitizeLine(movement.clientId || existingSubmission?.clientId || "", 80),
      vendor: sanitizeLine(movement.vendor || existingSubmission?.vendor || "", 120),
      endClient: sanitizeLine(movement.endClient || existingSubmission?.endClient || "", 120),
      jobId: sanitizeLine(movement.jobId || candidate.jobId || existingSubmission?.jobId || "", 80),
      submissionVersion: existingSubmission ? Number(existingSubmission.submissionVersion || 1) + 1 : submissions.length + 1,
      cvVersion: getCandidateResumeMeta(candidate).fileName || "Current CV",
      submittedBy: sanitizeLine(movement.movementOwner || actor.name, 120),
      submissionDate: newStage === "Submitted" ? movementDate : existingSubmission?.submissionDate || movementDate,
      submissionStatus: newStage === "Dropped" ? "Dropped" : "Active",
      currentStage: newStage,
      interviewStatus: newStage === "Interview" ? "Interview" : existingSubmission?.interviewStatus || "Not Scheduled",
      offerStatus: newStage === "Offer" ? "Offer" : existingSubmission?.offerStatus || "Not Offered",
      joiningStatus: newStage === "Onboarded" ? "Joined" : existingSubmission?.joiningStatus || "Not Joined",
      billingStatus: newStage === "Onboarded" ? "Pending Billing" : existingSubmission?.billingStatus || "Not Started",
      feedback,
      remarks: reason,
      createdAt: timestamp
    };
    parsedData.submissions = [
      submissionRecord,
      ...submissions.filter((item) => item.submissionId !== submissionRecord.submissionId)
    ].slice(0, 100);
  }
  parsedData.lastActivityDate = movementDate;
  parsedData.nextFollowUpDate = sanitizeLine(movement.nextFollowUpDate || "", 20);
  parsedData.priority = sanitizeLine(movement.priority || "Medium", 20);
  const updatedTracking = normalizeCandidateTracking({ ...candidate, parsedData });
  updatedTracking.trackingStatus = normalizeTrackingStatus("", newStage);
  parsedData.tracking = updatedTracking;
  candidate.trackingStatus = updatedTracking.trackingStatus;
  candidate.parsedData = parsedData;
  candidate.jobId = sanitizeLine(
    newStage === "Pool" ? movement.jobId || "" : movement.jobId || candidate.jobId || "",
    80
  ).replace("__unassigned__", "");
  candidate.recruiter = sanitizeLine(movement.recruiter || candidate.recruiter || "", 120);
  candidate.nextStepDate = parsedData.nextFollowUpDate || candidate.nextStepDate || "";
  candidate.nextStep = feedback || reason || candidate.nextStep || "";
  candidate.updatedAt = new Date().toISOString();
  return candidate;
}

function toMovementTimestamp(dateText, timeText) {
  const candidate = new Date(`${dateText || todayISO()}T${timeText || "00:00"}:00`);
  return Number.isNaN(candidate.getTime()) ? new Date().toISOString() : candidate.toISOString();
}

function getMovementAttachmentName(fileValue) {
  if (!fileValue || typeof fileValue !== "object") return "";
  return sanitizeLine(fileValue.name || "", 180);
}

function getPreviousStageContext(candidate) {
  const stageHistory = getCandidateStageHistory(candidate);
  const feedbackHistory = getCandidateFeedbackHistory(candidate);
  const latestStage = stageHistory[0] || {};
  const latestFeedback = feedbackHistory[0] || {};
  const enteredAt = latestStage.timestamp || candidate.updatedAt || candidate.createdAt;
  return {
    feedback: latestFeedback.feedback || latestStage.feedback || latestStage.comment || "",
    clientFeedback: latestFeedback.clientFeedback || "",
    nextFollowUpDate: latestStage.nextFollowUpDate || candidate.nextStepDate || getParsedTracking(candidate).nextStepDate || "",
    daysInStage: daysBetween(enteredAt, new Date().toISOString()),
    lastUpdatedBy: latestStage.actorName || latestFeedback.addedBy || candidate.recruiter || "",
    lastUpdatedDate: formatShortDate(latestStage.timestamp || latestFeedback.timestamp || candidate.updatedAt || candidate.createdAt || "")
  };
}

async function copyTextToClipboard(text, successMessage = "Copied.") {
  const value = String(text || "").trim();
  if (!value) return;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
    } else {
      const input = document.createElement("textarea");
      input.value = value;
      input.setAttribute("readonly", "true");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
    }
    alert(successMessage);
  } catch {
    alert("Copy failed. Select the text manually and copy.");
  }
}

function getParsedTracking(candidate) {
  const parsedData = candidate?.parsedData;
  if (!parsedData || typeof parsedData !== "object" || Array.isArray(parsedData)) return {};
  const tracking = parsedData.tracking;
  if (!tracking || typeof tracking !== "object" || Array.isArray(tracking)) return {};
  return tracking;
}

function normalizeClosureType(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text.includes("contract") || text.includes("recurring")) return "Contractual";
  return "FTE";
}

function inferClosureTypeFromJob(jobId) {
  const job = findById(state.jobs, jobId);
  return normalizeJobType(job?.jobType) === "FTE" ? "FTE" : "Contractual";
}

function normalizeTrackingStatus(value, stage = "Identified") {
  const text = String(value || "").trim().toLowerCase();
  const direct = TRACKING_STATUS_OPTIONS.find((status) => status.toLowerCase() === text);
  if (direct) return direct;
  if (stage === "On Hold") return "On Hold";
  if (stage === "Pool") return "Pool";
  if (stage === "Dropped") return "Rejected";
  if (stage === "Onboarded") return "Onboarded";
  if (stage === "Offer") return "Offer";
  if (stage === "Interview") return "Interview";
  if (stage === "Submitted") return "Submitted";
  if (stage === "Qualified") return "Screened";
  return "Not Screened";
}

function getCandidateTrackingStatus(candidate) {
  return normalizeCandidateTracking(candidate).trackingStatus;
}

function normalizeRating(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(Math.max(Math.round(parsed * 10) / 10, 0), 10);
}

function formatRating(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "0";
  return Number.isInteger(parsed) ? String(parsed) : parsed.toFixed(1);
}

function normalizeDateOnly(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().split("T")[0];
}

function getAccessControlRows() {
  const categoryDefinitions = [
    {
      role: "CEO / Managing Director",
      roles: ["CEO", "Managing Director"],
      scope: "100% company-wide access from finance to operations",
      controls:
        "All candidates, jobs, clients, users, finance, operations, revenue, reports, exports, deleted records, and system settings"
    },
    {
      role: "Admin",
      roles: ["Admin"],
      scope: "Founder-delegated full workspace",
      controls: "Operational override access including users, imports, exports, activity logs, and deleted records"
    },
    {
      role: "TA Manager",
      roles: ["TA Manager"],
      scope: "Own team recruiting workspace",
      controls: "Team candidates, team dashboard, leaderboard, assigned jobs, pipeline, interviews, and activity review"
    },
    {
      role: "Recruiter",
      roles: ["Recruiter"],
      scope: "Assigned candidates and jobs",
      controls:
        "End-to-end recruitment handling for their candidates: upload CVs, edit profiles, move pipeline stages, run AI Match, schedule interviews, and track own performance"
    },
    {
      role: "BD Manager",
      roles: ["BD Manager"],
      scope: "Own and direct reports’ BD accounts",
      controls: "Manage account assignments, contacts, follow-ups, draft requirements and review delivery totals"
    },
    {
      role: "BD Executive",
      roles: ["BD Executive"],
      scope: "Own BD accounts",
      controls: "Manage prospects, contacts, tasks, draft requirements and client feedback"
    },
    {
      role: "Viewer",
      roles: ["Viewer"],
      scope: "Read-only assigned workspace",
      controls: "View assigned dashboards, candidates, jobs, pipeline, and interviews without create/edit/delete actions"
    }
  ];

  return categoryDefinitions.map((definition) => ({
    ...definition,
    count: state.users.filter((user) => definition.roles.includes(normalizeUserRole(user.role))).length
  }));
}

function quickActionButton(label, description, section) {
  return `
    <button class="quick-action-card" type="button" data-action="go-section" data-section="${escapeHtml(section)}">
      <strong>${escapeHtml(label)}</strong>
      <span>${escapeHtml(description)}</span>
    </button>
  `;
}

function operationsCard(item) {
  return `
    <button class="ops-card ${escapeHtml(item.tone || "blue")}" type="button" data-action="go-section" data-section="${escapeHtml(
      item.section || "dashboard"
    )}">
      <span>${escapeHtml(item.label)}</span>
      <strong>${escapeHtml(String(item.value))}</strong>
      <em>${escapeHtml(item.help || "")}</em>
    </button>
  `;
}

function getOperationalCommandCenter(candidates, jobs) {
  const isFounder = canCurrentUserAccessFounderWorkspace();
  const activeCandidates = candidates.filter((candidate) => !isCandidateDeleted(candidate));
  const failedParses = activeCandidates.filter((candidate) => candidate.parsingStatus === "FAILED").length;
  const duplicatePending = state.candidates.filter((candidate) => candidate.status === "DUPLICATE_PENDING").length;
  const staleCandidates = activeCandidates.filter((candidate) => isCandidateStale(candidate)).length;
  const openJobs = jobs.filter((job) => isJobStatusActive(job.status)).length;
  const submitted = activeCandidates.filter((candidate) => candidateHasReachedStage(candidate, "Submitted")).length;
  const interviewReady = activeCandidates.filter((candidate) => ["Qualified", "Submitted", "Interview"].includes(candidate.stage)).length;

  if (isFounder) {
    return [
      { label: "Failed CV Parses", value: failedParses, help: "Review extraction quality", section: "bulk-upload", tone: failedParses ? "red" : "green" },
      { label: "Duplicate Reviews", value: duplicatePending, help: "Merge or ignore duplicates", section: "bulk-upload", tone: duplicatePending ? "yellow" : "green" },
      { label: "Stuck Candidates", value: staleCandidates, help: "No update in 7+ days", section: "pipeline", tone: staleCandidates ? "yellow" : "green" },
      { label: "Open Jobs", value: openJobs, help: "Active hiring demand", section: "jobs", tone: "blue" },
      ...(canCurrentUserAccessExecutiveFinance()
        ? [{ label: "Revenue View", value: formatCurrency(filteredPlacements().reduce((acc, item) => acc + getPlacementRevenue(item), 0)), help: "Executive finance", section: "revenue", tone: "green" }]
        : []),
      { label: "Team Tracking", value: getRecruiterPerformanceRows().length, help: "Recruiter performance", section: "team-dashboard", tone: "blue" }
    ];
  }

  return [
    { label: "My Candidates", value: activeCandidates.length, help: "Assigned candidate pool", section: "candidates", tone: "blue" },
    { label: "Interview Ready", value: interviewReady, help: "Qualified/submitted/interview", section: "pipeline", tone: "yellow" },
    { label: "Submitted", value: submitted, help: "Profiles shared forward", section: "pipeline", tone: "green" },
    { label: "Needs Follow-up", value: staleCandidates, help: "No update in 7+ days", section: "candidates", tone: staleCandidates ? "red" : "green" },
    { label: "Shortlist", value: "Run", help: "Rank candidates from a job", section: "jobs", tone: "blue" },
    { label: "Bulk Upload", value: "CV", help: "Add resumes to your pool", section: "bulk-upload", tone: "yellow" }
  ];
}

function isCandidateStale(candidate) {
  const dateText = candidate.updatedAt || candidate.createdAt;
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) return false;
  const ageMs = Date.now() - date.getTime();
  return ageMs > 7 * 24 * 60 * 60 * 1000 && !PIPELINE_INACTIVE_STAGES.has(candidate.stage);
}

function normalizePersonKey(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isAgodlyCompanyEmail(value) {
  return normalizeEmail(value).endsWith(AGODLY_EMAIL_DOMAIN);
}

function getCurrentUser() {
  if (auth.user) {
    return {
      ...auth.user,
      status: "Active"
    };
  }

  const activeUsers = state.users.filter((user) => user.status === "Active");
  const savedUserId = String(localStorage.getItem(CURRENT_USER_ID_KEY) || "").trim();
  return activeUsers.find((user) => user.id === savedUserId) || activeUsers[0] || null;
}

function canCurrentUserManageUsers() {
  const user = getCurrentUser();
  return canUserAccessFounderWorkspace(user);
}

function canCurrentUserWriteRecords() {
  const user = getCurrentUser();
  if (!user) return false;
  return !BD_ROLES.has(user.role) && !READ_ONLY_ROLES.has(normalizeUserRole(user.role));
}

function canCurrentUserAccessFounderWorkspace() {
  return canUserAccessFounderWorkspace(getCurrentUser());
}

function canCurrentUserAccessExecutiveFinance() {
  const role = normalizeUserRole(getCurrentUser()?.role);
  return role === "CEO" || role === "Managing Director";
}

function canUserAccessFounderWorkspace(user) {
  return Boolean(user && FOUNDER_ROLES.has(normalizeUserRole(user.role)));
}

function openCurrentUserPasswordPanel() {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    alert("Sign in before changing password.");
    return;
  }

  if (isEnvironmentManagedUser(currentUser)) {
    alert("This administrator password is managed through the server environment. Update ADMIN_PASSWORD on the server and restart the app.");
    return;
  }

  if (!canCurrentUserManageUsers()) {
    openPasswordDialog(currentUser.id);
    return;
  }

  ui.activeSection = "users";
  openUserEditor(currentUser.id);
}

function openPasswordDialog(userId) {
  const user = findById(state.users, userId);
  const currentUser = getCurrentUser();
  if (!user || !currentUser) return;

  const isOwnPassword = user.id === currentUser.id || normalizeEmail(user.email) === normalizeEmail(currentUser.email);
  if (!isOwnPassword && !canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can reset another user's password.");
    return;
  }

  ensureRecordDialogMounted();
  el.recordDialog.dataset.entity = "password-reset";
  el.recordDialog.dataset.userId = user.id;
  el.recordDialogTitle.textContent = isOwnPassword ? "Change Password" : `Reset Password: ${user.name}`;
  el.recordFields.innerHTML = `
    <div class="dialog-field">
      <label for="dialog_passwordReset">New Password</label>
      <input id="dialog_passwordReset" name="password" type="password" minlength="8" autocomplete="new-password" placeholder="Minimum 8 characters" required />
    </div>
  `;
  el.recordDialog.showModal();
}

function openUserEditor(userId) {
  if (!canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can manage users.");
    return;
  }

  const user = findById(state.users, userId);
  if (!user) return;
  if (isEnvironmentManagedUser(user)) {
    alert("This administrator account is managed through the server environment and cannot be edited in the portal.");
    return;
  }

  ui.users.selectedId = user.id;
  ui.users.resetPassword = "";
  ui.users.editDraft = {
    id: user.id,
    name: String(user.name || ""),
    email: normalizeEmail(user.email),
    phone: String(user.phone || ""),
    role: normalizeUserRole(user.role),
    status: normalizeUserStatus(user.status),
    team: String(user.team || "Recruiting"),
    manager: String(user.manager || ""),
    managerId: resolveManagerIdForUser(user),
    monthlyTarget: Number(user.monthlyTarget || normalizeMonthlyTarget("", user.role)),
    revenueTarget: normalizeRevenueTarget(user.revenueTarget)
  };
  render();
}

function resolveManagerIdForUser(user) {
  const savedManagerId = String(user?.managerId || "").trim();
  if (savedManagerId && findById(state.users, savedManagerId)) return savedManagerId;

  const managerAliases = new Set(
    [user?.manager, user?.managerEmail]
      .map((value) => normalizePersonKey(value))
      .filter(Boolean)
  );
  if (!managerAliases.size) return "";

  const matchedManager = state.users.find((candidate) =>
    [candidate.id, candidate.name, candidate.email]
      .map((value) => normalizePersonKey(value))
      .some((identity) => managerAliases.has(identity))
  );
  return matchedManager ? String(matchedManager.id) : "";
}

function openStageMovementDialog(candidateId, nextStage) {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can view pipeline stages but cannot move candidates.");
    renderSection();
    return;
  }

  const candidate = findCandidateByIdAnywhere(candidateId);
  const targetStage = PIPELINE_STAGES.includes(nextStage) ? nextStage : "";
  if (!candidate || !targetStage || candidate.stage === targetStage) {
    renderSection();
    return;
  }

  if (isCandidateDeleted(candidate)) {
    alert("Restore this candidate before moving pipeline stage.");
    renderSection();
    return;
  }

  ensureRecordDialogMounted();

  const now = new Date();
  const previousContext = getPreviousStageContext(candidate);
  const currentUser = getCurrentUser();
  const isPoolMovement = targetStage === "Pool";
  const isOnboarding = targetStage === "Onboarded";

  el.recordDialog.dataset.entity = "stage-movement";
  el.recordDialog.dataset.candidateId = candidate.id;
  el.recordDialog.dataset.nextStage = targetStage;
  el.recordDialogTitle.textContent = `Move ${candidate.name}: ${candidate.stage} → ${targetStage}`;
  el.recordFields.innerHTML = `
    ${
      targetStage === "On Hold"
        ? `<p class="movement-guidance">Use On Hold when the linked requirement is temporarily paused. Record the reason and next follow-up date so the candidate is not lost.</p>`
        : isPoolMovement
          ? `<p class="movement-guidance">Use Pool for a suitable candidate who is not attached to an active requirement. Client, job, and follow-up are optional.</p>`
          : ""
    }
    <div class="movement-context-card">
      <strong>Previous stage context</strong>
      <span>Previous Stage: ${escapeHtml(candidate.stage || "-")}</span>
      <span>Previous Feedback: ${escapeHtml(previousContext.feedback || "No previous feedback recorded")}</span>
      <span>Previous Client Feedback: ${escapeHtml(previousContext.clientFeedback || "No client feedback recorded")}</span>
      <span>Previous Follow-up: ${escapeHtml(previousContext.nextFollowUpDate || "-")}</span>
      <span>Days in Previous Stage: ${escapeHtml(String(previousContext.daysInStage))}</span>
      <span>Last Updated By: ${escapeHtml(previousContext.lastUpdatedBy || "-")}</span>
      <span>Last Updated Date: ${escapeHtml(previousContext.lastUpdatedDate || "-")}</span>
    </div>

    <div class="dialog-field">
      <label for="stage_move_date">Movement Date *</label>
      <input id="stage_move_date" name="movementDate" type="date" value="${escapeHtml(todayISO())}" required />
    </div>
    <div class="dialog-field">
      <label for="stage_move_time">Movement Time *</label>
      <input id="stage_move_time" name="movementTime" type="time" value="${escapeHtml(now.toTimeString().slice(0, 5))}" required />
    </div>
    <div class="dialog-field">
      <label for="stage_client">${isOnboarding ? "Deployment Client" : "Client"}${isPoolMovement ? " (Optional)" : " *"}</label>
      <select id="stage_client" name="clientId" ${isPoolMovement ? "" : "required"}>
        <option value="">Select client</option>
        ${state.clients
          .map((client) => `<option value="${escapeHtml(client.id)}" ${candidate.jobId && findById(state.jobs, candidate.jobId)?.clientId === client.id ? "selected" : ""}>${escapeHtml(client.name)}</option>`)
          .join("")}
        ${isOnboarding ? "" : '<option value="__manual__">Manual / Not in system</option>'}
      </select>
    </div>
    <div class="dialog-field">
      <label for="stage_vendor">Vendor</label>
      <input id="stage_vendor" name="vendor" type="text" placeholder="Vendor / partner name" />
    </div>
    <div class="dialog-field">
      <label for="stage_end_client">End Client</label>
      <input id="stage_end_client" name="endClient" type="text" placeholder="End client name" />
    </div>
    <div class="dialog-field">
      <label for="stage_job">Job${isPoolMovement ? " (Optional)" : " *"}</label>
      <select id="stage_job" name="jobId" ${isPoolMovement ? "" : "required"}>
        <option value="">Select job</option>
        ${state.jobs.map((job) => `<option value="${escapeHtml(job.id)}" ${candidate.jobId === job.id ? "selected" : ""}>${escapeHtml(job.title)}</option>`).join("")}
        <option value="__unassigned__">Unassigned / manual movement</option>
      </select>
    </div>
    <div class="dialog-field">
      <label for="stage_recruiter">Recruiter *</label>
      <input id="stage_recruiter" name="recruiter" type="text" value="${escapeHtml(candidate.recruiter || currentUser?.name || "")}" required />
    </div>
    <div class="dialog-field">
      <label for="stage_previous">Previous Stage</label>
      <input id="stage_previous" name="previousStage" type="text" value="${escapeHtml(candidate.stage || "")}" readonly />
    </div>
    <div class="dialog-field">
      <label for="stage_current">Current Stage</label>
      <input id="stage_current" name="currentStage" type="text" value="${escapeHtml(targetStage)}" readonly />
    </div>
    <div class="dialog-field candidate-field-wide">
      <label for="stage_feedback">Feedback / Internal Notes *</label>
      <textarea id="stage_feedback" name="feedback" rows="4" placeholder="Mandatory feedback. Example: submitted to client, waiting for screening, L1 cleared, offer pending..." required></textarea>
    </div>
    <div class="dialog-field candidate-field-wide">
      <label for="stage_reason">Reason *</label>
      <input id="stage_reason" name="reason" type="text" placeholder="Why is this movement happening?" required />
    </div>
    <div class="dialog-field">
      <label for="stage_next_followup">Next Follow-up Date${isPoolMovement ? " (Optional)" : " *"}</label>
      <input id="stage_next_followup" name="nextFollowUpDate" type="date" ${isPoolMovement ? "" : "required"} />
    </div>
    <div class="dialog-field">
      <label for="stage_priority">Priority *</label>
      <select id="stage_priority" name="priority" required>
        <option value="Medium">Medium</option>
        <option value="High">High</option>
        <option value="Critical">Critical</option>
        <option value="Low">Low</option>
      </select>
    </div>
    <div class="dialog-field">
      <label for="stage_owner">Movement Owner *</label>
      <input id="stage_owner" name="movementOwner" type="text" value="${escapeHtml(currentUser?.name || candidate.recruiter || "Unassigned")}" required />
    </div>
    <div class="dialog-field">
      <label for="stage_attachment">Attachment</label>
      <input id="stage_attachment" name="attachment" type="file" />
    </div>
  `;
  el.recordDialog.showModal();
}

function closeUserEditor() {
  ui.users.selectedId = "";
  ui.users.editDraft = null;
  ui.users.resetPassword = "";
  renderSection();
}

async function toggleUserAccessStatus(userId) {
  if (!canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can manage users.");
    return;
  }

  const user = findById(state.users, userId);
  if (!user) return;

  const nextStatus = normalizeUserStatus(user.status) === "Active" ? "Inactive" : "Active";
  if (wouldRemoveLastActiveFounder(user, user.role, nextStatus)) {
    alert("At least one active CEO / Managing Director account must remain.");
    return;
  }

  user.status = nextStatus;
  if (nextStatus === "Active") user.archivedAt = "";
  recordActivity("users", `User status updated: ${user.name} is now ${user.status}`);
  if (ui.users.selectedId === user.id) openUserEditor(user.id);
  await saveAndRenderSyncNow("User access updated and synced.");
}

async function archiveUserAccount(userId) {
  if (!canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can manage users.");
    return;
  }

  const user = findById(state.users, userId);
  if (!user) return;

  if (wouldRemoveLastActiveFounder(user, user.role, "Archived")) {
    alert("Cannot archive the last active CEO / Managing Director account.");
    return;
  }

  const firstConfirm = window.confirm(`Archive ${user.name}? They will lose login access, but audit history will stay in the system.`);
  if (!firstConfirm) return;
  const secondConfirm = window.confirm("Second confirmation: archive this user account?");
  if (!secondConfirm) return;

  user.status = "Archived";
  user.archivedAt = new Date().toISOString();
  recordActivity("users", `User archived: ${user.name}`);
  if (ui.users.selectedId === user.id) closeUserEditor();
  await saveAndRenderSyncNow("User archived and synced.");
}

async function saveUserProfileEdits() {
  if (!canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can manage users.");
    return;
  }

  const draft = ui.users.editDraft;
  if (!draft?.id) return;

  const user = findById(state.users, draft.id);
  if (!user) return;

  const email = normalizeEmail(draft.email);
  const role = normalizeUserRole(draft.role);
  const status = normalizeUserStatus(draft.status);

  if (!String(draft.name || "").trim()) {
    alert("User name is required.");
    return;
  }

  if (!isAgodlyCompanyEmail(email)) {
    alert("User email must end with @agodly.com.");
    return;
  }

  const duplicate = state.users.find((item) => item.id !== user.id && normalizeEmail(item.email) === email);
  if (duplicate) {
    alert("Another user already has this Agodly email.");
    return;
  }

  if (wouldRemoveLastActiveFounder(user, role, status)) {
    alert("At least one active CEO / Managing Director account must remain.");
    return;
  }

  const manager = findById(state.users, draft.managerId);
  if (role === "Recruiter" && !manager) {
    alert("Recruiters need an active manager account to see direct-team jobs.");
    return;
  }
  if (draft.managerId && !isEligibleReportingManager(manager, user.id, role)) {
    alert("Choose an active reporting manager who is eligible for this role.");
    return;
  }
  user.name = sanitizeLine(draft.name, 80);
  user.email = email;
  user.phone = sanitizeLine(draft.phone, 40);
  user.role = role;
  user.status = status;
  user.team = sanitizeLine(draft.team || "Recruiting", 80) || "Recruiting";
  user.managerId = manager ? String(manager.id) : "";
  user.manager = manager ? String(manager.name || "") : "";
  user.managerEmail = manager ? normalizeEmail(manager.email) : "";
  user.monthlyTarget = normalizeMonthlyTarget(draft.monthlyTarget, role);
  user.revenueTarget = normalizeRevenueTarget(draft.revenueTarget);
  user.updatedAt = new Date().toISOString();
  if (status !== "Archived") user.archivedAt = "";

  if (auth.user?.id === user.id) {
    auth.user = normalizeAuthUser(user);
    persistAuthState();
  }

  recordActivity("users", `User profile updated: ${user.name} (${user.role})`);
  openUserEditor(user.id);
  await saveAndRenderSyncNow("User profile synced.");
}

async function resetManagedUserPassword() {
  if (!canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can reset passwords.");
    return;
  }

  const user = findById(state.users, ui.users.selectedId);
  if (!user) return;

  const password = String(ui.users.resetPassword || "");
  if (password.length < 8) {
    alert("Password must be at least 8 characters.");
    return;
  }

  delete user.passwordHash; // never store/sync a client-side hash; backend owns it
  user.passwordConfigured = true;
  user.passwordSetAt = new Date().toISOString();
  user.authProvider = "password";
  user.updatedAt = new Date().toISOString();
  ui.users.resetPassword = "";
  recordActivity("users", `Password reset for user: ${user.name}`);
  try {
    await saveAndRenderSyncNow("User synced.");
    await apiSetUserPassword(user, password);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Password could not be saved on the server.");
    return;
  }
}

async function submitPasswordDialog(data) {
  const user = findById(state.users, el.recordDialog.dataset.userId);
  const currentUser = getCurrentUser();
  if (!user || !currentUser) return;

  const isOwnPassword = user.id === currentUser.id || normalizeEmail(user.email) === normalizeEmail(currentUser.email);
  if (!isOwnPassword && !canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can reset another user's password.");
    return;
  }

  const password = String(data.password || "");
  if (password.length < 8) {
    alert("Password must be at least 8 characters.");
    return;
  }

  delete user.passwordHash; // never store/sync a client-side hash; backend owns it
  user.passwordConfigured = true;
  user.passwordSetAt = new Date().toISOString();
  user.authProvider = "password";
  user.updatedAt = new Date().toISOString();
  recordActivity("users", `${isOwnPassword ? "Password changed" : "Password reset"} for user: ${user.name}`);
  el.recordForm?.reset();
  closeRecordDialog();
  try {
    if (!BD_ROLES.has(currentUser.role)) await saveAndRenderSyncNow("User synced.");
    await apiSetUserPassword(user, password);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Password could not be saved on the server.");
  }
}

function wouldRemoveLastActiveFounder(user, nextRole, nextStatus) {
  const wasActiveFounder = user && FOUNDER_ROLES.has(normalizeUserRole(user.role)) && normalizeUserStatus(user.status) === "Active";
  if (!wasActiveFounder) return false;

  const willRemainActiveFounder = FOUNDER_ROLES.has(normalizeUserRole(nextRole)) && normalizeUserStatus(nextStatus) === "Active";
  if (willRemainActiveFounder) return false;

  return state.users.filter((item) => item.id !== user.id && FOUNDER_ROLES.has(normalizeUserRole(item.role)) && normalizeUserStatus(item.status) === "Active").length === 0;
}

function normalizeUserRole(value) {
  const role = String(value || "Recruiter").trim();
  if (role === "MD") return "Managing Director";
  if (role === "Employee" || role === "Sourcer" || role === "Interviewer" || role === "Operations" || role === "Finance") return "Recruiter";
  return USER_ROLE_OPTIONS.includes(role) ? role : "Recruiter";
}

function normalizeUserStatus(value) {
  const status = String(value || "Active").trim();
  if (status === "Inactive") return "Inactive";
  if (status === "Archived") return "Archived";
  return "Active";
}

function isEnvironmentManagedUser(user) {
  return Boolean(user && String(user.id || "") === "usr-admin");
}

function normalizeMonthlyTarget(value, role) {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  if (FOUNDER_ROLES.has(normalizeUserRole(role)) || BD_ROLES.has(role)) return 0;
  return 25;
}

function normalizeRevenueTarget(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function normalizeJobType(value) {
  const text = String(value || "").trim().toLowerCase();
  if (text === "c2h" || text.includes("contract to hire") || text.includes("contract-to-hire")) return "C2H";
  if (text === "c2c" || text.includes("contract") || text.includes("corp")) return "C2C";
  return "FTE";
}

function normalizeBillingRateType(value) {
  const text = String(value || "").trim().toLowerCase();
  return text.includes("hour") ? "Hourly" : "Monthly";
}

function formatJobCommercials(job) {
  const jobType = normalizeJobType(job?.jobType);
  if (job?.ctcNotDisclosed) return "Not disclosed";

  if (jobType === "FTE") {
    const min = normalizeNullableNumber(job?.ctcMin);
    const max = normalizeNullableNumber(job?.ctcMax);
    if (min == null && max == null) return "Annual package not set";
    if (min != null && max != null) return `${min}-${max} LPA`;
    return `${min ?? max} LPA`;
  }

  const min = normalizeNullableNumber(job?.rateMin);
  const max = normalizeNullableNumber(job?.rateMax);
  const rateType = normalizeBillingRateType(job?.billingRateType);
  const suffix = rateType === "Hourly" ? "/hr" : "/month";
  if (min == null && max == null) return `${rateType} rate not set`;
  if (min != null && max != null) return `${formatCurrencyCompact(min, job?.currency)}-${formatCurrencyCompact(max, job?.currency)} ${suffix}`;
  return `${formatCurrencyCompact(min ?? max, job?.currency)} ${suffix}`;
}

function normalizeNullableNumber(value) {
  if (value === "" || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatCurrencyCompact(value, currency = "INR") {
  const amount = Number(value || 0);
  if (String(currency || "INR").toUpperCase() === "USD") return `$${amount.toLocaleString("en-US")}`;
  return `₹${amount.toLocaleString("en-IN")}`;
}

function formatPercent(value) {
  const number = Number(value || 0);
  return `${Number.isFinite(number) ? Math.round(number) : 0}%`;
}

function average(values) {
  const numbers = values.map(Number).filter((value) => Number.isFinite(value));
  if (!numbers.length) return 0;
  return numbers.reduce((acc, item) => acc + item, 0) / numbers.length;
}

function progressBar(value) {
  const capped = Math.min(Math.max(Number(value || 0), 0), 100);
  return `<span class="target-bar" aria-label="${Math.round(capped)}% target achieved"><span style="width: ${capped}%"></span></span>`;
}

function horizontalChart(title, subtitle, rows, valueFormatter = null, maxOverride = null) {
  const cleanRows = Array.isArray(rows) ? rows.filter((row) => row && Number.isFinite(Number(row.value))) : [];
  const maxValue = Math.max(Number(maxOverride || 0), ...cleanRows.map((row) => Math.abs(Number(row.value || 0))), 1);

  return `
    <article class="chart-card">
      <div class="chart-card-head">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(subtitle)}</p>
      </div>
      <div class="chart-bars">
        ${
          cleanRows.length
            ? cleanRows
                .map((row) => {
                  const value = Number(row.value || 0);
                  const width = Math.min(Math.max((Math.abs(value) / maxValue) * 100, value !== 0 ? 4 : 0), 100);
                  const displayValue = valueFormatter ? valueFormatter(value) : String(Math.round(value));
                  return `
                    <div class="chart-row">
                      <div class="chart-row-label">
                        <strong>${escapeHtml(row.label || "-")}</strong>
                        <span>${escapeHtml(row.meta || "")}</span>
                      </div>
                      <div class="chart-track ${value < 0 ? "negative" : ""}"><span style="width: ${width}%"></span></div>
                      <b>${escapeHtml(displayValue)}</b>
                    </div>
                  `;
                })
                .join("")
            : `<p class="empty chart-empty">No data available yet.</p>`
        }
      </div>
    </article>
  `;
}

function donutMetric(label, value, total, color = "blue", displayValue = null) {
  const safeTotal = Math.max(Number(total || 0), 1);
  const safeValue = Math.max(Number(value || 0), 0);
  const percent = Math.min(Math.round((safeValue / safeTotal) * 100), 100);

  return `
    <article class="donut-card ${color}">
      <div class="donut-ring" style="--donut-value: ${percent}%">
        <strong>${escapeHtml(displayValue || String(safeValue))}</strong>
      </div>
      <p>${escapeHtml(label)}</p>
    </article>
  `;
}

function formatShortDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function getExecutiveBusinessAnalytics() {
  const quarters = new Map();
  const ta = new Map();
  const clients = new Map();
  let activeContractProjects = 0;
  let completedContractProjects = 0;

  state.placements.filter(isPlacementLinkedToActiveCandidate).forEach((placement) => {
    const recognitionDate = getPlacementRecognitionDate(placement);
    const quarter = getQuarterBucket(recognitionDate);
    const candidate = findById(state.candidates, placement.candidateId);
    const job = findById(state.jobs, placement.jobId);
    const engagementType = getPlacementEngagementType(placement, job, candidate);
    const revenue = getPlacementRevenue(placement);
    const cost = calculatePlacementCost(placement);
    const margin = revenue - cost;

    if (engagementType === "Contractual") {
      if (placement.projectEndDate || placement.endDate) completedContractProjects += 1;
      else activeContractProjects += 1;
    }

    if (quarter) {
      const current = quarters.get(quarter.key) || { ...quarter, revenue: 0, cost: 0, margin: 0, projects: 0 };
      current.revenue += revenue;
      current.cost += cost;
      current.margin += margin;
      current.projects += 1;
      quarters.set(quarter.key, current);
    }

    const recruiter = String(placement.recruiter || candidate?.recruiter || "Unassigned");
    const taRow = ta.get(recruiter) || { recruiter, revenue: 0, cost: 0, margin: 0, projects: 0 };
    taRow.revenue += revenue;
    taRow.cost += cost;
    taRow.margin += margin;
    taRow.projects += 1;
    ta.set(recruiter, taRow);

    const client = findById(state.clients, placement.clientId || "");
    const clientName = String(client?.name || placement.clientName || "Unassigned client — action required");
    const clientKey = String(client?.id || placement.clientId || "unassigned-client");
    const clientRow = clients.get(clientKey) || {
      client: clientName,
      revenue: 0,
      cost: 0,
      margin: 0,
      projects: 0,
      contractualProjects: 0,
      completedContractProjects: 0
    };
    clientRow.revenue += revenue;
    clientRow.cost += cost;
    clientRow.margin += margin;
    clientRow.projects += 1;
    if (engagementType === "Contractual") {
      clientRow.contractualProjects += 1;
      if (placement.projectEndDate || placement.endDate) clientRow.completedContractProjects += 1;
    }
    clients.set(clientKey, clientRow);
  });

  const allSeries = Array.from(quarters.values()).sort((left, right) => left.order - right.order);
  const series = allSeries.slice(-8);
  const latest = series[series.length - 1] || null;
  const priorQuarter = latest ? allSeries.find((item) => item.order === latest.order - 1) || null : null;
  const sameQuarterLastYear = latest ? allSeries.find((item) => item.order === latest.order - 4) || null : null;
  const taRows = Array.from(ta.values())
    .map((row) => ({ ...row, marginPercent: row.revenue ? Math.round((row.margin / row.revenue) * 100) : 0 }))
    .sort((left, right) => right.revenue - left.revenue || left.recruiter.localeCompare(right.recruiter))
    .slice(0, 8);
  const totalClientRevenue = Array.from(clients.values()).reduce((sum, row) => sum + row.revenue, 0);
  const clientRows = Array.from(clients.values())
    .map((row) => ({
      ...row,
      revenueShare: totalClientRevenue ? (row.revenue / totalClientRevenue) * 100 : 0,
      marginPercent: row.revenue ? Math.round((row.margin / row.revenue) * 100) : 0
    }))
    .sort((left, right) => right.revenue - left.revenue || left.client.localeCompare(right.client));

  return {
    series,
    latest,
    qoqRevenue: calculateGrowth(latest?.revenue, priorQuarter?.revenue),
    qoqMargin: calculateGrowth(latest?.margin, priorQuarter?.margin),
    yoyRevenue: calculateGrowth(latest?.revenue, sameQuarterLastYear?.revenue),
    yoyMargin: calculateGrowth(latest?.margin, sameQuarterLastYear?.margin),
    activeContractProjects,
    completedContractProjects,
    taRows,
    clientRows
  };
}

function getQuarterBucket(value) {
  const date = new Date(String(value || ""));
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return { key: `${year}-Q${quarter}`, label: `Q${quarter} ${year}`, order: year * 4 + quarter };
}

function calculateGrowth(current, previous) {
  if (current == null || previous == null) return null;
  const currentValue = Number(current);
  const previousValue = Number(previous);
  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue) || previousValue === 0) return null;
  return ((currentValue - previousValue) / Math.abs(previousValue)) * 100;
}

function formatGrowth(value) {
  if (value == null || !Number.isFinite(Number(value))) return "No comparison available";
  const rounded = Math.round(Number(value));
  return `${rounded >= 0 ? "+" : ""}${rounded}%`;
}

function getPlacementFinanceStartDate(placement, engagementType) {
  return String(
    engagementType === "Contractual"
      ? placement?.projectStartDate || placement?.startDate || ""
      : placement?.recognitionDate || placement?.date || placement?.projectStartDate || ""
  ).slice(0, 10);
}

function getPlacementBillableStartDate(placement) {
  return String(placement?.billableStartDate || placement?.projectStartDate || placement?.startDate || "").slice(0, 10);
}

function getPlacementBillingStatusValue(placement, asOf = getFinanceTodayISO()) {
  const savedStatus = String(placement?.billingStatus || "").trim();
  if (["Not Started", "Active"].includes(savedStatus)) return savedStatus;
  const billableStartDate = getPlacementBillableStartDate(placement);
  return billableStartDate && billableStartDate <= asOf ? "Active" : "Not Started";
}

function isContractBillingEnabled(placement, asOf = getFinanceTodayISO()) {
  const savedStatus = getPlacementBillingStatusValue(placement, asOf);
  if (savedStatus === "Not Started") return false;
  const billableStartDate = getPlacementBillableStartDate(placement);
  if (!billableStartDate) return false;
  return savedStatus === "Active";
}

function getPlacementFinanceEndDate(placement) {
  return String(placement?.closureDate || placement?.projectEndDate || placement?.endDate || "").slice(0, 10);
}

function getFinanceDateParts(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year && month >= 1 && month <= 12 ? { year, month } : null;
}

function getFinanceTodayISO() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function getFinanceMonthKey(value) {
  const date = getFinanceDateParts(value);
  return date ? `${date.year}-${String(date.month).padStart(2, "0")}` : "";
}

function getFinanceMonthLabel(monthKey) {
  const match = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return "Unknown month";
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(new Date(Number(match[1]), Number(match[2]) - 1, 1));
}

function getFinanceMonthsBetween(startDate, endDate) {
  const start = getFinanceMonthKey(startDate);
  const end = getFinanceMonthKey(endDate);
  if (!start || !end || start > end) return [];
  const months = [];
  let [year, month] = start.split("-").map(Number);
  while (`${year}-${String(month).padStart(2, "0")}` <= end && months.length < 600) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month === 13) { month = 1; year += 1; }
  }
  return months;
}

function getFinanceMonthBounds(monthKey) {
  const match = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const finalDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return { startDate: `${match[1]}-${match[2]}-01`, endDate: `${match[1]}-${match[2]}-${String(finalDay).padStart(2, "0")}` };
}

function countFinanceWeekdays(startDate, endDate) {
  if (!startDate || !endDate || startDate > endDate) return 0;
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  let total = 0;
  while (cursor <= end) {
    const day = cursor.getUTCDay();
    if (day >= 1 && day <= 5) total += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return total;
}

function getContractWorkdayContext(placement, monthKey, asOf = getFinanceTodayISO()) {
  const bounds = getFinanceMonthBounds(monthKey);
  const startDate = getPlacementBillableStartDate(placement);
  const closureDate = getPlacementFinanceEndDate(placement);
  if (!bounds || !startDate) return { standardWorkingDays: 0, eligibleWorkingDays: 0, actualWorkedDays: 0, isFinal: false, isManual: false };
  const activeEnd = closureDate && closureDate < asOf ? closureDate : asOf;
  const windowStart = startDate > bounds.startDate ? startDate : bounds.startDate;
  const windowEnd = activeEnd < bounds.endDate ? activeEnd : bounds.endDate;
  const standardWorkingDays = countFinanceWeekdays(bounds.startDate, bounds.endDate);
  const eligibleWorkingDays = countFinanceWeekdays(windowStart, windowEnd);
  const savedWorkedDays = getPlacementActualWorkedDays(placement, monthKey);
  const actualWorkedDays = savedWorkedDays === null ? eligibleWorkingDays : Math.min(savedWorkedDays, eligibleWorkingDays);
  const isFinal = Boolean(savedWorkedDays !== null || (closureDate && closureDate < bounds.startDate));
  return { standardWorkingDays, eligibleWorkingDays, actualWorkedDays, isFinal, isManual: savedWorkedDays !== null };
}

function getContractMonthlyRunRate(placement, monthKey, asOf = getFinanceTodayISO()) {
  const bounds = getFinanceMonthBounds(monthKey);
  const startDate = getPlacementBillableStartDate(placement);
  const closureDate = getPlacementFinanceEndDate(placement);
  if (!bounds || !startDate || startDate > bounds.endDate) {
    return { eligibleWorkingDays: 0, elapsedEligibleWorkingDays: 0, actualWorkedDays: 0, billableDayPace: 0, projectedWorkedDays: 0, isComplete: false };
  }

  const contractMonthStart = startDate > bounds.startDate ? startDate : bounds.startDate;
  const contractMonthEnd = closureDate && closureDate < bounds.endDate ? closureDate : bounds.endDate;
  if (contractMonthEnd < contractMonthStart) {
    return { eligibleWorkingDays: 0, elapsedEligibleWorkingDays: 0, actualWorkedDays: 0, billableDayPace: 0, projectedWorkedDays: 0, isComplete: true };
  }

  const elapsedEnd = asOf < contractMonthEnd ? asOf : contractMonthEnd;
  const eligibleWorkingDays = countFinanceWeekdays(contractMonthStart, contractMonthEnd);
  const elapsedEligibleWorkingDays = countFinanceWeekdays(contractMonthStart, elapsedEnd);
  const recorded = getContractWorkdayContext(placement, monthKey, asOf);
  const actualWorkedDays = Math.min(recorded.actualWorkedDays, elapsedEligibleWorkingDays);
  const billableDayPace = elapsedEligibleWorkingDays ? actualWorkedDays / elapsedEligibleWorkingDays : 0;
  const isComplete = elapsedEnd >= contractMonthEnd;
  const projectedWorkedDays = !elapsedEligibleWorkingDays
    ? 0
    : isComplete
    ? actualWorkedDays
    : Math.min(eligibleWorkingDays, actualWorkedDays * (eligibleWorkingDays / elapsedEligibleWorkingDays));
  return { eligibleWorkingDays, elapsedEligibleWorkingDays, actualWorkedDays, billableDayPace, projectedWorkedDays, isComplete };
}

function getFinancePeriod(value) {
  const date = getFinanceDateParts(value);
  if (!date) return null;
  const financialYearStart = date.month >= 4 ? date.year : date.year - 1;
  const quarter = Math.floor(((date.month + 8) % 12) / 3) + 1;
  const monthKey = `${date.year}-${String(date.month).padStart(2, "0")}`;
  return {
    financialYearStart,
    financialYearLabel: `FY ${financialYearStart}–${String(financialYearStart + 1).slice(-2)}`,
    quarter,
    quarterKey: `fq:${financialYearStart}:${quarter}`,
    quarterLabel: `FY ${financialYearStart}–${String(financialYearStart + 1).slice(-2)} · Q${quarter}`,
    monthKey,
    monthLabel: getFinanceMonthLabel(monthKey),
    order: date.year * 12 + date.month
  };
}

function getFinanceCurrentMonthKey(asOf = getFinanceTodayISO()) {
  return getFinanceMonthKey(asOf);
}

function getPreviousFinanceMonthKey(asOf = getFinanceTodayISO()) {
  const date = getFinanceDateParts(asOf);
  if (!date) return "";
  const previous = new Date(date.year, date.month - 2, 1);
  return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
}

function getPreviousFinanceQuarterKey(asOf = getFinanceTodayISO()) {
  const period = getFinancePeriod(asOf);
  if (!period) return "";
  const financialYear = period.quarter === 1 ? period.financialYearStart - 1 : period.financialYearStart;
  const quarter = period.quarter === 1 ? 4 : period.quarter - 1;
  return `fq:${financialYear}:${quarter}`;
}

function isFinanceEntryInPeriod(entry, period = "all", asOf = getFinanceTodayISO()) {
  const current = getFinancePeriod(asOf);
  const currentMonthKey = getFinanceCurrentMonthKey(asOf);
  if (period === "all") return true;
  if (period === "current-month") return entry.monthKey === currentMonthKey;
  if (period === "previous-month") return entry.monthKey === getPreviousFinanceMonthKey(asOf);
  if (period === "current-quarter") return entry.quarterKey === current?.quarterKey;
  if (period === "previous-quarter") return entry.quarterKey === getPreviousFinanceQuarterKey(asOf);
  if (period === "fytd") return entry.financialYearStart === current?.financialYearStart && entry.recognitionDate <= asOf;
  return period === `fy:${entry.financialYearStart}` || period === entry.quarterKey || period === `fm:${entry.monthKey}`;
}

function getAnalyticsPeriodBounds(period = "all", asOf = getFinanceTodayISO()) {
  const current = getFinancePeriod(asOf);
  if (!current) return { startDate: "0001-01-01", endDate: asOf };
  if (period === "all") return { startDate: "0001-01-01", endDate: "9999-12-31" };
  if (period === "fytd") return { startDate: `${current.financialYearStart}-04-01`, endDate: asOf };
  if (period === "current-month" || period === "previous-month" || String(period).startsWith("fm:")) {
    const month = period === "current-month" ? current.monthKey : period === "previous-month" ? getPreviousFinanceMonthKey(asOf) : String(period).slice(3);
    return getFinanceMonthBounds(month) || { startDate: asOf, endDate: asOf };
  }
  if (period === "current-quarter" || period === "previous-quarter" || String(period).startsWith("fq:")) {
    const key = period === "current-quarter" ? current.quarterKey : period === "previous-quarter" ? getPreviousFinanceQuarterKey(asOf) : period;
    const months = getFinanceQuarterMonthKeys(key);
    return months.length ? { startDate: getFinanceMonthBounds(months[0]).startDate, endDate: getFinanceMonthBounds(months[2]).endDate } : { startDate: asOf, endDate: asOf };
  }
  if (String(period).startsWith("fy:")) {
    const year = Number(String(period).slice(3));
    if (Number.isInteger(year) && year > 0) return { startDate: `${year}-04-01`, endDate: `${year + 1}-03-31` };
  }
  return { startDate: asOf, endDate: asOf };
}

function matchesAnalyticsLifecycle(row, status, basis, bounds) {
  if (status === "all") return true;
  if (row.engagementType !== "Contractual") return false;
  if (basis !== "period") return row.contractStatus === status;
  if (status === "Closed") return Boolean(row.endDate && row.endDate >= bounds.startDate && row.endDate <= bounds.endDate);
  if (status === "Scheduled") return Boolean(!row.billingEnabled || !row.startDate || row.startDate > bounds.endDate) && !(row.endDate && row.endDate < bounds.startDate);
  if (status === "Active") return Boolean(row.billingEnabled && row.startDate && row.startDate <= bounds.endDate && (!row.endDate || row.endDate >= bounds.startDate));
  return false;
}

function getPlacementFinanceIssues(row, period, asOf) {
  const placement = row.placement || {};
  const issues = [];
  if (placement._missingPlacement) issues.push("placement details");
  if (!placement._missingPlacement && state.placements.filter((item) => String(item.candidateId) === row.candidateId).length > 1) issues.push("multiple placements");
  if (!row.clientId || !findById(state.clients, row.clientId)) issues.push("client");
  if (!row.plannedStartDate) issues.push("start date");
  if (row.engagementType === "Contractual") {
    if (!placement.billableStartDate) issues.push("billable start");
    if (!row.endDate) issues.push("open end date");
    const bounds = getAnalyticsPeriodBounds(period, asOf);
    const lastMonth = bounds.endDate < asOf ? bounds.endDate : asOf;
    const months = getFinanceMonthsBetween(row.startDate, lastMonth);
    if (row.billingEnabled && months.some((month) => isFinanceEntryInPeriod({ ...getFinancePeriod(`${month}-01`), recognitionDate: `${month}-01` }, period, asOf) && (!row.endDate || month <= getFinanceMonthKey(row.endDate)) && getPlacementActualWorkedDays(placement, month) === null)) issues.push("actual workdays");
  }
  const rate = getPlacementFinanceRate(placement, row.engagementType, row.startDate || asOf);
  if (!rate.revenue) issues.push("revenue rate");
  const savedCost = row.engagementType === "Contractual" ? placement.monthlyCost ?? placement.cost : placement.oneTimeCost ?? placement.cost;
  if (savedCost == null || String(savedCost).trim() === "") issues.push("delivery cost");
  return issues;
}

function getFinancePeriodLabel(period = "all", asOf = getFinanceTodayISO()) {
  const current = getFinancePeriod(asOf);
  if (period === "current-month") return `${getFinanceMonthLabel(getFinanceCurrentMonthKey(asOf))} (current month)`;
  if (period === "previous-month") return `${getFinanceMonthLabel(getPreviousFinanceMonthKey(asOf))} (previous month)`;
  if (period === "current-quarter") return `${current?.quarterLabel || "Current quarter"} (current quarter)`;
  if (period === "previous-quarter") {
    const [financialYear, quarter] = getPreviousFinanceQuarterKey(asOf).replace("fq:", "").split(":");
    return financialYear ? `FY ${financialYear}–${String(Number(financialYear) + 1).slice(-2)} · Q${quarter} (previous quarter)` : "Previous quarter";
  }
  if (period === "fytd") return `${current?.financialYearLabel || "Current financial year"} to date`;
  if (period === "all") return "All financial history";
  if (String(period).startsWith("fm:")) return getFinanceMonthLabel(String(period).slice(3));
  if (String(period).startsWith("fq:")) {
    const [, financialYear, quarter] = String(period).split(":");
    return financialYear ? `FY ${financialYear}–${String(Number(financialYear) + 1).slice(-2)} · Q${quarter}` : "Selected quarter";
  }
  if (String(period).startsWith("fy:")) {
    const financialYear = String(period).slice(3);
    return financialYear ? `FY ${financialYear}–${String(Number(financialYear) + 1).slice(-2)}` : "Selected financial year";
  }
  return period;
}

function getPlacementFinanceRate(placement, engagementType, effectiveDate) {
  const fallbackRevenue = Number(engagementType === "Contractual" ? placement?.monthlyRevenue ?? placement?.revenue : placement?.oneTimeRevenue ?? placement?.revenue) || 0;
  const fallbackCost = Number(engagementType === "Contractual" ? placement?.monthlyCost ?? placement?.cost : placement?.oneTimeCost ?? placement?.cost) || 0;
  const history = (Array.isArray(placement?.rateHistory) ? placement.rateHistory : [])
    .map((item) => ({ effectiveDate: String(item?.effectiveDate || "").slice(0, 10), revenue: normalizeMoneyValue(item?.revenue), cost: normalizeMoneyValue(item?.cost) }))
    .filter((item) => getFinanceDateParts(item.effectiveDate))
    .sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
  const defaultRate = { effectiveDate: getPlacementFinanceStartDate(placement, engagementType) || getFinanceTodayISO(), revenue: fallbackRevenue, cost: fallbackCost };
  return history.filter((item) => item.effectiveDate <= effectiveDate).at(-1) || history[0] || defaultRate;
}

function getFinanceContractStatus(placement, engagementType, asOf = getFinanceTodayISO()) {
  if (engagementType !== "Contractual") return "FTE";
  const startDate = getPlacementBillableStartDate(placement);
  const endDate = getPlacementFinanceEndDate(placement);
  if (endDate && endDate < asOf) return "Closed";
  if (!isContractBillingEnabled(placement, asOf) || startDate > asOf) return "Scheduled";
  return "Active";
}

function getFinancePlacementScopeRows(asOf = getFinanceTodayISO()) {
  const placements = state.placements.filter(isPlacementLinkedToActiveCandidate);
  const linkedCandidates = new Set(placements.map((placement) => String(placement.candidateId)));
  const missing = state.candidates.filter((candidate) => !isCandidateDeleted(candidate) && candidate.stage === "Onboarded" && !linkedCandidates.has(String(candidate.id))).map((candidate) => ({ id: `missing:${candidate.id}`, candidateId: candidate.id, jobId: candidate.jobId || "", recruiter: candidate.recruiter || "", _missingPlacement: true }));
  return [...placements, ...missing].map((placement) => {
    const candidate = findById(state.candidates, placement.candidateId);
    const job = findById(state.jobs, placement.jobId || candidate?.jobId);
    const engagementType = getPlacementEngagementType(placement, job, candidate);
    const client = findById(state.clients, placement.clientId || "");
    const owner = state.users.find((user) => [user.name, user.email].some((value) => normalizePersonKey(value) === normalizePersonKey(placement.recruiter || candidate?.recruiter)));
    const billingEnabled = engagementType !== "Contractual" || isContractBillingEnabled(placement, asOf);
    return {
      placementId: String(placement.id), placement, candidateId: String(placement.candidateId || ""), candidateName: String(candidate?.name || placement.candidateId || "Unknown candidate"),
      clientId: String(placement.clientId || ""), clientName: String(client?.name || placement.clientName || "Unassigned client — action required"),
      recruiter: String(placement.recruiter || candidate?.recruiter || "Unassigned"), team: String(owner?.team || "Unassigned"), jobId: String(job?.id || placement.jobId || candidate?.jobId || ""), jobTitle: String(job?.title || "Unassigned job"), engagementType,
      contractStatus: getFinanceContractStatus(placement, engagementType, asOf), startDate: engagementType === "Contractual" ? getPlacementBillableStartDate(placement) : getPlacementFinanceStartDate(placement, engagementType), plannedStartDate: getPlacementFinanceStartDate(placement, engagementType), endDate: getPlacementFinanceEndDate(placement),
      billingEnabled, isOnboarded: candidate?.stage === "Onboarded"
    };
  });
}

function buildFinanceLedger() {
  const now = getFinanceTodayISO();
  return getFinancePlacementScopeRows(now).flatMap((shared) => {
    const { placement, engagementType } = shared;
    if (!shared.isOnboarded || (engagementType === "Contractual" && !shared.billingEnabled)) return [];
    if (engagementType === "Contractual") {
      const actualEnd = shared.endDate && shared.endDate < now ? shared.endDate : now;
      return getFinanceMonthsBetween(shared.startDate, actualEnd).map((monthKey) => {
        const rate = getPlacementFinanceRate(placement, engagementType, `${monthKey}-01`);
        const period = getFinancePeriod(`${monthKey}-01`);
        const workdays = getContractWorkdayContext(placement, monthKey, now);
        const dailyRevenue = workdays.standardWorkingDays ? rate.revenue / workdays.standardWorkingDays : 0;
        const dailyCost = workdays.standardWorkingDays ? rate.cost / workdays.standardWorkingDays : 0;
        const revenue = Math.round(dailyRevenue * workdays.actualWorkedDays);
        const cost = Math.round(dailyCost * workdays.actualWorkedDays);
        return {
          ...shared,
          recognitionDate: `${monthKey}-01`,
          revenue,
          cost,
          margin: revenue - cost,
          monthlyRevenue: rate.revenue,
          monthlyCost: rate.cost,
          dailyRevenue,
          dailyCost,
          ...workdays,
          ...period
        };
      }).filter((entry) => entry.financialYearLabel);
    }
    if (!shared.startDate || shared.startDate > now) return [];
    const period = getFinancePeriod(shared.startDate);
    if (!period) return [];
    const rate = getPlacementFinanceRate(placement, engagementType, shared.startDate);
    return [{ ...shared, recognitionDate: shared.startDate, revenue: rate.revenue, cost: rate.cost, margin: rate.revenue - rate.cost, ...period }];
  });
}

function getMonthlyRunRateForecast(ledger, placementIds, asOf = getFinanceTodayISO(), forecastContracts = []) {
  const monthKey = getFinanceCurrentMonthKey(asOf);
  const bounds = getFinanceMonthBounds(monthKey);
  const currentEntries = ledger.filter((entry) => placementIds.has(entry.placementId) && entry.monthKey === monthKey);
  const c2cEntries = currentEntries.filter((entry) => entry.engagementType === "Contractual");
  const fteEntries = currentEntries.filter((entry) => entry.engagementType === "FTE");
  const activeC2C = c2cEntries.map((entry) => {
    const rate = getPlacementFinanceRate(entry.placement, entry.engagementType, `${monthKey}-01`);
    const runRate = getContractMonthlyRunRate(entry.placement, monthKey, asOf);
    const dailyRevenue = entry.standardWorkingDays ? rate.revenue / entry.standardWorkingDays : 0;
    const dailyCost = entry.standardWorkingDays ? rate.cost / entry.standardWorkingDays : 0;
    const revenue = Math.round(dailyRevenue * runRate.projectedWorkedDays);
    const cost = Math.round(dailyCost * runRate.projectedWorkedDays);
    return { ...entry, ...runRate, projectedRevenue: revenue, projectedCost: cost, projectedMargin: revenue - cost };
  });
  const startedPlacementIds = new Set(c2cEntries.map((entry) => entry.placementId));
  const scheduledC2C = (forecastContracts || [])
    .filter((row) => row.contractStatus === "Scheduled" && !startedPlacementIds.has(row.placementId) && row.startDate <= bounds?.endDate)
    .map((row) => {
      const projection = getC2CFutureMonthForecast(row.placement, monthKey, asOf);
      return {
        ...row,
        standardWorkingDays: countFinanceWeekdays(bounds.startDate, bounds.endDate),
        eligibleWorkingDays: projection.eligibleWorkingDays,
        elapsedEligibleWorkingDays: 0,
        actualWorkedDays: 0,
        billableDayPace: projection.billableDayPace,
        projectedWorkedDays: projection.eligibleWorkingDays,
        isComplete: false,
        isScheduled: true,
        projectedRevenue: projection.revenue,
        projectedCost: projection.cost,
        projectedMargin: projection.margin
      };
    });
  const c2c = [...activeC2C, ...scheduledC2C];
  const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
  const recognisedRevenue = sum(currentEntries, "revenue");
  const recognisedCost = sum(currentEntries, "cost");
  const fteRevenue = sum(fteEntries, "revenue");
  const fteCost = sum(fteEntries, "cost");
  const projectedRevenue = fteRevenue + sum(c2c, "projectedRevenue");
  const projectedCost = fteCost + sum(c2c, "projectedCost");
  const elapsedEligibleWorkingDays = sum(activeC2C, "elapsedEligibleWorkingDays");
  const actualWorkedDays = sum(activeC2C, "actualWorkedDays");
  return {
    monthKey,
    monthLabel: getFinanceMonthLabel(monthKey),
    revenue: projectedRevenue,
    cost: projectedCost,
    margin: projectedRevenue - projectedCost,
    remainingRevenue: projectedRevenue - recognisedRevenue,
    remainingCost: projectedCost - recognisedCost,
    remainingMargin: (projectedRevenue - projectedCost) - (recognisedRevenue - recognisedCost),
    billableDayPace: elapsedEligibleWorkingDays ? (actualWorkedDays / elapsedEligibleWorkingDays) * 100 : 0,
    hasPace: elapsedEligibleWorkingDays > 0,
    projectedContracts: c2c.filter((entry) => !entry.isComplete).length,
    forecastRows: c2c,
    recognisedRevenue,
    recognisedCost
  };
}

function getFinanceMonthKeyOffset(monthKey, offset) {
  const match = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return "";
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + Number(offset || 0), 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getNextFinanceMonthKey(asOf = getFinanceTodayISO()) {
  return getFinanceMonthKeyOffset(getFinanceCurrentMonthKey(asOf), 1);
}

function getFinanceYearEndDate(asOf = getFinanceTodayISO()) {
  const period = getFinancePeriod(asOf);
  return period ? `${period.financialYearStart + 1}-03-31` : "";
}

function getFinanceQuarterMonthKeys(quarterKey) {
  const [, financialYear, quarter] = String(quarterKey || "").split(":");
  const startYear = Number(financialYear);
  const quarterNumber = Number(quarter);
  if (!Number.isInteger(startYear) || ![1, 2, 3, 4].includes(quarterNumber)) return [];
  const startMonth = [4, 7, 10, 1][quarterNumber - 1];
  const year = quarterNumber === 4 ? startYear + 1 : startYear;
  const firstMonth = `${year}-${String(startMonth).padStart(2, "0")}`;
  return [0, 1, 2].map((offset) => getFinanceMonthKeyOffset(firstMonth, offset));
}

function getNextFinanceQuarterKey(asOf = getFinanceTodayISO()) {
  const current = getFinancePeriod(asOf);
  if (!current) return "";
  const financialYear = current.quarter === 4 ? current.financialYearStart + 1 : current.financialYearStart;
  const quarter = current.quarter === 4 ? 1 : current.quarter + 1;
  return `fq:${financialYear}:${quarter}`;
}

function getContractForecastBillablePace(placement, asOf = getFinanceTodayISO()) {
  const runRate = getContractMonthlyRunRate(placement, getFinanceCurrentMonthKey(asOf), asOf);
  if (!runRate.elapsedEligibleWorkingDays) return 1;
  return Math.max(0, Math.min(1, runRate.billableDayPace));
}

function getC2CFutureMonthForecast(placement, monthKey, asOf = getFinanceTodayISO()) {
  const bounds = getFinanceMonthBounds(monthKey);
  const startDate = getPlacementBillableStartDate(placement);
  const endDate = getPlacementFinanceEndDate(placement);
  if (!bounds || !startDate || startDate > bounds.endDate || (endDate && endDate < bounds.startDate)) {
    return { placementId: String(placement?.id || ""), monthKey, revenue: 0, cost: 0, margin: 0, eligibleWorkingDays: 0, billableDayPace: 0 };
  }

  const windowStart = startDate > bounds.startDate ? startDate : bounds.startDate;
  const windowEnd = endDate && endDate < bounds.endDate ? endDate : bounds.endDate;
  const eligibleWorkingDays = countFinanceWeekdays(windowStart, windowEnd);
  const standardWorkingDays = countFinanceWeekdays(bounds.startDate, bounds.endDate);
  const rate = getPlacementFinanceRate(placement, "Contractual", `${monthKey}-01`);
  const billableDayPace = getContractForecastBillablePace(placement, asOf);
  const revenue = standardWorkingDays ? Math.round((rate.revenue / standardWorkingDays) * eligibleWorkingDays * billableDayPace) : 0;
  const cost = standardWorkingDays ? Math.round((rate.cost / standardWorkingDays) * eligibleWorkingDays * billableDayPace) : 0;
  return { placementId: String(placement?.id || ""), monthKey, revenue, cost, margin: revenue - cost, eligibleWorkingDays, billableDayPace };
}

function getC2CFutureForecastTotals(contracts, monthKeys, asOf = getFinanceTodayISO()) {
  const entries = (contracts || []).flatMap((contract) => monthKeys.map((monthKey) => getC2CFutureMonthForecast(contract.placement, monthKey, asOf)));
  const total = entries.reduce((sum, entry) => ({ revenue: sum.revenue + entry.revenue, cost: sum.cost + entry.cost, margin: sum.margin + entry.margin }), { revenue: 0, cost: 0, margin: 0 });
  return { entries, ...total };
}

function getFinanceForecast(finance, asOf = getFinanceTodayISO()) {
  const currentMonthKey = getFinanceCurrentMonthKey(asOf);
  const nextMonthKey = getNextFinanceMonthKey(asOf);
  const fyEndDate = getFinanceYearEndDate(asOf);
  const fyEndMonthKey = getFinanceMonthKey(fyEndDate);
  const expectedMonthKeys = getFinanceMonthsBetween(currentMonthKey, fyEndMonthKey);
  const futureMonthKeys = expectedMonthKeys.filter((monthKey) => monthKey > currentMonthKey);
  const future = getC2CFutureForecastTotals(finance.forecastContracts, futureMonthKeys, asOf);
  const nextMonth = getC2CFutureForecastTotals(finance.forecastContracts, [nextMonthKey], asOf);
  const nextQuarterKey = getNextFinanceQuarterKey(asOf);
  const nextQuarterMonths = getFinanceQuarterMonthKeys(nextQuarterKey);
  const nextQuarter = getC2CFutureForecastTotals(finance.forecastContracts, nextQuarterMonths, asOf);
  const placementIds = new Set(finance.placements.map((row) => row.placementId));
  const currentPeriod = getFinancePeriod(asOf);
  const fyActual = finance.ledger
    .filter((entry) => placementIds.has(entry.placementId) && entry.financialYearStart === currentPeriod?.financialYearStart && entry.recognitionDate <= asOf)
    .reduce((sum, entry) => ({ revenue: sum.revenue + entry.revenue, cost: sum.cost + entry.cost, margin: sum.margin + entry.margin }), { revenue: 0, cost: 0, margin: 0 });
  const remaining = {
    revenue: finance.runRate.remainingRevenue + future.revenue,
    cost: finance.runRate.remainingCost + future.cost,
    margin: finance.runRate.remainingMargin + future.margin
  };
  const quarterRows = [...new Set(expectedMonthKeys.map((monthKey) => getFinancePeriod(`${monthKey}-01`)?.quarterKey).filter(Boolean))].map((quarterKey) => {
    const months = expectedMonthKeys.filter((monthKey) => getFinancePeriod(`${monthKey}-01`)?.quarterKey === quarterKey);
    const pastActual = finance.ledger
      .filter((entry) => placementIds.has(entry.placementId) && entry.quarterKey === quarterKey && entry.monthKey < currentMonthKey)
      .reduce((sum, entry) => ({ revenue: sum.revenue + entry.revenue, cost: sum.cost + entry.cost, margin: sum.margin + entry.margin }), { revenue: 0, cost: 0, margin: 0 });
    const currentMonth = months.includes(currentMonthKey)
      ? { revenue: finance.runRate.revenue, cost: finance.runRate.cost, margin: finance.runRate.margin }
      : { revenue: 0, cost: 0, margin: 0 };
    const futureQuarter = getC2CFutureForecastTotals(finance.forecastContracts, months.filter((monthKey) => monthKey > currentMonthKey), asOf);
    const revenue = pastActual.revenue + currentMonth.revenue + futureQuarter.revenue;
    const cost = pastActual.cost + currentMonth.cost + futureQuarter.cost;
    const period = getFinancePeriod(`${months[0]}-01`);
    return {
      key: quarterKey,
      label: period?.quarterLabel || "Financial quarter",
      actualRevenue: pastActual.revenue,
      runRateRevenue: currentMonth.revenue + futureQuarter.revenue,
      revenue,
      cost,
      margin: revenue - cost,
      activeContracts: new Set(futureQuarter.entries.filter((entry) => entry.revenue || entry.cost).map((entry) => entry.placementId)).size
    };
  });
  const openEndedContracts = finance.forecastContracts.filter((entry) => !entry.endDate).length;
  const contractsEndingInFy = finance.forecastContracts.filter((entry) => entry.endDate && entry.endDate >= asOf && entry.endDate <= fyEndDate).length;
  return {
    nextMonth: { ...nextMonth, monthKey: nextMonthKey, monthLabel: getFinanceMonthLabel(nextMonthKey) },
    nextQuarter: { ...nextQuarter, key: nextQuarterKey, label: getFinancePeriod(`${nextQuarterMonths[0]}-01`)?.quarterLabel || "Next financial quarter" },
    fyEndDate,
    financialYearLabel: currentPeriod?.financialYearLabel || "Current financial year",
    actual: fyActual,
    remaining,
    expected: { revenue: fyActual.revenue + remaining.revenue, cost: fyActual.cost + remaining.cost, margin: fyActual.margin + remaining.margin },
    quarterRows,
    openEndedContracts,
    contractsEndingInFy
  };
}

function getFinanceContext(options = {}) {
  const asOf = options.asOf || getFinanceTodayISO();
  const selectedPeriod = options.period || ui.revenue.period;
  const ignoreFilters = Boolean(options.ignoreFilters);
  const ledger = buildFinanceLedger();
  const bounds = getAnalyticsPeriodBounds(selectedPeriod, asOf);
  const scopeRows = getFinancePlacementScopeRows(asOf).filter((row) => row.isOnboarded).map((row) => ({ ...row, issues: getPlacementFinanceIssues(row, selectedPeriod, asOf) }));
  const matchesScope = (row) => {
    if (!ignoreFilters) {
      if (ui.revenue.clientId !== "all" && row.clientId !== ui.revenue.clientId) return false;
      if (ui.revenue.recruiter !== "all" && row.recruiter !== ui.revenue.recruiter) return false;
      if (ui.revenue.team !== "all" && row.team !== ui.revenue.team) return false;
      if (ui.revenue.candidateId !== "all" && row.candidateId !== ui.revenue.candidateId) return false;
      if (ui.revenue.placementType !== "all" && row.engagementType !== ui.revenue.placementType) return false;
      if (!matchesAnalyticsLifecycle(row, ui.revenue.contractStatus, ui.revenue.statusBasis, bounds)) return false;
      if (ui.revenue.issue !== "all" && !row.issues.includes(ui.revenue.issue)) return false;
      if (ui.search && !`${row.candidateName} ${row.clientName} ${row.recruiter} ${row.jobTitle}`.toLowerCase().includes(ui.search)) return false;
    }
    // Missing dates remain visible for correction; otherwise show deployments
    // that overlap the report period, including contracts now closed.
    if (selectedPeriod === "all" || !row.startDate) return true;
    if (row.engagementType === "FTE") return row.startDate >= bounds.startDate && row.startDate <= bounds.endDate;
    return row.startDate <= bounds.endDate && (!row.endDate || row.endDate >= bounds.startDate);
  };
  const scopedRows = scopeRows.filter(matchesScope);
  const placementIds = new Set(scopedRows.map((row) => row.placementId));
  const entries = ledger.filter((entry) => placementIds.has(entry.placementId) && isFinanceEntryInPeriod(entry, selectedPeriod, asOf));
  const total = entries.reduce((sum, entry) => ({ revenue: sum.revenue + entry.revenue, cost: sum.cost + entry.cost, margin: sum.margin + entry.margin }), { revenue: 0, cost: 0, margin: 0 });
  const aggregate = (key, label) => {
    const rows = new Map();
    entries.forEach((entry) => {
      const value = entry[key];
      const row = rows.get(value) || { key: value, label: entry[label], order: entry.order, revenue: 0, cost: 0, margin: 0, placements: new Set(), candidates: new Set() };
      row.revenue += entry.revenue; row.cost += entry.cost; row.margin += entry.margin; row.order = Math.max(row.order, entry.order); row.placements.add(entry.placementId); row.candidates.add(entry.candidateId); rows.set(value, row);
    });
    return Array.from(rows.values()).map((row) => ({ ...row, projects: row.placements.size, candidates: row.candidates.size, marginPercent: row.revenue ? (row.margin / row.revenue) * 100 : 0 }));
  };
  const months = aggregate("monthKey", "monthLabel").sort((left, right) => left.order - right.order);
  const quarters = aggregate("quarterKey", "quarterLabel").sort((left, right) => left.order - right.order);
  const clients = aggregate("clientId", "clientName").map((row) => ({ ...row, revenueShare: total.revenue ? (row.revenue / total.revenue) * 100 : 0 })).sort((left, right) => right.revenue - left.revenue);
  const tas = aggregate("recruiter", "recruiter").sort((left, right) => right.revenue - left.revenue);
  const selectedByPlacement = new Map();
  entries.forEach((entry) => { const row = selectedByPlacement.get(entry.placementId) || { revenue: 0, cost: 0, months: 0 }; row.revenue += entry.revenue; row.cost += entry.cost; row.months += 1; selectedByPlacement.set(entry.placementId, row); });
  const placements = scopedRows.map((row) => {
    const selected = selectedByPlacement.get(row.placementId) || { revenue: 0, cost: 0, months: 0 };
    const lifetimeRevenue = ledger.filter((entry) => entry.placementId === row.placementId).reduce((sum, entry) => sum + entry.revenue, 0);
    return { ...row, ...selected, lifetimeRevenue };
  }).sort((left, right) => right.revenue - left.revenue || left.candidateName.localeCompare(right.candidateName));
  const activeContracts = scopedRows.filter((row) => row.isOnboarded && row.engagementType === "Contractual" && row.billingEnabled && row.contractStatus === "Active");
  const forecastContracts = scopedRows.filter((row) => row.isOnboarded && row.engagementType === "Contractual" && row.billingEnabled && (row.contractStatus === "Active" || row.contractStatus === "Scheduled"));
  const activeDeployedCandidates = scopedRows.filter((row) => row.isOnboarded && (row.contractStatus === "Active" || (row.engagementType === "FTE" && row.startDate && row.startDate <= asOf)));
  const activeMrr = activeContracts.reduce((sum, row) => sum + getPlacementFinanceRate(row.placement, row.engagementType, asOf).revenue, 0);
  const runRate = getMonthlyRunRateForecast(ledger, placementIds, asOf, forecastContracts);
  const qualityIssues = scopedRows.flatMap((row) => row.issues.map((issue) => `${row.candidateName}: ${issue}`));
  const financialYears = [...new Set(ledger.map((entry) => entry.financialYearStart))].sort((a, b) => b - a);
  const periodOptions = { financialYears, quarters: [...new Map(ledger.map((entry) => [entry.quarterKey, entry])).values()].sort((a,b) => b.order-a.order), months: [...new Map(ledger.map((entry) => [entry.monthKey, entry])).values()].sort((a,b) => b.order-a.order) };
  const latest = quarters.at(-1) || null;
  const latestParts = String(latest?.key || "").split(":");
  const sameQuarterLastYear = latestParts.length === 3 ? quarters.find((row) => row.key === `fq:${Number(latestParts[1]) - 1}:${latestParts[2]}`) : null;
  return {
    ledger, entries, total, months, quarters, clients, tas, placements, scopeRows, activeContracts, forecastContracts, activeDeployedCandidates, activeMrr, runRate, qualityIssues,
    periodOptions, latest, selectedPeriod, selectedPeriodLabel: getFinancePeriodLabel(selectedPeriod, asOf), asOf,
    qoqRevenue: calculateGrowth(latest?.revenue, quarters.at(-2)?.revenue), yoyRevenue: calculateGrowth(latest?.revenue, sameQuarterLastYear?.revenue)
  };
}

function renderExecutiveBusinessGrowth() {
  if (!canCurrentUserAccessExecutiveFinance()) return "";
  const analytics = getExecutiveBusinessAnalytics();
  const latestLabel = analytics.latest?.label || "No completed quarter";
  const revenueRows = [...analytics.series].reverse().map((row) => ({ label: row.label, value: row.revenue, meta: `${row.projects} project${row.projects === 1 ? "" : "s"}` }));
  const marginRows = [...analytics.series].reverse().map((row) => ({ label: row.label, value: row.margin, meta: formatCurrency(row.margin) }));
  const taRows = analytics.taRows.map((row) => ({ label: row.recruiter, value: row.revenue, meta: `${row.projects} project${row.projects === 1 ? "" : "s"} · ${formatPercent(row.marginPercent)} margin` }));
  const clientRows = analytics.clientRows.map((row) => ({
    label: row.client,
    value: row.revenue,
    meta: `${formatPercent(row.revenueShare)} of revenue · ${row.projects} project${row.projects === 1 ? "" : "s"} · ${formatPercent(row.marginPercent)} margin`
  }));
  const topClient = analytics.clientRows[0] || null;

  return `
    <section class="panel executive-growth-panel">
      <div class="section-heading-row">
        <div>
          <p class="panel-kicker">CEO & Managing Director only</p>
          <h2 class="panel-title">Executive Business Growth</h2>
          <p class="panel-subtitle">Actual placement revenue and delivery margin by completed recognition date. The latest period is ${escapeHtml(latestLabel)}.</p>
        </div>
        <span class="executive-access-badge">Executive finance</span>
      </div>
      <div class="metrics-grid executive-growth-metrics">
        ${metricCard(`${latestLabel} Revenue`, formatCurrency(analytics.latest?.revenue || 0))}
        ${metricCard("Revenue QoQ", formatGrowth(analytics.qoqRevenue))}
        ${metricCard("Revenue YoY", formatGrowth(analytics.yoyRevenue))}
        ${metricCard("Margin QoQ", formatGrowth(analytics.qoqMargin))}
        ${metricCard("Top Client Revenue Share", topClient ? formatPercent(topClient.revenueShare) : "No client data")}
        ${metricCard("Active Contract Projects", analytics.activeContractProjects)}
        ${metricCard("Completed Contract Projects", analytics.completedContractProjects)}
      </div>
      <div class="graph-grid executive-growth-charts">
        ${horizontalChart("Quarterly Revenue", "Actual revenue by recognition quarter", revenueRows, formatCurrency)}
        ${horizontalChart("Quarterly Margin", "Gross margin by recognition quarter", marginRows, formatCurrency)}
        ${horizontalChart("TA Revenue Contribution", "Actual revenue attributed to each TA", taRows, formatCurrency)}
        ${horizontalChart("Client Revenue Contribution", "Actual revenue share and margin by client", clientRows.slice(0, 8), formatCurrency)}
        ${horizontalChart("Contract Project Health", "Active versus completed contractual projects", [
          { label: "Active", value: analytics.activeContractProjects, meta: "No end date recorded" },
          { label: "Completed", value: analytics.completedContractProjects, meta: "End date recorded" }
        ])}
      </div>
      <div class="table-wrap executive-client-table">
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Projects</th>
              <th>Contractual</th>
              <th>Revenue</th>
              <th>Cost</th>
              <th>Margin</th>
              <th>Revenue Share</th>
            </tr>
          </thead>
          <tbody>
            ${
              analytics.clientRows.length
                ? analytics.clientRows
                    .map(
                      (row) => `<tr><td>${escapeHtml(row.client)}</td><td>${row.projects}</td><td>${row.contractualProjects}${row.contractualProjects ? ` <span class="muted-cell">(${row.completedContractProjects} completed)</span>` : ""}</td><td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.cost)}</td><td>${formatCurrency(row.margin)}<br /><span class="muted-cell">${formatPercent(row.marginPercent)} margin</span></td><td>${formatPercent(row.revenueShare)}</td></tr>`
                    )
                    .join("")
                : `<tr><td colspan="7" class="empty">No client contribution data available.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderFinanceFilters(finance) {
  const hasFilters = Boolean(ui.search) || ui.revenue.period !== "current-month" || ui.revenue.statusBasis !== "today" || [ui.revenue.clientId, ui.revenue.recruiter, ui.revenue.team, ui.revenue.candidateId, ui.revenue.placementType, ui.revenue.contractStatus, ui.revenue.issue].some((value) => value !== "all");
  const choices = (items, selected) => [...new Set(items.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b))).map((name) => `<option value="${escapeHtml(name)}" ${selected === name ? "selected" : ""}>${escapeHtml(name)}</option>`).join("");
  const chips = [finance.selectedPeriodLabel, ui.revenue.clientId !== "all" ? findById(state.clients, ui.revenue.clientId)?.name || "Selected client" : "All clients", ui.revenue.team !== "all" ? ui.revenue.team : "All teams", ui.revenue.recruiter !== "all" ? ui.revenue.recruiter : "All TAs", ui.revenue.candidateId !== "all" ? state.candidates.find((candidate) => String(candidate.id) === String(ui.revenue.candidateId))?.name || "Selected candidate" : "All candidates", ui.revenue.placementType === "all" ? "All types" : ui.revenue.placementType, ui.revenue.contractStatus === "all" ? "All statuses" : `${ui.revenue.contractStatus} · ${ui.revenue.statusBasis === "today" ? "today" : "selected period"}`, ui.revenue.issue !== "all" ? `Issue: ${ui.revenue.issue}` : "", ui.search ? `Search: ${ui.search}` : ""].filter(Boolean);
  return `
    <section class="panel finance-filter-panel">
      <div class="section-heading-row">
        <div><p class="panel-kicker">Executive finance ledger</p><h2 class="panel-title">Revenue & Margin Intelligence</h2><p class="panel-subtitle">Viewing <strong>${escapeHtml(finance.selectedPeriodLabel)}</strong>. C2C revenue is recognised month by month; FTE is recognised once.</p></div>
        ${hasFilters ? '<button class="tool-btn" type="button" data-action="clear-finance-filters">Clear filters</button>' : ""}
      </div>
      <div class="finance-filters">
        <label><span>Financial period</span><select data-action="finance-period-filter"><optgroup label="Operating & comparison"><option value="current-month" ${ui.revenue.period === "current-month" ? "selected" : ""}>Current month</option><option value="previous-month" ${ui.revenue.period === "previous-month" ? "selected" : ""}>Previous month</option><option value="current-quarter" ${ui.revenue.period === "current-quarter" ? "selected" : ""}>Current quarter</option><option value="previous-quarter" ${ui.revenue.period === "previous-quarter" ? "selected" : ""}>Previous quarter</option><option value="fytd" ${ui.revenue.period === "fytd" ? "selected" : ""}>Financial year to date</option></optgroup><option value="all" ${ui.revenue.period === "all" ? "selected" : ""}>All financial history</option><optgroup label="Financial year · Apr–Mar (Q4 Jan–Mar)">${finance.periodOptions.financialYears.map((year) => `<option value="fy:${year}" ${ui.revenue.period === `fy:${year}` ? "selected" : ""}>FY ${year}–${String(year + 1).slice(-2)}</option>`).join("")}</optgroup><optgroup label="Quarter">${finance.periodOptions.quarters.map((entry) => `<option value="${entry.quarterKey}" ${ui.revenue.period === entry.quarterKey ? "selected" : ""}>${escapeHtml(entry.quarterLabel)}</option>`).join("")}</optgroup><optgroup label="Month">${finance.periodOptions.months.map((entry) => `<option value="fm:${entry.monthKey}" ${ui.revenue.period === `fm:${entry.monthKey}` ? "selected" : ""}>${escapeHtml(entry.monthLabel)}</option>`).join("")}</optgroup></select></label>
        <label><span>Client</span><select data-action="finance-client-filter"><option value="all">All clients</option>${state.clients.map((client) => `<option value="${escapeHtml(client.id)}" ${ui.revenue.clientId === client.id ? "selected" : ""}>${escapeHtml(client.name)}</option>`).join("")}</select></label>
        <label><span>Team</span><select data-finance-filter="team"><option value="all">All teams</option>${choices(finance.scopeRows.map((row) => row.team), ui.revenue.team)}</select></label>
        <label><span>TA owner</span><select data-action="finance-recruiter-filter"><option value="all">All TAs</option>${choices(finance.scopeRows.map((row) => row.recruiter), ui.revenue.recruiter)}</select></label>
        <label><span>Candidate</span><select data-action="finance-candidate-filter"><option value="all">All deployed candidates</option>${[...new Map(finance.scopeRows.map((row) => [row.candidateId, row])).values()].sort((a,b) => a.candidateName.localeCompare(b.candidateName)).map((row) => `<option value="${escapeHtml(row.candidateId)}" ${ui.revenue.candidateId === row.candidateId ? "selected" : ""}>${escapeHtml(row.candidateName)}</option>`).join("")}</select></label>
        <label><span>Placement type</span><select data-finance-filter="placementType"><option value="all">All types</option><option value="Contractual" ${ui.revenue.placementType === "Contractual" ? "selected" : ""}>C2C / C2H</option><option value="FTE" ${ui.revenue.placementType === "FTE" ? "selected" : ""}>FTE</option></select></label>
        <label><span>Contract status</span><select data-action="finance-contract-status-filter"><option value="all">All statuses</option><option value="Scheduled" ${ui.revenue.contractStatus === "Scheduled" ? "selected" : ""}>Scheduled / not started</option><option value="Active" ${ui.revenue.contractStatus === "Active" ? "selected" : ""}>Active</option><option value="Closed" ${ui.revenue.contractStatus === "Closed" ? "selected" : ""}>Closed</option></select></label>
        <label><span>Status basis</span><select data-finance-filter="statusBasis"><option value="today" ${ui.revenue.statusBasis === "today" ? "selected" : ""}>Status today</option><option value="period" ${ui.revenue.statusBasis === "period" ? "selected" : ""}>During selected period</option></select></label>
        <label><span>Data issue</span><select data-finance-filter="issue"><option value="all">All records</option>${choices(["placement details", "multiple placements", "client", "start date", "billable start", "open end date", "revenue rate", "delivery cost", "actual workdays"], ui.revenue.issue)}</select></label>
      </div>
      <div class="analytics-filter-chips" aria-label="Selected finance filters">${chips.map((chip) => `<span>${escapeHtml(chip)}</span>`).join("")}</div>
      <p class="panel-subtitle">Status filters apply to C2C/C2H only. For selected-period status, Active means any overlap, Closed means ended during the period, and Scheduled means not started by period end. A contract can be active and close in the same period. Open end dates are flagged for review, not assumed incorrect.</p>
    </section>
  `;
}

function renderFinanceIntelligence(finance) {
  const monthsNewestFirst = [...finance.months].reverse();
  const quartersNewestFirst = [...finance.quarters].reverse();
  return `
    <section class="panel executive-growth-panel finance-intelligence-panel">
      <div class="section-heading-row"><div><p class="panel-kicker">CEO & Managing Director only</p><h2 class="panel-title">Executive Business Growth</h2><p class="panel-subtitle">${escapeHtml(finance.selectedPeriodLabel)} recognised figures, as of ${escapeHtml(finance.asOf)}. C2C revenue stops after closure; FTE is recognised once. Historical periods are shown newest first.</p></div><span class="executive-access-badge">Executive finance</span></div>
      <div class="metrics-grid executive-growth-metrics">
        ${metricCard(`${finance.selectedPeriodLabel} Revenue`, formatCurrency(finance.total.revenue))}
        ${metricCard(`${finance.selectedPeriodLabel} Cost`, formatCurrency(finance.total.cost))}
        ${metricCard(`${finance.selectedPeriodLabel} Margin`, formatCurrency(finance.total.margin))}
        ${metricCard("Active C2C MRR today", formatCurrency(finance.activeMrr))}
        ${metricCard("Active Contracts today", finance.activeContracts.length)}
        ${metricCard("Active C2C candidates today", new Set(finance.activeContracts.map((row) => row.candidateId)).size)}
        ${metricCard("FTE deployments in scope", finance.placements.filter((row) => row.engagementType === "FTE" && row.months > 0).length)}
        ${metricCard("Recognised Deployments", finance.placements.filter((row) => row.months > 0).length)}
      </div>
      <div class="graph-grid executive-growth-charts">
        ${horizontalChart("Monthly Revenue", "Recognised revenue by month · newest first", monthsNewestFirst.map((row) => ({ label: row.label, value: row.revenue, meta: `${row.projects} deployment${row.projects === 1 ? "" : "s"}` })), formatCurrency)}
        ${horizontalChart("Monthly Margin", "Recognised margin by month · newest first", monthsNewestFirst.map((row) => ({ label: row.label, value: row.margin, meta: `${formatPercent(row.marginPercent)} margin` })), formatCurrency)}
        ${horizontalChart("Quarterly Revenue", "Recognised revenue by financial quarter · newest first", quartersNewestFirst.map((row) => ({ label: row.label, value: row.revenue, meta: `${formatPercent(row.marginPercent)} margin` })), formatCurrency)}
        ${horizontalChart("Quarterly Margin", "Gross margin by financial quarter · newest first", quartersNewestFirst.map((row) => ({ label: row.label, value: row.margin, meta: formatCurrency(row.margin) })), formatCurrency)}
        ${horizontalChart("TA Revenue Contribution", "Recognised revenue attributed to each TA", finance.tas.map((row) => ({ label: row.label, value: row.revenue, meta: `${row.projects} deployment${row.projects === 1 ? "" : "s"} · ${formatPercent(row.marginPercent)} margin` })), formatCurrency)}
        ${horizontalChart("Client Revenue Contribution", "Contribution in the selected financial period", finance.clients.map((row) => ({ label: row.label, value: row.revenue, meta: `${formatPercent(row.revenueShare)} share · ${row.candidates} candidate${row.candidates === 1 ? "" : "s"}` })), formatCurrency)}
        ${horizontalChart("Contract lifecycle", "Current status of contracts in this filtered report", ["Active", "Scheduled", "Closed"].map((status) => ({ label: status, value: finance.placements.filter((row) => row.engagementType === "Contractual" && row.contractStatus === status).length, meta: "contracts" })))}
      </div>
      <div class="table-wrap executive-client-table"><table><thead><tr><th>Client</th><th>Deployments</th><th>Candidates</th><th>Revenue</th><th>Cost</th><th>Margin</th><th>Share</th></tr></thead><tbody>${finance.clients.length ? finance.clients.map((row) => `<tr><td><details><summary>${escapeHtml(row.label)}</summary><ul>${finance.placements.filter((placement) => placement.clientId === row.key && placement.months > 0).map((placement) => `<li>${escapeHtml(placement.candidateName)} · ${formatCurrency(placement.revenue)} recognised</li>`).join("")}</ul></details></td><td>${row.projects}</td><td>${row.candidates}</td><td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.cost)}</td><td>${formatCurrency(row.margin)}<br /><span class="muted-cell">${formatPercent(row.marginPercent)} margin</span></td><td>${formatPercent(row.revenueShare)}</td></tr>`).join("") : '<tr><td colspan="7" class="empty">No client contribution data matches these filters.</td></tr>'}</tbody></table></div>
    </section>
  `;
}

function renderFinanceLedger(finance) {
  return `<section class="panel finance-placement-ledger"><div class="section-heading-row"><div><h2 class="panel-title">Candidate & Contract Ledger</h2><p class="panel-subtitle">${escapeHtml(finance.selectedPeriodLabel)} recognised amounts reconcile to the overview. Lifecycle is status today; expand a candidate for monthly detail.</p></div></div><div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Client</th><th>TA</th><th>Type / Lifecycle</th><th>Start → End</th><th>Selected Revenue</th><th>Cost</th><th>Margin</th><th>Lifetime Revenue</th></tr></thead><tbody>${finance.placements.length ? finance.placements.map((row) => { const margin = row.revenue - row.cost; const timeline = row.engagementType === "Contractual" ? `${row.startDate || "Start missing"} → ${row.endDate || "Open-ended"}` : row.startDate || "Recognition date missing"; const details = finance.entries.filter((entry) => entry.placementId === row.placementId).sort((a,b) => b.monthKey.localeCompare(a.monthKey)).map((entry) => `<li>${escapeHtml(entry.monthLabel)} · ${formatCurrency(entry.revenue)} revenue · ${formatCurrency(entry.cost)} cost${entry.engagementType === "Contractual" ? ` · ${entry.actualWorkedDays} worked days${entry.isManual ? " saved" : " provisional"}` : " · one-time"}</li>`).join(""); return `<tr><td><details><summary>${escapeHtml(row.candidateName)}</summary><ul>${details || "<li>No recognised amounts in this period.</li>"}</ul></details><span class="muted-cell">${row.months} recognised month${row.months === 1 ? "" : "s"}</span></td><td>${escapeHtml(row.clientName)}</td><td>${escapeHtml(row.recruiter)}</td><td><span class="badge ${row.engagementType === "Contractual" ? "yellow" : "green"}">${escapeHtml(row.engagementType)}</span><br /><span class="muted-cell">${escapeHtml(row.contractStatus)}</span></td><td>${escapeHtml(timeline)}</td><td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.cost)}</td><td>${formatCurrency(margin)}<br /><span class="muted-cell">${formatPercent(row.revenue ? (margin / row.revenue) * 100 : 0)} margin</span></td><td>${formatCurrency(row.lifetimeRevenue)}</td></tr>`; }).join("") : '<tr><td colspan="9" class="empty">No deployments match the selected filters.</td></tr>'}</tbody></table></div></section>`;
}

function getFinanceComparisonPeriods(period, asOf = getFinanceTodayISO()) {
  const bounds = getAnalyticsPeriodBounds(period, asOf);
  const endDate = bounds.endDate < asOf ? bounds.endDate : asOf;
  const atEnd = getFinancePeriod(endDate);
  const monthKey = getFinanceMonthBounds(atEnd.monthKey).endDate <= endDate ? atEnd.monthKey : getPreviousFinanceMonthKey(endDate);
  const quarterMonths = getFinanceQuarterMonthKeys(atEnd.quarterKey);
  const quarterKey = getFinanceMonthBounds(quarterMonths[2]).endDate <= endDate ? atEnd.quarterKey : getPreviousFinanceQuarterKey(endDate);
  const [, financialYear, quarter] = quarterKey.split(":");
  const quarterStart = getFinanceQuarterMonthKeys(quarterKey)[0];
  return { monthKey, previousMonthKey: getFinanceMonthKeyOffset(monthKey, -1), quarterKey, previousQuarterKey: getPreviousFinanceQuarterKey(`${quarterStart}-01`), previousYearQuarterKey: `fq:${Number(financialYear) - 1}:${quarter}` };
}

function renderFinancePeriodComparison() {
  const periods = getFinanceComparisonPeriods(ui.revenue.period);
  const currentMonth = getFinanceContext({ period: `fm:${periods.monthKey}` });
  const previousMonth = getFinanceContext({ period: `fm:${periods.previousMonthKey}` });
  const currentQuarter = getFinanceContext({ period: periods.quarterKey });
  const previousQuarter = getFinanceContext({ period: periods.previousQuarterKey });
  const yearBefore = getFinanceContext({ period: periods.previousYearQuarterKey });
  const growth = (current, prior, field) => formatGrowth(current.entries.length && prior.entries.length ? calculateGrowth(current.total[field], prior.total[field]) : null);
  const monthLabel = `${getFinanceMonthLabel(periods.monthKey)} vs ${getFinanceMonthLabel(periods.previousMonthKey)}`;
  const quarterLabel = `${getFinancePeriodLabel(periods.quarterKey)} vs ${getFinancePeriodLabel(periods.previousQuarterKey)}`;
  const yearLabel = `${getFinancePeriodLabel(periods.quarterKey)} vs ${getFinancePeriodLabel(periods.previousYearQuarterKey)}`;

  return `
    <section class="panel finance-metrics-panel">
      <div class="section-heading-row"><div><h2 class="panel-title">Period comparison</h2><p class="panel-subtitle">Growth uses the latest completed month and quarter at or before the selected period ends. Each comparison covers matching full periods; other selected filters apply. Missing workdays may make figures provisional.</p></div></div>
      <div class="metrics-grid">
        ${metricCard(`Latest completed Month Margin · ${getFinanceMonthLabel(periods.monthKey)}`, formatCurrency(currentMonth.total.margin))}
        ${metricCard(`Previous Month Margin · ${getFinanceMonthLabel(periods.previousMonthKey)}`, formatCurrency(previousMonth.total.margin))}
        ${metricCard(`Latest completed Quarter Revenue · ${getFinancePeriodLabel(periods.quarterKey)}`, formatCurrency(currentQuarter.total.revenue))}
        ${metricCard(`Previous Quarter Revenue · ${getFinancePeriodLabel(periods.previousQuarterKey)}`, formatCurrency(previousQuarter.total.revenue))}
        ${metricCard(`Latest completed Quarter Margin · ${getFinancePeriodLabel(periods.quarterKey)}`, formatCurrency(currentQuarter.total.margin))}
        ${metricCard(`Previous Quarter Margin · ${getFinancePeriodLabel(periods.previousQuarterKey)}`, formatCurrency(previousQuarter.total.margin))}
        ${metricCard(`Revenue MoM · ${monthLabel}`, growth(currentMonth, previousMonth, "revenue"))}
        ${metricCard(`Margin MoM · ${monthLabel}`, growth(currentMonth, previousMonth, "margin"))}
        ${metricCard(`Revenue QoQ · ${quarterLabel}`, growth(currentQuarter, previousQuarter, "revenue"))}
        ${metricCard(`Margin QoQ · ${quarterLabel}`, growth(currentQuarter, previousQuarter, "margin"))}
        ${metricCard(`Revenue YoY · ${yearLabel}`, growth(currentQuarter, yearBefore, "revenue"))}
        ${metricCard(`Margin YoY · ${yearLabel}`, growth(currentQuarter, yearBefore, "margin"))}
      </div>
    </section>
  `;
}

function renderMonthlyRunRateProjection(finance) {
  const forecast = finance.runRate;
  const pace = forecast.hasPace ? `${formatPercent(forecast.billableDayPace)} billable-day pace` : "No eligible workday completed yet";
  return `
    <section class="panel finance-metrics-panel finance-run-rate-panel">
      <div class="section-heading-row"><div><p class="panel-kicker">Month-end forecast</p><h2 class="panel-title">Projected Monthly Revenue, Cost & Margin</h2><p class="panel-subtitle">${escapeHtml(forecast.monthLabel)} forecast as of ${escapeHtml(finance.asOf)}. Each active C2C project is projected from actual worked days ÷ eligible weekdays elapsed, applied to its remaining eligible weekdays. A C2C contract that starts during this month is calculated only from its saved start date; a scheduled start later this month is included at its eligible weekday value. FTE and closed-contract amounts stay actual.</p></div></div>
      <div class="metrics-grid">
        ${metricCard("Projected Monthly Revenue", formatCurrency(forecast.revenue))}
        ${metricCard("Projected Monthly Delivery Cost", formatCurrency(forecast.cost))}
        ${metricCard("Projected Monthly Margin", formatCurrency(forecast.margin))}
        ${metricCard("Revenue Remaining at Run Rate", formatCurrency(forecast.remainingRevenue))}
        ${metricCard("Margin Remaining at Run Rate", formatCurrency(forecast.remainingMargin))}
        ${metricCard("C2C Billable-Day Pace", pace)}
        ${metricCard("Contracts Still Forecast", forecast.projectedContracts)}
      </div>
    </section>
  `;
}

function renderProjectedPeriodClose(finance) {
  const forecast = getFinanceForecast(finance);
  const currentPeriod = getFinancePeriod(finance.asOf);
  const currentQuarter = forecast.quarterRows.find((row) => row.key === currentPeriod?.quarterKey) || { revenue: 0, cost: 0, margin: 0 };
  return `
    <section class="panel finance-metrics-panel finance-period-close-panel">
      <div class="section-heading-row"><div><p class="panel-kicker">Primary forecast</p><h2 class="panel-title">Projected Period Close</h2><p class="panel-subtitle">Current month, quarter and FY totals at the current C2C billable-day pace. For a contract that begins mid-month, calculations start on its saved project start date. Non-period filters apply; the period filter does not limit this forecast.</p></div></div>
      <div class="metrics-grid">
        ${metricCard("Month-End Forecast Revenue", formatCurrency(finance.runRate.revenue))}
        ${metricCard("Month-End Forecast Cost", formatCurrency(finance.runRate.cost))}
        ${metricCard("Month-End Forecast Margin", formatCurrency(finance.runRate.margin))}
        ${metricCard("Quarter-End Forecast Revenue", formatCurrency(currentQuarter.revenue))}
        ${metricCard("Quarter-End Forecast Cost", formatCurrency(currentQuarter.cost))}
        ${metricCard("Quarter-End Forecast Margin", formatCurrency(currentQuarter.margin))}
        ${metricCard("FY-End Forecast Revenue", formatCurrency(forecast.expected.revenue))}
        ${metricCard("FY-End Forecast Cost", formatCurrency(forecast.expected.cost))}
        ${metricCard("FY-End Forecast Margin", formatCurrency(forecast.expected.margin))}
      </div>
    </section>
  `;
}

function renderFinancialYearForecast(finance) {
  const forecast = getFinanceForecast(finance);
  return `
    <section class="panel finance-metrics-panel finance-fy-forecast-panel">
      <div class="section-heading-row"><div><p class="panel-kicker">Forward plan</p><h2 class="panel-title">Run-rate Forecast to ${escapeHtml(forecast.financialYearLabel)} End</h2><p class="panel-subtitle">The financial year runs 1 April to 31 March; January–March is Q4. Projected through ${escapeHtml(forecast.fyEndDate)} using each active C2C contract’s current billable-day pace. Contracts with an end date stop on that date; ${forecast.openEndedContracts} open-ended contract${forecast.openEndedContracts === 1 ? " is" : "s are"} assumed to continue through year end. FTE is one-time actual revenue only.</p></div></div>
      <div class="metrics-grid">
        ${metricCard(`${forecast.nextMonth.monthLabel} Forecast Revenue`, formatCurrency(forecast.nextMonth.revenue))}
        ${metricCard(`${forecast.nextMonth.monthLabel} Forecast Cost`, formatCurrency(forecast.nextMonth.cost))}
        ${metricCard(`${forecast.nextMonth.monthLabel} Forecast Margin`, formatCurrency(forecast.nextMonth.margin))}
        ${metricCard(`${forecast.nextQuarter.label} Forecast Revenue`, formatCurrency(forecast.nextQuarter.revenue))}
        ${metricCard(`${forecast.nextQuarter.label} Forecast Cost`, formatCurrency(forecast.nextQuarter.cost))}
        ${metricCard(`${forecast.nextQuarter.label} Forecast Margin`, formatCurrency(forecast.nextQuarter.margin))}
        ${metricCard(`${forecast.financialYearLabel} Expected Revenue`, formatCurrency(forecast.expected.revenue))}
        ${metricCard(`${forecast.financialYearLabel} Expected Cost`, formatCurrency(forecast.expected.cost))}
        ${metricCard(`${forecast.financialYearLabel} Expected Margin`, formatCurrency(forecast.expected.margin))}
      </div>
      <div class="forecast-summary-line"><span>FY actual to date: <strong>${formatCurrency(forecast.actual.revenue)}</strong> revenue · <strong>${formatCurrency(forecast.actual.cost)}</strong> cost · <strong>${formatCurrency(forecast.actual.margin)}</strong> margin</span><span>Remaining at run rate: <strong>${formatCurrency(forecast.remaining.revenue)}</strong> revenue · <strong>${formatCurrency(forecast.remaining.cost)}</strong> cost · <strong>${formatCurrency(forecast.remaining.margin)}</strong> margin</span><span>${forecast.contractsEndingInFy} contract${forecast.contractsEndingInFy === 1 ? "" : "s"} end${forecast.contractsEndingInFy === 1 ? "s" : ""} before year end</span></div>
      <div class="table-wrap"><table><thead><tr><th>Financial quarter</th><th>Actual to date</th><th>Run-rate forecast</th><th>Expected revenue</th><th>Expected cost</th><th>Expected margin</th><th>C2C contracts forecast</th></tr></thead><tbody>${forecast.quarterRows.map((row) => `<tr><td><strong>${escapeHtml(row.label)}</strong></td><td>${formatCurrency(row.actualRevenue)}</td><td>${formatCurrency(row.runRateRevenue)}</td><td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.cost)}</td><td>${formatCurrency(row.margin)}</td><td>${row.activeContracts}</td></tr>`).join("") || '<tr><td colspan="7" class="empty">No future forecast entries match these filters for this financial year.</td></tr>'}</tbody></table></div>
    </section>
  `;
}

function renderContractWorkdaysPanel(finance) {
  const rows = finance.entries
    .filter((entry) => entry.engagementType === "Contractual")
    .sort((left, right) => right.monthKey.localeCompare(left.monthKey) || left.candidateName.localeCompare(right.candidateName));

  return `
    <section class="panel finance-workdays-panel">
      <div class="section-heading-row">
        <div>
          <h2 class="panel-title">C2C actual workdays</h2>
          <p class="panel-subtitle">Monday–Friday are standard working days. Enter actual worked days for the selected month; this single number already excludes client/public holidays, unpaid leave, and non-billable absence. No holiday calendar is maintained.</p>
        </div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Client</th><th>Period</th><th>Eligible Weekdays</th><th>Actual Worked Days</th><th>Revenue / Cost</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${rows.length ? rows.map((entry) => {
          const editable = canCurrentUserAccessExecutiveFinance();
          const draft = getFinanceWorkdayDraftValue(entry.placementId, entry.monthKey, String(entry.actualWorkedDays));
          const status = entry.isManual ? "Final · saved" : "Provisional · default weekdays";
          return `<tr><td><strong>${escapeHtml(entry.candidateName)}</strong><br /><span class="muted-cell">${escapeHtml(entry.recruiter)}</span></td><td>${escapeHtml(entry.clientName)}</td><td>${escapeHtml(entry.monthLabel)}</td><td>${entry.eligibleWorkingDays} of ${entry.standardWorkingDays}</td><td><input class="tracker-input" type="number" min="0" max="${entry.eligibleWorkingDays}" step="1" data-finance-workdays data-candidate-id="${escapeHtml(entry.candidateId)}" data-placement-id="${escapeHtml(entry.placementId)}" data-month-key="${escapeHtml(entry.monthKey)}" value="${escapeHtml(String(draft))}" ${editable ? "" : "disabled"} /></td><td>${formatCurrency(entry.revenue)}<br /><span class="muted-cell">Cost ${formatCurrency(entry.cost)}</span></td><td><span class="muted-cell">${status}</span></td><td><button class="tool-btn" type="button" data-action="save-contract-workdays" data-candidate-id="${escapeHtml(entry.candidateId)}" data-placement-id="${escapeHtml(entry.placementId)}" data-month-key="${escapeHtml(entry.monthKey)}" ${editable ? "" : "disabled"}>Save days</button></td></tr>`;
        }).join("") : '<tr><td colspan="8" class="empty">No contractual revenue matches the selected period. Choose a month, quarter, or financial year to record C2C workdays.</td></tr>'}
      </tbody></table></div>
    </section>
  `;
}

function renderFinanceDataQuality(finance) {
  const rows = finance.placements.filter((row) => row.issues.length);
  return `<section class="panel"><div class="section-heading-row"><div><p class="panel-kicker">Data quality</p><h2 class="panel-title">Finance coverage</h2><p class="panel-subtitle">${escapeHtml(finance.selectedPeriodLabel)} · ${rows.length} deployment${rows.length === 1 ? "" : "s"} with items to review. Open-ended contracts may be valid; workdays are provisional until saved. Legacy billable dates may be inferred from project start.</p></div></div><div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Client</th><th>TA</th><th>Status today</th><th>Items to review</th></tr></thead><tbody>${rows.length ? rows.map((row) => `<tr><td>${escapeHtml(row.candidateName)}</td><td>${escapeHtml(row.clientName)}</td><td>${escapeHtml(row.recruiter)}</td><td>${escapeHtml(row.contractStatus)}</td><td>${escapeHtml(row.issues.join(" · "))}</td></tr>`).join("") : '<tr><td colspan="5" class="empty">No items to review in this scope.</td></tr>'}</tbody></table></div><p class="panel-subtitle">Open the Contract ledger to edit finance details or save actual workdays.</p></section>`;
}

function renderRevenueSection() {
  if (!canCurrentUserAccessExecutiveFinance()) {
    return `<section class="panel"><h2 class="panel-title">Executive finance access required</h2><p class="panel-subtitle">Business growth, revenue, margin, and project performance are available only to the CEO and Managing Director.</p></section>`;
  }
  const finance = getFinanceContext();
  const forecastFinance = getFinanceContext({ period: "all" });
  const views = [["overview", "Overview"], ["forecast", "Forecast"], ["ledger", "Contract ledger"], ["quality", "Data quality"]];
  const content = ui.revenue.view === "forecast"
    ? `<section class="panel"><p class="panel-subtitle">Forecasts cover the current month, current financial quarter and current financial year, regardless of the financial-period filter. Client, TA, team, candidate, type, status and issue filters apply; status during period is evaluated across financial history for this forecast.</p></section>${renderProjectedPeriodClose(forecastFinance)}${renderMonthlyRunRateProjection(forecastFinance)}${renderFinancialYearForecast(forecastFinance)}`
    : ui.revenue.view === "ledger"
      ? `${renderFinanceLedger(finance)}${renderOnboardedRevenueTracker(finance)}${renderContractWorkdaysPanel(finance)}`
      : ui.revenue.view === "quality"
        ? renderFinanceDataQuality(finance)
        : `${renderFinanceIntelligence(finance)}${renderFinancePeriodComparison()}`;

  return `
    ${renderFinanceFilters(finance)}
    <div class="section-heading-row"><p class="panel-subtitle">Looking for a candidate’s individual finance details? Open the contract ledger. The current period and other filters can hide records.</p><button type="button" class="tool-btn" data-action="open-all-onboarded-finance">View all onboarded records</button></div>
    <nav class="analytics-view-tabs" aria-label="Revenue views">${views.map(([key, label]) => `<button type="button" class="tool-btn ${ui.revenue.view === key ? "is-active" : ""}" data-action="finance-view" data-view="${key}" aria-pressed="${ui.revenue.view === key}">${label}${key === "quality" && finance.qualityIssues.length ? ` (${finance.qualityIssues.length})` : ""}</button>`).join("")}</nav>
    ${content}
  `;
}

function renderLeaderboardSection() {
  const canViewFinance = canCurrentUserAccessExecutiveFinance();
  const ranked = rankRecruiterPerformanceRows(
    getRecruiterPerformanceRows({ includeAll: true, currentMonthOnly: true, ignoreSearch: true })
  );
  const rows = ranked
    .map((item, index) => ({ ...item, rank: index + 1 }))
    .filter((item) => matchesSearch(`${item.name} ${item.team} ${item.role}`));

  return `
    <section class="panel">
      <h2 class="panel-title">Recruiter Leaderboard</h2>
      <p class="panel-subtitle">Current-month standing using the same score and target calculations shown on recruiter dashboards.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Recruiter</th>
              <th>Candidates</th>
              <th>Target Progress</th>
              <th>Submitted</th>
              <th>Joined</th>
              ${canViewFinance ? "<th>Revenue</th>" : ""}
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            ${rows.length
              ? rows
                  .map(
                    (item) =>
                      `<tr><td><span class="rank-pill">${item.rank}</span></td><td><strong>${escapeHtml(item.name)}</strong><br /><span class="muted-cell">${escapeHtml(item.team)}</span></td><td>${item.candidates}</td><td><div class="target-cell"><span>${item.candidates}/${item.monthlyTarget || "-"} · ${formatPercent(item.targetAttainment)}</span>${progressBar(item.targetAttainment)}</div></td><td>${item.submitted}</td><td>${item.joined}</td>${canViewFinance ? `<td>${formatCurrency(item.revenue)}</td>` : ""}<td><strong>${item.score}</strong></td></tr>`
                  )
                  .join("")
              : `<tr><td colspan="${canViewFinance ? 8 : 7}" class="empty">No leaderboard data available.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderActivityLogSection() {
  const rows = state.activities
    .filter((item) => matchesSearch(`${item.message} ${item.actorName || ""} ${item.actorEmail || ""} ${item.type || ""} ${item.module || ""}`))
    .slice(0, 60);

  return `
    ${renderAdoptionReport()}
    <section class="panel">
      <h2 class="panel-title">Activity Log</h2>
      <ul class="log-list">
        ${rows.length
          ? rows
              .map((item) => {
                const actor = [item.actorName, item.actorEmail].filter(Boolean).join(" · ") || "System";
                return `<li class="log-item"><p>${escapeHtml(item.message)}</p><span>${escapeHtml(
                  `${item.type || item.module || "system"} | ${actor} | ${item.timestamp}`
                )}</span></li>`;
              })
              .join("")
          : `<li class="log-item"><p class="empty">No activity for current filter.</p></li>`}
      </ul>
    </section>
  `;
}

function renderAdoptionReport() {
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  const candidates = filteredCandidates({ mode: "active", ignoreSearch: true });
  const recentUpdates = candidates.filter((candidate) => new Date(candidate.updatedAt || candidate.createdAt || 0).getTime() >= sevenDaysAgo).length;
  const complete = candidates.filter((candidate) => getCandidateQualityIssues(candidate).length === 0).length;
  const recentActivities = state.activities.filter((item) => new Date(item.timestamp || 0).getTime() >= sevenDaysAgo);
  const imports = recentActivities.filter((item) => String(item.type || item.module || "").includes("bulk-upload")).length;
  const byRecruiter = new Map();
  candidates.forEach((candidate) => {
    const key = candidate.recruiter || "Unassigned";
    const row = byRecruiter.get(key) || { recruiter: key, candidates: 0, complete: 0, followups: 0, updated: 0 };
    row.candidates += 1;
    if (!getCandidateQualityIssues(candidate).length) row.complete += 1;
    if (normalizeCandidateTracking(candidate).nextStepDate) row.followups += 1;
    if (new Date(candidate.updatedAt || candidate.createdAt || 0).getTime() >= sevenDaysAgo) row.updated += 1;
    byRecruiter.set(key, row);
  });
  const rows = [...byRecruiter.values()].sort((a, b) => b.updated - a.updated).slice(0, 20);
  return `
    <section class="panel adoption-report-panel">
      <p class="panel-kicker">ATS adoption</p><h2 class="panel-title">Is the team working in the system?</h2><p class="panel-subtitle">A seven-day signal based on candidate updates, follow-ups, imports, and data completeness.</p>
      <div class="metrics-grid">${metricCard("Candidates updated", recentUpdates)}${metricCard("Activity events", recentActivities.length)}${metricCard("Spreadsheet / CV imports", imports)}${metricCard("Complete records", candidates.length ? `${Math.round((complete / candidates.length) * 100)}%` : "0%")}</div>
      <div class="table-wrap"><table><thead><tr><th>Recruiter</th><th>Candidates</th><th>Updated 7d</th><th>Follow-ups set</th><th>Complete records</th></tr></thead><tbody>${rows.length ? rows.map((row) => `<tr><td>${escapeHtml(row.recruiter)}</td><td>${row.candidates}</td><td>${row.updated}</td><td>${row.followups}</td><td>${row.candidates ? Math.round((row.complete / row.candidates) * 100) : 0}%</td></tr>`).join("") : `<tr><td colspan="5" class="empty">No adoption data available.</td></tr>`}</tbody></table></div>
    </section>`;
}

function renderCandidateBulkToolbar(count) {
  const canAssignRecruiter = canCurrentUserAccessFounderWorkspace() || normalizeUserRole(getCurrentUser()?.role) === "TA Manager";
  return `
    <div class="candidate-bulk-toolbar">
      <strong>${count} selected</strong>
      <select data-action="candidate-bulk-field">
        <option value="jobId" ${ui.candidates.bulkField === "jobId" ? "selected" : ""}>Assign job</option>
        <option value="nextStepDate" ${ui.candidates.bulkField === "nextStepDate" ? "selected" : ""}>Set follow-up</option>
        ${canAssignRecruiter ? `<option value="recruiter" ${ui.candidates.bulkField === "recruiter" ? "selected" : ""}>Assign recruiter</option>` : ""}
      </select>
      ${ui.candidates.bulkField === "jobId"
        ? `<select data-action="candidate-bulk-value"><option value="">Unassigned</option>${state.jobs.map((job) => `<option value="${escapeHtml(job.id)}" ${ui.candidates.bulkValue === job.id ? "selected" : ""}>${escapeHtml(job.title)}</option>`).join("")}</select>`
        : ui.candidates.bulkField === "nextStepDate"
          ? `<input type="date" data-action="candidate-bulk-value" value="${escapeHtml(ui.candidates.bulkValue || "")}" />`
          : `<input type="text" data-action="candidate-bulk-value" value="${escapeHtml(ui.candidates.bulkValue || "")}" placeholder="Recruiter name" />`}
      <button class="tool-btn primary" type="button" data-action="apply-candidate-bulk">Apply</button>
      <button class="tool-btn" type="button" data-action="export-selected-candidates">Export CSV</button>
      <button class="tool-btn" type="button" data-action="clear-candidate-selection">Clear</button>
    </div>`;
}

function renderCandidateRow(item, isSelected = false) {
  const job = findById(state.jobs, item.jobId);
  const deleted = isCandidateDeleted(item);
  const stageClass = deleted ? "red" : STAGE_BADGE[item.stage] || "blue";
  const stageLabel = deleted ? "Deleted" : item.stage;
  const currentRole = getCandidateCurrentRole(item);
  const trackingStatus = getCandidateTrackingStatus(item);
  const closureType = normalizeClosureType(item.closureType);
  const overallRating = normalizeRating(item.overallRating);
  const canWrite = canCurrentUserWriteRecords();
  const isChecked = (ui.candidates.selectedIds || []).includes(item.id);
  const inline = ui.candidates.inlineEdit && !deleted && canWrite;
  const nextStepDate = normalizeCandidateTracking(item).nextStepDate;

  return `
    <tr
      class="candidate-row ${isSelected ? "is-selected" : ""}"
      data-action="open-candidate-sidepanel"
      data-candidate-id="${escapeHtml(item.id)}"
      tabindex="0"
      role="button"
      ${isSelected ? `aria-expanded="true" aria-controls="candidateProfilePanel"` : `aria-expanded="false"`}
      aria-label="Open candidate profile for ${escapeHtml(item.name)}"
    >
      <td data-label="Select"><input type="checkbox" data-action="candidate-select" data-candidate-id="${escapeHtml(item.id)}" aria-label="Select ${escapeHtml(item.name)}" ${isChecked ? "checked" : ""} /></td>
      <td data-label="Candidate">${escapeHtml(item.name)}<br />${inline ? `<select class="grid-cell-input" data-action="candidate-quick-field" data-field="jobId" data-candidate-id="${escapeHtml(item.id)}"><option value="">Unassigned</option>${state.jobs.map((availableJob) => `<option value="${escapeHtml(availableJob.id)}" ${item.jobId === availableJob.id ? "selected" : ""}>${escapeHtml(availableJob.title)}</option>`).join("")}</select>` : `<span class="panel-subtitle">${escapeHtml(job?.title || "Unassigned")}</span>`}</td>
      <td data-label="Email">${escapeHtml(item.email || "-")}</td>
      <td data-label="Phone">${escapeHtml(item.phone || "-")}</td>
      <td data-label="Current Role">${inline ? `<input class="grid-cell-input" type="text" data-action="candidate-quick-field" data-field="currentRole" data-candidate-id="${escapeHtml(item.id)}" value="${escapeHtml(currentRole || "")}" />` : escapeHtml(currentRole || "-")}</td>
      <td data-label="Experience">${item.experienceYears == null ? "-" : `${item.experienceYears} yrs`}</td>
      <td data-label="Closure">${statusBadge(closureType)}</td>
      <td data-label="Tracking">${statusBadge(trackingStatus)}</td>
      <td data-label="Rating">${overallRating == null ? "-" : `${overallRating}/10`}</td>
      <td data-label="Location">${escapeHtml(item.location || "-")}</td>
      <td data-label="Skills">${escapeHtml(item.skills.join(", "))}</td>
      <td data-label="Stage"><span class="badge ${stageClass}">${escapeHtml(stageLabel)}</span></td>
      <td data-label="Source">${escapeHtml(item.source)}</td>
      <td data-label="Recruiter">${inline ? `<input class="grid-cell-input" type="text" data-action="candidate-quick-field" data-field="recruiter" data-candidate-id="${escapeHtml(item.id)}" value="${escapeHtml(item.recruiter || "")}" />` : escapeHtml(item.recruiter)}</td>
      <td data-label="Follow-up">${inline ? `<input class="grid-cell-input" type="date" data-action="candidate-quick-field" data-field="nextStepDate" data-candidate-id="${escapeHtml(item.id)}" value="${escapeHtml(nextStepDate || "")}" />` : escapeHtml(nextStepDate || "Not set")}</td>
      <td data-label="Actions">
        <div class="table-actions">
          <button class="tool-btn" type="button" data-action="edit-candidate" data-candidate-id="${escapeHtml(item.id)}">Edit</button>
          ${
            deleted
              ? `<button class="tool-btn" type="button" data-action="restore-candidate" data-candidate-id="${escapeHtml(item.id)}" ${canWrite ? "" : "disabled"}>Restore</button>${canCurrentUserAccessExecutiveFinance() ? `<button class="tool-btn danger" type="button" data-action="permanently-delete-candidate" data-candidate-id="${escapeHtml(item.id)}">Erase permanently</button>` : ""}`
              : `<button class="tool-btn danger" type="button" data-action="delete-candidate" data-candidate-id="${escapeHtml(item.id)}" ${canWrite ? "" : "disabled"}>Delete</button>`
          }
        </div>
      </td>
    </tr>
  `;
}

function renderCandidateSidePanel() {
  const selectedCandidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
  const draft = ui.candidates.editDraft;

  if (!selectedCandidate || !draft) {
    return "";
  }

  const preview = buildCandidateFromDraft(selectedCandidate, draft);
  const deleted = isCandidateDeleted(selectedCandidate);
  const linkedInUrl = normalizeLinkedInUrl(preview.linkedin || "");
  const resumeMeta = getCandidateResumeMeta(preview);
  const resumeDownloadUrl = getCandidateResumeDownloadUrl(preview);
  const resumeExtraction = getCandidateResumeExtraction(preview);
  const resumeVersions = getCandidateResumeVersions(preview);
  const importSource = getCandidateImportSource(preview);
  const stageHistory = getCandidateStageHistory(preview);
  const recordedSubmissions = (state.requirementSubmissions || []).filter(row => row.candidateId === selectedCandidate.id);
  const timeline = [
    ...getCandidateTimeline(preview),
    ...recordedSubmissions.map(row => ({
      eventType: "Submitted to " + (findById(state.jobs, row.jobId)?.title || "shared requirement"),
      user: row.submittedByName, timestamp: row.submittedAt
    }))
  ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const submissionCount = recordedSubmissions.length + getCandidateSubmissions(preview)
    .filter(row => !isSharedRequirement(findById(state.jobs, row.jobId))).length;
  const collaborationNotes = getCandidateCollaborationNotes(preview);
  const canWrite = canCurrentUserWriteRecords();
  const assignedJob = findById(state.jobs, preview.jobId || selectedCandidate.jobId);
  const profileRole = preview.currentRole || selectedCandidate.currentRole || "Role not recorded";
  const profileCompany = preview.currentCompany || selectedCandidate.currentCompany || "Company not recorded";

  return `
    <aside class="panel candidate-side-panel" id="candidateProfilePanel" aria-labelledby="candidateProfileTitle">
      <div class="candidate-side-head">
        <div>
          <span class="candidate-profile-eyebrow">Candidate workspace</span>
          <h3 class="jobs-block-title" id="candidateProfileTitle">Candidate Profile</h3>
        </div>
        <button class="tool-btn candidate-profile-close" type="button" data-action="close-candidate-sidepanel" aria-label="Close candidate profile">Close ×</button>
      </div>
      <p class="panel-subtitle">Editing: ${escapeHtml(selectedCandidate.name)}</p>
      ${deleted ? `<p class="panel-subtitle">This profile is in Deleted Candidates.</p>` : ""}

      <section class="candidate-profile-overview" aria-label="Candidate summary">
        <span class="candidate-profile-avatar" aria-hidden="true">${escapeHtml(initials(preview.name || selectedCandidate.name))}</span>
        <div>
          <strong>${escapeHtml(profileRole)}</strong>
          <span>${escapeHtml(profileCompany)}</span>
          <span>${escapeHtml(assignedJob?.title || "No job assigned")} · ${escapeHtml(preview.location || selectedCandidate.location || "Location not recorded")}</span>
        </div>
        <div class="candidate-profile-stage">${statusBadge(preview.stage || selectedCandidate.stage || "New")}</div>
      </section>

      <div class="candidate-edit-grid">
        <label class="dialog-field">
          <span>Name</span>
          <input type="text" data-action="candidate-profile-field" data-field="name" value="${escapeHtml(draft.name || "")}" />
        </label>
        <label class="dialog-field">
          <span>Email</span>
          <input type="email" data-action="candidate-profile-field" data-field="email" value="${escapeHtml(draft.email || "")}" />
        </label>
        <label class="dialog-field">
          <span>Phone</span>
          <input type="text" data-action="candidate-profile-field" data-field="phone" value="${escapeHtml(draft.phone || "")}" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>LinkedIn Profile</span>
          <div class="inline-copy-row">
            <input type="url" data-action="candidate-profile-field" data-field="linkedin" value="${escapeHtml(draft.linkedin || "")}" placeholder="https://www.linkedin.com/in/..." />
            <button class="tool-btn" type="button" data-action="copy-linkedin-url" ${linkedInUrl ? "" : "disabled"}>Copy</button>
            ${
              linkedInUrl
                ? `<a class="tool-btn link-tool-btn" href="${escapeHtml(linkedInUrl)}" target="_blank" rel="noopener noreferrer">Open</a>`
                : ""
            }
          </div>
        </label>
        <label class="dialog-field">
          <span>Current Role</span>
          <input type="text" data-action="candidate-profile-field" data-field="currentRole" value="${escapeHtml(draft.currentRole || "")}" />
        </label>
        <label class="dialog-field">
          <span>Total Experience (Years)</span>
          <input type="number" min="0" step="0.1" data-action="candidate-profile-field" data-field="experienceYears" value="${escapeHtml(
            String(draft.experienceYears || "")
          )}" />
        </label>
        <label class="dialog-field">
          <span>Current Company</span>
          <input type="text" data-action="candidate-profile-field" data-field="currentCompany" value="${escapeHtml(draft.currentCompany || "")}" />
        </label>
        <label class="dialog-field">
          <span>Location</span>
          <input type="text" data-action="candidate-profile-field" data-field="location" value="${escapeHtml(draft.location || "")}" />
        </label>
        <label class="dialog-field">
          <span>Education</span>
          <input type="text" data-action="candidate-profile-field" data-field="education" value="${escapeHtml(draft.education || "")}" />
        </label>
        <label class="dialog-field">
          <span>Stage</span>
          <select data-action="candidate-profile-field" data-field="stage">
            ${PIPELINE_STAGES.map((stage) => `<option value="${stage}" ${draft.stage === stage ? "selected" : ""}>${stage}</option>`).join("")}
          </select>
        </label>
        <label class="dialog-field">
          <span>Job</span>
          <select data-action="candidate-profile-field" data-field="jobId">
            <option value="">Unassigned</option>
            ${state.jobs.map((job) => `<option value="${escapeHtml(job.id)}" ${draft.jobId === job.id ? "selected" : ""}>${escapeHtml(job.title)}</option>`).join("")}
          </select>
        </label>
        <label class="dialog-field">
          <span>Closure Type</span>
          <select data-action="candidate-profile-field" data-field="closureType">
            ${CLOSURE_TYPE_OPTIONS.map((type) => `<option value="${type}" ${draft.closureType === type ? "selected" : ""}>${type}</option>`).join("")}
          </select>
        </label>
        <label class="dialog-field">
          <span>Tracking Status</span>
          <select data-action="candidate-profile-field" data-field="trackingStatus">
            ${TRACKING_STATUS_OPTIONS.map(
              (status) => `<option value="${status}" ${draft.trackingStatus === status ? "selected" : ""}>${status}</option>`
            ).join("")}
          </select>
        </label>
        <label class="dialog-field">
          <span>Screened Date</span>
          <input type="date" data-action="candidate-profile-field" data-field="screenedAt" value="${escapeHtml(draft.screenedAt || "")}" />
        </label>
        <label class="dialog-field">
          <span>Submitted Date</span>
          <input type="date" data-action="candidate-profile-field" data-field="submittedAt" value="${escapeHtml(draft.submittedAt || "")}" />
        </label>
        <label class="dialog-field">
          <span>Rejected Date</span>
          <input type="date" data-action="candidate-profile-field" data-field="rejectedAt" value="${escapeHtml(draft.rejectedAt || "")}" />
        </label>
        <label class="dialog-field">
          <span>Next Step Date</span>
          <input type="date" data-action="candidate-profile-field" data-field="nextStepDate" value="${escapeHtml(draft.nextStepDate || "")}" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>Next Step</span>
          <input type="text" data-action="candidate-profile-field" data-field="nextStep" value="${escapeHtml(draft.nextStep || "")}" placeholder="e.g. L2 feedback pending, HR round, offer approval" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>Rejection Reason</span>
          <input type="text" data-action="candidate-profile-field" data-field="rejectionReason" value="${escapeHtml(draft.rejectionReason || "")}" placeholder="Reason if rejected/dropped" />
        </label>
        <label class="dialog-field">
          <span>Technical Rating /10</span>
          <input type="number" min="0" max="10" step="0.1" data-action="candidate-profile-field" data-field="technicalRating" value="${escapeHtml(draft.technicalRating || "")}" />
        </label>
        <label class="dialog-field">
          <span>Communication /10</span>
          <input type="number" min="0" max="10" step="0.1" data-action="candidate-profile-field" data-field="communicationRating" value="${escapeHtml(draft.communicationRating || "")}" />
        </label>
        <label class="dialog-field">
          <span>Overall Rating /10</span>
          <input type="number" min="0" max="10" step="0.1" data-action="candidate-profile-field" data-field="overallRating" value="${escapeHtml(draft.overallRating || "")}" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>Manager Rating Notes</span>
          <textarea rows="3" data-action="candidate-profile-field" data-field="ratingNotes">${escapeHtml(draft.ratingNotes || "")}</textarea>
        </label>
        <label class="dialog-field">
          <span>Source</span>
          <input type="text" data-action="candidate-profile-field" data-field="source" value="${escapeHtml(draft.source || "")}" />
        </label>
        <label class="dialog-field">
          <span>Recruiter</span>
          <input type="text" data-action="candidate-profile-field" data-field="recruiter" value="${escapeHtml(draft.recruiter || "")}" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>Skills (comma separated)</span>
          <input type="text" data-action="candidate-profile-field" data-field="skills" value="${escapeHtml(draft.skills || "")}" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>Keywords (comma separated)</span>
          <input type="text" data-action="candidate-profile-field" data-field="keywords" value="${escapeHtml(draft.keywords || "")}" />
        </label>
        <label class="dialog-field candidate-field-wide">
          <span>Profile Summary</span>
          <textarea rows="4" data-action="candidate-profile-field" data-field="profileSummary">${escapeHtml(draft.profileSummary || "")}</textarea>
        </label>
      </div>

      <div class="candidate-timeline-card collaboration-card">
        <div class="candidate-timeline-head"><div><h4>Team Notes & Mentions</h4><p>Use @name to make ownership visible in the activity trail.</p></div><span>${collaborationNotes.length} note${collaborationNotes.length === 1 ? "" : "s"}</span></div>
        ${deleted || !canWrite ? "" : `<div class="note-composer"><textarea rows="3" data-action="candidate-note-draft" placeholder="Add an update, decision, or @mention…">${escapeHtml(ui.candidates.noteDraft || "")}</textarea><button class="tool-btn primary" type="button" data-action="add-candidate-note">Add note</button></div>`}
        <div class="candidate-timeline-list">${collaborationNotes.length ? collaborationNotes.slice(0, 12).map((note) => `<article class="timeline-event"><strong>${escapeHtml(note.author || "Team member")}</strong><span>${escapeHtml(formatShortDate(note.createdAt || ""))}${Array.isArray(note.mentions) && note.mentions.length ? ` · mentions ${escapeHtml(note.mentions.join(", "))}` : ""}</span><p>${escapeHtml(note.text || "")}</p></article>`).join("") : `<p class="panel-subtitle">No team notes yet.</p>`}</div>
      </div>

      ${renderCandidateDecisionTimeline(selectedCandidate)}

      <div class="candidate-file-card">
        <div>
          <h4>Stage History</h4>
          <p>${stageHistory.length ? `${stageHistory.length} movement${stageHistory.length === 1 ? "" : "s"} tracked` : "No stage movements recorded yet"}</p>
          <span>Tracks who moved the candidate, when, and from which stage.</span>
        </div>
        <div class="stage-history-list">
          ${
            stageHistory.length
              ? stageHistory
                  .slice(0, 5)
                  .map(
                    (entry) => `
                      <p class="stage-history-item">
                        <strong>${escapeHtml(entry.oldStage || "New")} → ${escapeHtml(entry.newStage || "-")}</strong>
                        <span>${escapeHtml(entry.actorName || "System")} · ${escapeHtml(formatShortDate(entry.timestamp || ""))}</span>
                        ${entry.comment ? `<em>${escapeHtml(entry.comment)}</em>` : ""}
                      </p>
                    `
                  )
                  .join("")
              : `<p class="panel-subtitle">Move this candidate in Pipeline or update Stage and Save Changes.</p>`
          }
        </div>
      </div>

      <div class="candidate-timeline-card">
        <div class="candidate-timeline-head">
          <div>
            <h4>Master Timeline</h4>
            <p>${timeline.length ? `${timeline.length} event${timeline.length === 1 ? "" : "s"} tracked` : "No timeline events yet"}</p>
          </div>
          <span>${submissionCount} submission${submissionCount === 1 ? "" : "s"}</span>
        </div>
        <div class="candidate-timeline-list">
          ${
            timeline.length
              ? timeline
                  .slice(0, 8)
                  .map(
                    (event) => `
                      <article class="timeline-event">
                        <strong>${escapeHtml(event.eventType)}</strong>
                        <span>${escapeHtml(formatShortDate(event.timestamp))} · ${escapeHtml(event.user || event.recruiter || "System")}</span>
                        ${event.remarks ? `<p>${escapeHtml(event.remarks)}</p>` : ""}
                      </article>
                    `
                  )
                  .join("")
              : `<p class="panel-subtitle">Timeline starts when a candidate is created, uploaded, parsed, submitted, or moved across stages.</p>`
          }
        </div>
      </div>

      <div class="candidate-file-card">
        <div>
          <h4>Attached CV</h4>
          <p>${escapeHtml(resumeMeta.fileName || "No CV attached")}</p>
          <span>${escapeHtml(resumeMeta.fileType ? `${resumeMeta.fileType} · ${resumeVersions.length || 1} retained version(s)` : "Attach a PDF or DOCX when a genuine CV is available")}</span>
        </div>
        <div class="candidate-file-actions">
          ${
            resumeDownloadUrl
              ? `<button class="tool-btn link-tool-btn" type="button" data-action="preview-candidate-resume">Preview CV</button>
                 <button class="tool-btn link-tool-btn" type="button" data-action="download-candidate-resume">Download exact CV</button>`
              : `<button class="tool-btn" type="button" disabled>No Stored CV</button>`
          }
          ${
            deleted || !canWrite
              ? ""
              : `<label class="tool-btn candidate-upload-label">
                   ${ui.candidates.resumeUploadInProgress ? "Uploading..." : resumeMeta.resumeUrl ? "Replace CV" : "Upload CV"}
                   <input type="file" data-action="candidate-resume-file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" ${ui.candidates.resumeUploadInProgress ? "disabled" : ""} />
                 </label>`
          }
        </div>
      </div>

      ${
        importSource
          ? `<div class="candidate-file-card candidate-import-source">
               <div><h4>Import Source</h4><p>${escapeHtml(importSource.fileName)}</p><span>Spreadsheet import provenance only — this is not a candidate CV.</span></div>
             </div>`
          : ""
      }

      ${renderResumeExtraction(resumeExtraction)}
      ${renderResumeVersions(resumeVersions)}
      ${renderResumeDiagnostics(preview)}

      <div class="candidate-panel-actions">
        <button class="tool-btn" type="button" data-action="email-candidate" ${preview.email ? "" : "disabled"}>Email candidate</button>
        <button class="tool-btn" type="button" data-action="download-followup-calendar" ${normalizeCandidateTracking(preview).nextStepDate ? "" : "disabled"}>Add follow-up to calendar</button>
        <button class="tool-btn" type="button" data-action="preview-candidate-profile">Preview Profile</button>
        <button class="tool-btn" type="button" data-action="download-candidate-json">Export Profile</button>
        <button class="tool-btn" type="button" data-action="apply-resume-extraction" ${deleted || !canWrite || !resumeExtraction ? "disabled" : ""}>Apply Parsed Data to Draft</button>
        <button
          class="tool-btn"
          type="button"
          data-action="reparse-candidate-ai"
          ${deleted || ui.candidates.reparseInProgress || !canWrite || !resumeMeta.resumeUrl ? "disabled" : ""}
        >
          ${ui.candidates.reparseInProgress ? "Re-parsing..." : "Re-parse with AI"}
        </button>
        <button class="tool-btn" type="button" data-action="reset-candidate-profile">Reset</button>
        ${deleted || !canWrite ? "" : `<button class="tool-btn primary" type="button" data-action="save-candidate-profile">Save Changes</button>`}
      </div>
    </aside>
  `;
}

function focusCandidateSidePanel() {
  window.requestAnimationFrame(() => {
    el.sectionContainer?.querySelector("[data-action='close-candidate-sidepanel']")?.focus({ preventScroll: true });
  });
}

function closeCandidateSidePanel() {
  const candidateId = String(ui.candidates.selectedId || "");
  ui.candidates.selectedId = "";
  ui.candidates.editDraft = null;
  renderSection();
  window.requestAnimationFrame(() => {
    const candidateRow = Array.from(el.sectionContainer?.querySelectorAll("[data-action='open-candidate-sidepanel']") || []).find(
      (row) => String(row.dataset.candidateId || "") === candidateId
    );
    candidateRow?.focus({ preventScroll: true });
  });
}

function candidateDraftFromRecord(candidate) {
  const input = candidate || {};
  const tracking = normalizeCandidateTracking(input);
  return {
    id: String(input.id || ""),
    name: String(input.name || ""),
    email: String(input.email || ""),
    phone: String(input.phone || ""),
    linkedin: getCandidateLinkedIn(input),
    currentRole: String(input.currentRole || ""),
    experienceYears: input.experienceYears == null ? "" : String(input.experienceYears),
    currentCompany: String(input.currentCompany || ""),
    location: String(input.location || ""),
    education: String(input.education || ""),
    stage: PIPELINE_STAGES.includes(input.stage) ? input.stage : "Identified",
    jobId: String(input.jobId || ""),
    closureType: tracking.closureType,
    trackingStatus: tracking.trackingStatus,
    screenedAt: tracking.screenedAt,
    submittedAt: tracking.submittedAt,
    rejectedAt: tracking.rejectedAt,
    rejectionReason: tracking.rejectionReason,
    nextStep: tracking.nextStep,
    nextStepDate: tracking.nextStepDate,
    technicalRating: tracking.technicalRating == null ? "" : String(tracking.technicalRating),
    communicationRating: tracking.communicationRating == null ? "" : String(tracking.communicationRating),
    overallRating: tracking.overallRating == null ? "" : String(tracking.overallRating),
    ratingNotes: tracking.ratingNotes,
    source: String(input.source || ""),
    recruiter: String(input.recruiter || ""),
    skills: Array.isArray(input.skills) ? input.skills.join(", ") : String(input.skills || ""),
    keywords: Array.isArray(input.keywords) ? input.keywords.join(", ") : String(input.keywords || ""),
    profileSummary: String(input.profileSummary || "")
  };
}

function buildCandidateFromDraft(baseCandidate, draft) {
  const base = baseCandidate || {};
  const safeDraft = draft || {};
  const skills = uniqueStringsLocal(splitMultiDelimiter(safeDraft.skills || ""));
  const keywords = uniqueStringsLocal(
    splitMultiDelimiter(safeDraft.keywords || "").map((item) => String(item || "").toLowerCase())
  );
  const summary = cleanText(safeDraft.profileSummary || "");
  const currentRole = cleanText(safeDraft.currentRole || "") || inferCurrentRoleFromText(`${summary} ${skills.join(" ")}`);
  const tracking = normalizeCandidateTracking({
    ...base,
    closureType: safeDraft.closureType,
    trackingStatus: safeDraft.trackingStatus,
    screenedAt: safeDraft.screenedAt,
    submittedAt: safeDraft.submittedAt,
    rejectedAt: safeDraft.rejectedAt,
    rejectionReason: safeDraft.rejectionReason,
    nextStep: safeDraft.nextStep,
    nextStepDate: safeDraft.nextStepDate,
    technicalRating: safeDraft.technicalRating,
    communicationRating: safeDraft.communicationRating,
    overallRating: safeDraft.overallRating,
    ratingNotes: safeDraft.ratingNotes
  });
  const parsedData =
    base.parsedData && typeof base.parsedData === "object" && !Array.isArray(base.parsedData)
      ? { ...base.parsedData }
      : {};
  parsedData.tracking = { ...tracking };
  parsedData.linkedin = normalizeLinkedInUrl(safeDraft.linkedin || "");

  return {
    ...base,
    id: String(base.id || safeDraft.id || ""),
    name: cleanText(safeDraft.name || base.name || "Unknown Candidate"),
    email: cleanText(safeDraft.email || ""),
    phone: cleanText(safeDraft.phone || ""),
    linkedin: normalizeLinkedInUrl(safeDraft.linkedin || ""),
    skills,
    source: cleanText(safeDraft.source || base.source || "Unknown"),
    recruiter: cleanText(safeDraft.recruiter || base.recruiter || "Unassigned"),
    stage: PIPELINE_STAGES.includes(safeDraft.stage) ? safeDraft.stage : base.stage || "Identified",
    jobId: cleanText(safeDraft.jobId || ""),
    closureType: tracking.closureType,
    trackingStatus: tracking.trackingStatus,
    screenedAt: tracking.screenedAt,
    submittedAt: tracking.submittedAt,
    rejectedAt: tracking.rejectedAt,
    rejectionReason: tracking.rejectionReason,
    nextStep: tracking.nextStep,
    nextStepDate: tracking.nextStepDate,
    technicalRating: tracking.technicalRating,
    communicationRating: tracking.communicationRating,
    overallRating: tracking.overallRating,
    ratingNotes: tracking.ratingNotes,
    createdAt: String(base.createdAt || todayISO()),
    profileSummary: summary,
    keywords: keywords.length ? keywords : extractCatalogSkills(`${skills.join(" ")} ${summary}`),
    experienceYears: parseNullableNumber(safeDraft.experienceYears),
    currentRole,
    location: cleanText(safeDraft.location || ""),
    education: cleanText(safeDraft.education || ""),
    currentCompany: cleanText(safeDraft.currentCompany || ""),
    resumeUrl: String(base.resumeUrl || ""),
    parsedData,
    status: normalizeCandidateStatus(base.status),
    deletedAt: base.deletedAt ? String(base.deletedAt) : null
  };
}

function exportSelectedCandidateProfile() {
  const selectedId = String(ui.candidates.selectedId || "");
  const draft = ui.candidates.editDraft;
  if (!selectedId || !draft) return;

  const existing = findCandidateByIdAnywhere(selectedId);
  if (!existing) return;

  const payload = buildCandidateFromDraft(existing, draft);
  const resumeMeta = getCandidateResumeMeta(payload);
  const exportHtml = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(payload.name || "Candidate Profile")}</title><style>body{font:15px/1.5 Arial,sans-serif;color:#172033;max-width:850px;margin:40px auto;padding:0 24px}h1{margin-bottom:4px}.meta{color:#526071}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin:24px 0}.block{border-top:1px solid #d8deea;padding-top:16px;margin-top:20px}@media print{body{margin:0}}</style></head><body><h1>${escapeHtml(payload.name || "Candidate")}</h1><p class="meta">Candidate profile exported from Agodly ATS</p><div class="grid"><div><strong>Email</strong><br>${escapeHtml(payload.email || "-")}</div><div><strong>Phone</strong><br>${escapeHtml(payload.phone || "-")}</div><div><strong>Current role</strong><br>${escapeHtml(payload.currentRole || "-")}</div><div><strong>Current company</strong><br>${escapeHtml(payload.currentCompany || "-")}</div><div><strong>Experience</strong><br>${payload.experienceYears == null ? "-" : `${escapeHtml(String(payload.experienceYears))} years`}</div><div><strong>Location</strong><br>${escapeHtml(payload.location || "-")}</div><div><strong>Education</strong><br>${escapeHtml(payload.education || "-")}</div><div><strong>Pipeline stage</strong><br>${escapeHtml(payload.stage || "-")}</div></div><section class="block"><h2>Skills</h2><p>${escapeHtml((payload.skills || []).join(", ") || "-")}</p></section><section class="block"><h2>Profile summary</h2><p>${escapeHtml(payload.profileSummary || "-")}</p></section><section class="block"><h2>CV</h2><p>${escapeHtml(resumeMeta.fileName || "No CV attached")}</p></section></body></html>`;
  const blob = new Blob([exportHtml], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  const safeName = String(payload.name || "candidate")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  anchor.download = `${safeName || "candidate"}-profile.html`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function applySelectedResumeExtractionToDraft() {
  const candidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
  const extraction = getCandidateResumeExtraction(candidate);
  if (!candidate || !extraction || !ui.candidates.editDraft) return;
  const next = { ...ui.candidates.editDraft };
  const assign = (field, value) => {
    if (value !== undefined && value !== null && String(value).trim()) next[field] = String(value).trim();
  };
  assign("name", extraction.fullName);
  assign("email", extraction.email);
  assign("phone", extraction.phone);
  assign("location", extraction.location);
  assign("currentRole", extraction.currentRole);
  assign("currentCompany", extraction.currentCompany);
  assign("profileSummary", extraction.profileSummary);
  assign("experienceYears", extraction.totalExperienceYears);
  if (Array.isArray(extraction.education) && extraction.education.length) next.education = extraction.education.join(" | ");
  if (Array.isArray(extraction.skills) && extraction.skills.length) next.skills = extraction.skills.join(", ");
  assign("linkedin", extraction.linkedin);
  ui.candidates.editDraft = next;
  renderSection();
  alert("Parsed CV data was applied to the editable draft. Review the fields and select Save Changes to keep them.");
}

async function uploadSelectedCandidateResume(file) {
  const candidateId = String(ui.candidates.selectedId || "");
  if (!candidateId || ui.candidates.resumeUploadInProgress) return;
  const extension = getFileExtension(file?.name || "").toLowerCase();
  if (!new Set(["pdf", "docx"]).has(extension)) {
    alert("Only PDF and DOCX CV files are supported.");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    alert("CV file must be 10MB or smaller.");
    return;
  }
  if (!ui.api.connected) {
    alert("Backend is disconnected. CV files cannot be stored safely right now.");
    return;
  }

  ui.candidates.resumeUploadInProgress = true;
  renderSection();
  try {
    const form = new FormData();
    form.append("resume", file);
    const response = await fetch(buildApiUrl(API_ROUTES.candidateResume(candidateId)), {
      method: "PUT",
      headers: getAuthHeaders(),
      body: form
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      throw new Error(payload?.error?.message || "Could not store the CV");
    }
    const updated = mapApiCandidateToLocal(payload.candidate);
    upsertCandidateInState(updated);
    ui.candidates.selectedId = updated.id;
    ui.candidates.editDraft = candidateDraftFromRecord(updated);
    recordActivity("candidate", `CV version stored for ${updated.name}`);
    saveAndRender();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Could not store the CV");
  } finally {
    ui.candidates.resumeUploadInProgress = false;
    renderSection();
  }
}

async function copySelectedCandidateLinkedIn() {
  const candidate = buildSelectedCandidatePreview();
  const linkedInUrl = normalizeLinkedInUrl(candidate?.linkedin || "");
  if (!linkedInUrl) return;
  await copyTextToClipboard(linkedInUrl, "LinkedIn profile link copied.");
}

async function copySelectedCandidateResumeLink() {
  const candidate = buildSelectedCandidatePreview();
  const resumeUrl = getCandidateResumeDownloadUrl(candidate);
  if (!resumeUrl) return;
  await copyTextToClipboard(resumeUrl, "Original CV download link copied.");
}

async function downloadSelectedCandidateResume(candidate = buildSelectedCandidatePreview()) {
  if (!candidate?.id) return;

  const resumeUrl = getCandidateResumeDownloadUrl(candidate);
  if (!resumeUrl) {
    alert("No stored original CV is available for this candidate.");
    return;
  }

  try {
    const response = await fetch(resumeUrl, {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/octet-stream" })
    });

    if (!response.ok) {
      throw new Error("Could not download stored CV.");
    }

    const blob = await response.blob();
    const resumeMeta = getCandidateResumeMeta(candidate);
    const anchor = document.createElement("a");
    const objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
    anchor.download = resumeMeta.fileName || `${candidate.name || "candidate"}-resume`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Could not download stored CV.");
  }
}

function openSelectedCandidateProfilePreview() {
  const candidate = buildSelectedCandidatePreview();
  if (!candidate?.id) return;

  ensureCandidateProfileDialogMounted();
  const resumeMeta = getCandidateResumeMeta(candidate);
  el.candidateProfileTitle.textContent = `Candidate Preview: ${candidate.name || "Candidate"}`;
  el.candidateProfileContent.innerHTML = `
    <section class="profile-block">
      <h4>Candidate Profile</h4>
      <div class="profile-grid">
        <p><strong>Name:</strong> ${escapeHtml(candidate.name || "-")}</p>
        <p><strong>Phone:</strong> ${escapeHtml(candidate.phone || "-")}</p>
        <p><strong>Email:</strong> ${escapeHtml(candidate.email || "-")}</p>
        <p><strong>Total Experience:</strong> ${candidate.experienceYears == null ? "-" : `${candidate.experienceYears} yrs`}</p>
        <p><strong>Location:</strong> ${escapeHtml(candidate.location || "-")}</p>
        <p><strong>Current Role:</strong> ${escapeHtml(getCandidateCurrentRole(candidate) || "-")}</p>
        <p><strong>Current Company:</strong> ${escapeHtml(candidate.currentCompany || "-")}</p>
        <p><strong>Source:</strong> ${escapeHtml(candidate.source || "-")}</p>
        <p><strong>Uploaded By / Recruiter:</strong> ${escapeHtml(getCandidateUploadedBy(candidate) || "-")}</p>
        <p><strong>Stage:</strong> ${escapeHtml(candidate.stage || "-")}</p>
        <p><strong>CV:</strong> ${escapeHtml(resumeMeta.fileName || "Manual profile - no CV uploaded")}</p>
      </div>
      <p class="profile-summary"><strong>Skills:</strong> ${escapeHtml((candidate.skills || []).join(", ") || "-")}</p>
      <p class="profile-summary"><strong>Summary:</strong> ${escapeHtml(candidate.profileSummary || "No summary added yet.")}</p>
    </section>
  `;
  el.candidateProfileDialog.showModal();
}

function getCandidateUploadedBy(candidate) {
  const parsedData = candidate?.parsedData && typeof candidate.parsedData === "object" ? candidate.parsedData : {};
  return String(parsedData.uploadedBy || candidate?.uploadedBy || candidate?.recruiter || "").trim();
}

async function previewSelectedCandidateResume() {
  const candidate = buildSelectedCandidatePreview();
  if (!candidate?.id) return;

  const resumeUrl = getCandidateResumeDownloadUrl(candidate);
  if (!resumeUrl) {
    alert("No stored original CV is available for this candidate.");
    return;
  }

  try {
    const response = await fetch(resumeUrl, {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/octet-stream" })
    });

    if (!response.ok) {
      throw new Error("Could not preview stored CV.");
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const opened = window.open(objectUrl, "_blank", "noopener,noreferrer");
    if (!opened) {
      alert("Popup blocked. Use Download CV or allow popups to preview the original file.");
      URL.revokeObjectURL(objectUrl);
      return;
    }

    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Could not preview stored CV.");
  }
}

function buildSelectedCandidatePreview() {
  const selectedId = String(ui.candidates.selectedId || "");
  const draft = ui.candidates.editDraft;
  if (!selectedId || !draft) return null;

  const existing = findCandidateByIdAnywhere(selectedId);
  if (!existing) return null;
  return buildCandidateFromDraft(existing, draft);
}

class DuplicateCandidateError extends Error {
  constructor(message, duplicates) {
    super(message);
    this.name = "DuplicateCandidateError";
    this.duplicates = Array.isArray(duplicates) ? duplicates.map(mapApiCandidateToLocal) : [];
  }
}

async function createCandidateViaBackend(candidate, allowDuplicate = false) {
  const response = await fetch(buildApiUrl(API_ROUTES.createCandidate), {
    method: "POST",
    headers: getAuthHeaders({
      "Content-Type": "application/json",
      Accept: "application/json"
    }),
    body: JSON.stringify({
      ...candidate,
      allowDuplicate
    })
  });

  const payload = await response.json().catch(() => ({}));

  if (response.status === 409 && payload?.error?.code === "DUPLICATE_CANDIDATE") {
    throw new DuplicateCandidateError(payload.error.message || "Potential duplicate candidate found", payload.duplicates || []);
  }

  if (!response.ok || !payload?.success || !payload?.candidate) {
    throw new Error(payload?.error?.message || "Could not create candidate");
  }

  return mapApiCandidateToLocal(payload.candidate);
}

async function updateCandidateFields(candidateId, changes, activityLabel = "Candidate updated") {
  if (!canCurrentUserWriteRecords() || !ui.api.connected) throw new Error("Candidate changes require an active write-enabled session.");
  const existing = findCandidateByIdAnywhere(candidateId);
  if (!existing) throw new Error("Candidate not found.");
  const next = { ...existing, ...changes };
  if (Object.prototype.hasOwnProperty.call(changes, "nextStepDate")) {
    const parsedData = existing.parsedData && typeof existing.parsedData === "object" && !Array.isArray(existing.parsedData)
      ? { ...existing.parsedData }
      : {};
    parsedData.tracking = { ...normalizeCandidateTracking(existing), nextStepDate: normalizeDateOnly(changes.nextStepDate) };
    next.parsedData = parsedData;
    next.nextStepDate = normalizeDateOnly(changes.nextStepDate);
  }
  const response = await fetch(buildApiUrl(API_ROUTES.updateCandidate(candidateId)), {
    method: "PUT",
    headers: getAuthHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
    body: JSON.stringify(next)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.success || !payload?.candidate) throw new Error(payload?.error?.message || "Candidate update failed.");
  const updated = mapApiCandidateToLocal(payload.candidate);
  upsertCandidateInState(updated);
  const pageIndex = (ui.candidates.pageRows || []).findIndex((item) => item.id === updated.id);
  if (pageIndex >= 0) ui.candidates.pageRows[pageIndex] = updated;
  invalidateCandidateDecisionTimeline(updated.id);
  recordActivity("candidate", `${activityLabel}: ${updated.name}`, { action: "candidate.quick-update", candidateId: updated.id });
  return updated;
}

function invalidateCandidateDecisionTimeline(candidateId) {
  const id = String(candidateId || "").trim();
  if (!id) return;
  delete ui.candidates.decisionTimelineByCandidateId[id];
  if (String(ui.candidates.selectedId || "") === id) {
    void loadCandidateDecisionTimeline(id, true);
  }
}

async function loadCandidateDecisionTimeline(candidateId, force = false) {
  const id = String(candidateId || "").trim();
  if (!id || !ui.api.connected) return;
  if (!force && Object.prototype.hasOwnProperty.call(ui.candidates.decisionTimelineByCandidateId || {}, id)) return;
  if (ui.candidates.decisionTimelineLoading?.[id]) return;
  ui.candidates.decisionTimelineLoading[id] = true;
  if (String(ui.candidates.selectedId || "") === id) renderSection();
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.candidateDecisionTimeline(id)), {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) throw new Error(payload?.error?.message || "Could not load the decision timeline.");
    ui.candidates.decisionTimelineByCandidateId[id] = Array.isArray(payload?.data?.events) ? payload.data.events : [];
  } catch (error) {
    delete ui.candidates.decisionTimelineByCandidateId[id];
    if (String(ui.candidates.selectedId || "") === id) {
      alert(error instanceof Error ? error.message : "Could not load the decision timeline.");
    }
  } finally {
    delete ui.candidates.decisionTimelineLoading[id];
    if (String(ui.candidates.selectedId || "") === id) renderSection();
  }
}

async function quickUpdateCandidate(candidateId, field, value) {
  const allowed = new Set(["currentRole", "recruiter", "jobId", "nextStepDate"]);
  if (!allowed.has(field)) return;
  try {
    const existing = findCandidateByIdAnywhere(candidateId);
    const previousValue = field === "nextStepDate" ? normalizeCandidateTracking(existing).nextStepDate : existing?.[field];
    await updateCandidateFields(candidateId, { [field]: value }, `Grid field ${field} updated`);
    ui.candidates.undoStack = [{ candidateId, field, value: previousValue ?? "" }, ...(ui.candidates.undoStack || [])].slice(0, 20);
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Grid edit could not be saved.");
    renderSection();
  }
}

async function undoLastCandidateGridEdit() {
  const [last, ...remaining] = ui.candidates.undoStack || [];
  if (!last) return;
  try {
    await updateCandidateFields(last.candidateId, { [last.field]: last.value }, `Grid edit undone`);
    ui.candidates.undoStack = remaining;
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "The last edit could not be undone.");
  }
}

async function applyCandidateBulkUpdate() {
  const ids = [...new Set(ui.candidates.selectedIds || [])];
  if (!ids.length) return;
  const field = ui.candidates.bulkField || "jobId";
  const value = ui.candidates.bulkValue || "";
  if (field === "recruiter" && !String(value).trim()) {
    alert("Enter a recruiter name before applying.");
    return;
  }
  if (field === "nextStepDate" && !value) {
    alert("Choose a follow-up date before applying.");
    return;
  }
  if (!window.confirm(`Apply this change to ${ids.length} candidate(s)? Each record will keep its existing history and data.`)) return;
  let completed = 0;
  const failures = [];
  for (const id of ids) {
    try {
      await updateCandidateFields(id, { [field]: value }, `Bulk ${field} updated`);
      completed += 1;
    } catch (error) {
      failures.push(error instanceof Error ? error.message : "Update failed");
    }
  }
  ui.candidates.selectedIds = failures.length ? ids.slice(completed) : [];
  ui.candidates.lastQueryKey = "";
  renderSection();
  alert(`${completed} candidate(s) updated.${failures.length ? ` ${failures.length} failed: ${failures[0]}` : ""}`);
}

function exportSelectedCandidatesCsv() {
  const ids = new Set(ui.candidates.selectedIds || []);
  const rows = state.candidates.filter((candidate) => ids.has(candidate.id));
  if (!rows.length) return;
  const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const columns = ["Name", "Email", "Phone", "Current Role", "Experience", "Location", "Skills", "Stage", "Job", "Recruiter", "Follow-up", "Source"];
  const csv = [columns.map(quote).join(","), ...rows.map((candidate) => {
    const job = findById(state.jobs, candidate.jobId);
    return [candidate.name, candidate.email, candidate.phone, candidate.currentRole, candidate.experienceYears, candidate.location, (candidate.skills || []).join("; "), candidate.stage, job?.title || "", candidate.recruiter, normalizeCandidateTracking(candidate).nextStepDate, candidate.source].map(quote).join(",");
  })].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `agodly-candidates-${todayISO()}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
  recordActivity("candidate", `Exported ${rows.length} selected candidate(s) to CSV`);
}

async function addCandidateCollaborationNote() {
  const candidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
  const text = String(ui.candidates.noteDraft || "").trim();
  if (!candidate || !text) return;
  const actor = getCurrentUser();
  const parsedData = candidate.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? { ...candidate.parsedData }
    : {};
  const mentions = [...text.matchAll(/(^|\s)@([a-zA-Z][\w.-]*(?:\s+[a-zA-Z][\w.-]*)?)/g)].map((match) => match[2].trim());
  const note = { id: uid("note"), text, mentions, author: actor?.name || "Team member", authorEmail: actor?.email || "", createdAt: new Date().toISOString() };
  parsedData.collaborationNotes = [note, ...getCandidateCollaborationNotes(candidate)].slice(0, 100);
  parsedData.timeline = [{ id: uid("evt"), eventType: "Team note", candidateId: candidate.id, timestamp: note.createdAt, user: note.author, remarks: text }, ...getCandidateTimeline(candidate)].slice(0, 200);
  try {
    const updated = await updateCandidateFields(candidate.id, { parsedData }, "Team note added");
    ui.candidates.noteDraft = "";
    ui.candidates.editDraft = candidateDraftFromRecord(updated);
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "The note could not be saved.");
  }
}

function openCandidateEmailTemplate() {
  const candidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
  if (!candidate?.email) return;
  const job = findById(state.jobs, candidate.jobId);
  const tracking = normalizeCandidateTracking(candidate);
  const subject = `Agodly update${job?.title ? `: ${job.title}` : " on your application"}`;
  const body = `Hi ${candidate.name || "there"},\n\nI’m following up regarding ${job?.title || candidate.currentRole || "your application"}.${tracking.nextStep ? `\n\nNext step: ${tracking.nextStep}` : ""}${tracking.nextStepDate ? `\nPlanned date: ${tracking.nextStepDate}` : ""}\n\nRegards,\n${getCurrentUser()?.name || "Agodly Recruitment Team"}`;
  window.location.href = `mailto:${encodeURIComponent(candidate.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  recordActivity("communication", `Email template opened for ${candidate.name}`, { candidateId: candidate.id, action: "candidate.email-template" });
}

function downloadCandidateFollowUpCalendar() {
  const candidate = findCandidateByIdAnywhere(ui.candidates.selectedId);
  const tracking = normalizeCandidateTracking(candidate);
  if (!candidate || !tracking.nextStepDate) return;
  const compactDate = tracking.nextStepDate.replace(/-/g, "");
  const escapeIcs = (value) => String(value || "").replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
  const job = findById(state.jobs, candidate.jobId);
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agodly ATS//Follow-up//EN", "BEGIN:VEVENT",
    `UID:${candidate.id}-${compactDate}@agodly.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART;VALUE=DATE:${compactDate}`, `DTEND;VALUE=DATE:${compactDate}`,
    `SUMMARY:${escapeIcs(`Follow up: ${candidate.name}`)}`,
    `DESCRIPTION:${escapeIcs(`${tracking.nextStep || "Candidate follow-up"}${job?.title ? ` for ${job.title}` : ""}`)}`,
    "END:VEVENT", "END:VCALENDAR"
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${String(candidate.name || "candidate").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-follow-up.ics`;
  anchor.click();
  URL.revokeObjectURL(url);
  recordActivity("communication", `Calendar follow-up created for ${candidate.name}`, { candidateId: candidate.id, action: "candidate.calendar" });
}

async function saveCandidateProfileDraft() {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can view records but cannot edit candidate profiles.");
    return;
  }

  const selectedId = String(ui.candidates.selectedId || "");
  const draft = ui.candidates.editDraft;
  if (!selectedId || !draft) return;

  const existing = findCandidateByIdAnywhere(selectedId);
  if (!existing) return;

  const localCandidate = buildCandidateFromDraft(existing, draft);
  if (existing.stage !== localCandidate.stage) {
    ui.candidates.editDraft.stage = existing.stage;
    alert("Pipeline stage changes require the Stage Movement modal. Use the Pipeline board stage dropdown and complete mandatory feedback.");
    renderSection();
    return;
  }

  if (!ui.api.connected) {
    alert("Candidate edits require the backend database. Start the backend and try again; no local-only changes were saved.");
    return;
  }

  let updated = localCandidate;
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.updateCandidate(selectedId)), {
      method: "PUT",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify(localCandidate)
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      alert(payload?.error?.message || "Candidate profile could not be saved to the database.");
      return;
    }
    updated = mapApiCandidateToLocal(payload.candidate);
  } catch (_error) {
    ui.api.connected = false;
    ui.api.message = "Backend disconnected";
    renderApiStatus();
    alert("Candidate profile could not be saved because the backend is unavailable. No local-only changes were saved.");
    return;
  }

  upsertCandidateInState(updated);
  invalidateCandidateDecisionTimeline(updated.id);
  if (ui.api.connected) {
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    void ensureCandidatesPageLoaded({ force: true });
  }
  ui.candidates.selectedId = updated.id;
  ui.candidates.editDraft = candidateDraftFromRecord(updated);
  recordActivity("candidate", `Candidate updated: ${updated.name}`, {
    action: "candidate.update",
    candidateId: updated.id
  });
  saveAndRender();
}

async function moveCandidateStage(candidateId, nextStage, movement = {}) {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can view pipeline stages but cannot move candidates.");
    renderSection();
    return;
  }

  const selectedId = String(candidateId || "").trim();
  const stage = PIPELINE_STAGES.includes(nextStage) ? nextStage : "";
  if (!selectedId || !stage) return;

  const existing = findCandidateByIdAnywhere(selectedId);
  if (!existing || existing.stage === stage) {
    renderSection();
    return;
  }

  if (isCandidateDeleted(existing)) {
    alert("Restore this candidate before moving pipeline stage.");
    renderSection();
    return;
  }

  const requirement = findById(state.jobs, movement.jobId || existing.jobId);
  if (stage === "Submitted" && isSharedRequirement(requirement)) {
    closeRecordDialog();
    openRequirementSubmission(requirement.id, existing.id);
    return;
  }

  const oldStage = existing.stage;
  let updated = {
    ...existing,
    stage
  };
  appendCandidateStageHistory(updated, oldStage, stage, movement);
  if (stage === "Onboarded") {
    const deploymentClientId = String(movement.clientId || "").trim();
    const deploymentClient = findById(state.clients, deploymentClientId);
    if (!deploymentClientId || !deploymentClient) {
      alert("A valid deployment client is required before onboarding a candidate.");
      renderSection();
      return;
    }
    updated.parsedData = {
      ...(updated.parsedData && typeof updated.parsedData === "object" ? updated.parsedData : {}),
      deployment: {
        clientId: deploymentClientId,
        clientName: deploymentClient.name,
        assignedAt: new Date().toISOString(),
        assignedBy: getCurrentUser()?.name || "System"
      }
    };
  }

  if (!ui.api.connected) {
    alert("Pipeline movement requires the backend database. No local-only stage change was saved.");
    renderSection();
    return;
  }

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.updateCandidate(selectedId)), {
      method: "PUT",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify(updated)
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      alert(payload?.error?.message || "Pipeline stage could not be saved to the database.");
      renderSection();
      return;
    }
    updated = mapApiCandidateToLocal(payload.candidate);
  } catch (_error) {
    ui.api.connected = false;
    ui.api.message = "Backend disconnected";
    renderApiStatus();
    alert("Pipeline stage could not be saved because the backend is unavailable. No local-only change was saved.");
    renderSection();
    return;
  }

  upsertCandidateInState(updated);
  if (stage === "Onboarded") {
    const deployment = updated.parsedData?.deployment && typeof updated.parsedData.deployment === "object" ? updated.parsedData.deployment : {};
    const clientId = String(deployment.clientId || movement.clientId || "").trim();
    const client = findById(state.clients, clientId);
    let placement = findPlacementForCandidate(updated.id);
    if (!placement) {
      placement = {
        id: uid("plc"),
        candidateId: updated.id,
        jobId: String(movement.jobId || updated.jobId || ""),
        clientId,
        recruiter: updated.recruiter || movement.recruiter || getCurrentUser()?.name || "Unassigned",
        revenue: 0,
        cost: 0,
        margin: 0,
        date: String(movement.movementDate || todayISO()),
        engagementType: getPlacementEngagementType(null, findById(state.jobs, movement.jobId || updated.jobId), updated),
        projectStartDate: "",
        projectEndDate: ""
      };
      state.placements.push(placement);
    } else {
      placement.clientId = clientId;
      placement.jobId = placement.jobId || String(movement.jobId || updated.jobId || "");
      placement.recruiter = placement.recruiter || updated.recruiter || movement.recruiter || "Unassigned";
    }
    placement.clientName = client?.name || "";
  }
  invalidateCandidateDecisionTimeline(updated.id);
  if (ui.candidates.selectedId === updated.id) {
    ui.candidates.editDraft = candidateDraftFromRecord(updated);
  }
  recordActivity("pipeline", `${updated.name} moved from ${oldStage} to ${stage}`, {
    action: "candidate.stage.move",
    candidateId: updated.id,
    oldStage,
    newStage: stage,
    remarks: movement.feedback || movement.reason || "",
    nextFollowUpDate: movement.nextFollowUpDate || ""
  });
  if (stage === "Onboarded") {
    await saveAndRenderSyncNow("Candidate onboarded with client assignment and synced.");
    return;
  }
  saveAndRender();
}

async function submitStageMovementDialog(data) {
  const candidateId = String(el.recordDialog.dataset.candidateId || "").trim();
  const nextStage = String(el.recordDialog.dataset.nextStage || "").trim();
  const isPoolMovement = nextStage === "Pool";
  const attachmentInput = el.recordForm.querySelector("input[name='attachment']");
  const movement = {
    movementDate: String(data.movementDate || "").trim(),
    movementTime: String(data.movementTime || "").trim(),
    clientId: String(data.clientId || "").trim().replace("__manual__", ""),
    vendor: String(data.vendor || "").trim(),
    endClient: String(data.endClient || "").trim(),
    jobId: String(data.jobId || "").trim().replace("__unassigned__", ""),
    recruiter: String(data.recruiter || "").trim(),
    previousStage: String(data.previousStage || "").trim(),
    currentStage: String(data.currentStage || nextStage).trim(),
    feedback: String(data.feedback || "").trim(),
    reason: String(data.reason || "").trim(),
    nextFollowUpDate: String(data.nextFollowUpDate || "").trim(),
    priority: String(data.priority || "Medium").trim(),
    movementOwner: String(data.movementOwner || "").trim(),
    attachment: attachmentInput?.files?.[0] || null
  };

  const requiredFields = [
    ["Movement Date", movement.movementDate],
    ["Movement Time", movement.movementTime],
    ["Recruiter", movement.recruiter],
    ["Feedback", movement.feedback],
    ["Reason", movement.reason],
    ["Priority", movement.priority],
    ["Movement Owner", movement.movementOwner]
  ];
  if (!isPoolMovement) {
    requiredFields.push(["Job", movement.jobId || data.jobId]);
    requiredFields.push(["Next Follow-up Date", movement.nextFollowUpDate]);
  }
  if (nextStage === "Onboarded") {
    requiredFields.push(["Deployment client", movement.clientId]);
    if (!findById(state.clients, movement.clientId)) {
      alert("Choose a valid client from the organisation before onboarding this candidate.");
      return;
    }
  }
  const missing = requiredFields.filter(([, value]) => !String(value || "").trim());

  if (missing.length) {
    alert(`Complete mandatory fields before moving stage: ${missing.map(([label]) => label).join(", ")}`);
    return;
  }

  const sharedJob = findById(state.jobs, movement.jobId || findCandidateByIdAnywhere(candidateId)?.jobId);
  if (nextStage === "Submitted" && isSharedRequirement(sharedJob)) {
    if (!isSharedRequirementOpen(sharedJob)) {
      alert("This requirement is not accepting submissions.");
      return;
    }
    closeRecordDialog();
    openRequirementSubmission(sharedJob.id, candidateId);
    return;
  }
  await moveCandidateStage(candidateId, nextStage, movement);
  el.recordForm?.reset();
  closeRecordDialog();
}

async function reparseCandidateProfileWithAI() {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can view candidates but cannot re-parse or alter profiles.");
    return;
  }

  const selectedId = String(ui.candidates.selectedId || "");
  if (!selectedId || ui.candidates.reparseInProgress) return;

  const candidate = findCandidateByIdAnywhere(selectedId);
  if (!candidate) return;

  if (isCandidateDeleted(candidate)) {
    alert("Cannot re-parse a deleted candidate profile.");
    return;
  }

  if (!ui.api.connected) {
    alert("Backend is disconnected. Start backend to run AI re-parse.");
    return;
  }

  ui.candidates.reparseInProgress = true;
  renderSection();

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.reparseCandidate(selectedId)), {
      method: "POST",
      headers: getAuthHeaders({ Accept: "application/json" })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      throw new Error(payload?.error?.message || "AI re-parse failed");
    }

    const updated = mapApiCandidateToLocal(payload.candidate);
    upsertCandidateInState(updated);
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    void ensureCandidatesPageLoaded({ force: true });
    ui.candidates.selectedId = updated.id;
    ui.candidates.editDraft = candidateDraftFromRecord(updated);

    recordActivity("candidate", `Candidate re-parsed with AI: ${updated.name}`);
    saveAndRender();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not re-parse candidate";
    alert(message);
  } finally {
    ui.candidates.reparseInProgress = false;
    renderSection();
  }
}

async function deleteCandidateRecord(candidateId) {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can view candidates but cannot delete records.");
    return;
  }

  const selectedId = String(candidateId || "").trim();
  if (!selectedId) return;

  const candidate = findCandidateByIdAnywhere(selectedId);
  if (!candidate) return;

  if (isCandidateDeleted(candidate)) {
    alert("Candidate is already in deleted candidates.");
    return;
  }

  const firstConfirm = confirm(`Move ${candidate.name} to Deleted Candidates?`);
  if (!firstConfirm) return;

  const secondConfirm = prompt('Type DELETE to confirm this action');
  if (String(secondConfirm || "").trim().toUpperCase() !== "DELETE") {
    alert("Delete cancelled. Confirmation text did not match.");
    return;
  }

  if (!ui.api.connected) {
    alert("Deleting candidates requires the backend database. No local-only delete was saved.");
    return;
  }

  let updated = candidate;
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.deleteCandidate(selectedId)), {
      method: "POST",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify({
        confirmationToken: "DELETE"
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      alert(payload?.error?.message || "Candidate could not be moved to Deleted Candidates.");
      return;
    }
    updated = mapApiCandidateToLocal(payload.candidate);
  } catch (_error) {
    ui.api.connected = false;
    ui.api.message = "Backend disconnected";
    renderApiStatus();
    alert("Candidate could not be deleted because the backend is unavailable. No local-only delete was saved.");
    return;
  }

  upsertCandidateInState(updated);
  ui.candidates.selectedId = "";
  ui.candidates.editDraft = null;
  ui.candidates.view = "active";
  if (ui.api.connected) {
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    void ensureCandidatesPageLoaded({ force: true });
  }
  recordActivity("candidate", `Candidate moved to Deleted Candidates: ${candidate.name}`);
  saveAndRender();
}

async function permanentlyDeleteCandidateRecord(candidateId) {
  if (!canCurrentUserAccessExecutiveFinance()) {
    alert("Only the CEO or Managing Director can permanently erase candidate data.");
    return;
  }

  const selectedId = String(candidateId || "").trim();
  const candidate = findCandidateByIdAnywhere(selectedId);
  if (!candidate || !isCandidateDeleted(candidate)) {
    alert("Move the candidate to Deleted Candidates before permanently erasing it.");
    return;
  }

  const firstConfirm = confirm(`Permanently erase ${candidate.name}, including linked placement revenue, interviews, activity, decision history, and stored CV files? This cannot be undone.`);
  if (!firstConfirm) return;

  const confirmationName = prompt(`Type the exact candidate name to permanently erase this record:\n${candidate.name}`);
  if (String(confirmationName || "").trim() !== candidate.name) {
    alert("Permanent erase cancelled. The candidate name did not match exactly.");
    return;
  }

  if (!ui.api.connected) {
    alert("Permanent erasure requires the backend database. No local-only data was removed.");
    return;
  }

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.permanentlyDeleteCandidate(selectedId)), {
      method: "DELETE",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmationName: candidate.name })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) {
      alert(payload?.error?.message || "Candidate data could not be permanently erased.");
      return;
    }
  } catch (_error) {
    ui.api.connected = false;
    ui.api.message = "Backend disconnected";
    renderApiStatus();
    alert("Candidate data could not be permanently erased because the backend is unavailable.");
    return;
  }

  state.candidates = state.candidates.filter((item) => item.id !== selectedId);
  state.placements = state.placements.filter((item) => String(item.candidateId) !== selectedId);
  state.interviews = state.interviews.filter((item) => String(item.candidateId) !== selectedId);
  state.activities = state.activities.filter((item) => String(item.candidateId) !== selectedId);
  invalidateCandidateDecisionTimeline(selectedId);
  ui.candidates.selectedId = "";
  ui.candidates.editDraft = null;
  ui.candidates.view = "deleted";
  ui.candidates.inFlightQueryKey = "";
  ui.candidates.lastQueryKey = "";
  void ensureCandidatesPageLoaded({ force: true });
  saveAndRender();
}

async function restoreCandidateRecord(candidateId) {
  if (!canCurrentUserWriteRecords()) {
    alert("Your role can view candidates but cannot restore records.");
    return;
  }

  const selectedId = String(candidateId || "").trim();
  if (!selectedId) return;

  const candidate = findCandidateByIdAnywhere(selectedId);
  if (!candidate) return;
  if (!isCandidateDeleted(candidate)) {
    alert("Candidate is already active.");
    return;
  }

  const shouldRestore = confirm(`Restore ${candidate.name} to Active Candidates?`);
  if (!shouldRestore) return;

  if (!ui.api.connected) {
    alert("Restoring candidates requires the backend database. No local-only restore was saved.");
    return;
  }

  let updated = candidate;
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.restoreCandidate(selectedId)), {
      method: "POST",
      headers: getAuthHeaders({ Accept: "application/json" })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload?.candidate) {
      alert(payload?.error?.message || "Candidate could not be restored.");
      return;
    }
    updated = mapApiCandidateToLocal(payload.candidate);
  } catch (_error) {
    ui.api.connected = false;
    ui.api.message = "Backend disconnected";
    renderApiStatus();
    alert("Candidate could not be restored because the backend is unavailable. No local-only restore was saved.");
    return;
  }

  upsertCandidateInState(updated);
  if (ui.api.connected) {
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    void ensureCandidatesPageLoaded({ force: true });
  }
  ui.candidates.selectedId = "";
  ui.candidates.editDraft = null;
  recordActivity("candidate", `Candidate restored from Deleted: ${candidate.name}`);
  saveAndRender();
}

function metricCard(label, value) {
  return `<article class="metric-card"><p class="metric-label">${escapeHtml(String(label))}</p><p class="metric-value">${escapeHtml(String(value))}</p></article>`;
}

function statusBadge(value) {
  const lower = String(value).toLowerCase();

  if (["open", "completed", "onboarded", "joined", "active", "screened", "submitted", "fte"].includes(lower)) {
    return `<span class="badge green">${escapeHtml(value)}</span>`;
  }

  if (["paused", "scheduled", "pending", "offer", "interview", "contractual", "c2c", "c2h", "inactive"].includes(lower)) {
    return `<span class="badge yellow">${escapeHtml(value)}</span>`;
  }

  if (["closed", "cancelled", "dropped", "rejected", "archived", "blocked"].includes(lower)) {
    return `<span class="badge red">${escapeHtml(value)}</span>`;
  }

  return `<span class="badge blue">${escapeHtml(value)}</span>`;
}

function filterCandidatePoolCandidates(candidates) {
  const pool = ui.candidatePool || {};
  const skillFilter = String(pool.skill || "all").trim().toLowerCase();
  const roleFilter = String(pool.role || "all").trim().toLowerCase();
  const sourceFilter = String(pool.source || "all").trim().toLowerCase();
  const locationFilter = String(pool.location || "all").trim().toLowerCase();
  const minExp = parseNullableNumber(pool.expMin);
  const maxExp = parseNullableNumber(pool.expMax);

  return (Array.isArray(candidates) ? candidates : []).filter((candidate) => {
    const skills = Array.isArray(candidate.skills) ? candidate.skills.map((item) => String(item).toLowerCase()) : [];
    const keywords = Array.isArray(candidate.keywords) ? candidate.keywords.map((item) => String(item).toLowerCase()) : [];
    const role = String(getCandidateCurrentRole(candidate) || "").toLowerCase();
    const source = String(candidate.source || "").toLowerCase();
    const location = String(candidate.location || "").toLowerCase();
    const summary = String(candidate.profileSummary || "").toLowerCase();

    if (skillFilter !== "all") {
      const skillMatch =
        skills.some((skill) => skill.includes(skillFilter) || skillFilter.includes(skill)) ||
        keywords.some((keyword) => keyword.includes(skillFilter) || skillFilter.includes(keyword)) ||
        summary.includes(skillFilter);
      if (!skillMatch) return false;
    }

    if (roleFilter !== "all" && !role.includes(roleFilter)) return false;
    if (sourceFilter !== "all" && source !== sourceFilter) return false;
    if (locationFilter !== "all" && location !== locationFilter) return false;

    const exp = candidate.experienceYears == null ? null : Number(candidate.experienceYears);
    if (minExp != null && (exp == null || exp < minExp)) return false;
    if (maxExp != null && (exp == null || exp > maxExp)) return false;

    return true;
  });
}

function aggregateBySource(candidates, options = {}) {
  const ignoreGlobalSearch = Boolean(options.ignoreGlobalSearch);
  const map = new Map();

  candidates.forEach((candidate) => {
    if (!ignoreGlobalSearch && !matchesSearch(candidate.source || "")) return;

    const current = map.get(candidate.source) || { source: candidate.source, count: 0, onboarded: 0 };
    current.count += 1;
    if (candidate.stage === "Onboarded") current.onboarded += 1;
    map.set(candidate.source, current);
  });

  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

function aggregateSkills(candidates) {
  const map = new Map();

  candidates.forEach((candidate) => {
    candidate.skills.forEach((skill) => {
      const normalized = skill.trim();
      if (!normalized) return;
      map.set(normalized, (map.get(normalized) || 0) + 1);
    });
  });

  return Array.from(map.entries())
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));
}

function analyzeJdInput(jdText, keywordText) {
  const keywordsFromInput = splitMultiDelimiter(keywordText);
  const termsFromJd = tokenizeToTerms(jdText);
  const skillHits = extractCatalogSkills(`${jdText} ${keywordText}`);
  const minExperienceYears = extractExperienceFromText(`${jdText} ${keywordText}`);

  const requiredTerms = uniqueStringsLocal([
    ...skillHits,
    ...keywordsFromInput,
    ...termsFromJd.filter((term) => term.length > 2)
  ]).slice(0, 60);

  return {
    requiredTerms,
    coreSkills: uniqueStringsLocal(skillHits),
    minExperienceYears
  };
}

function buildAiMatches(jdAnalysis) {
  const candidates = filteredCandidates();
  const jobs = filteredJobs();

  const fallbackTerms = uniqueStringsLocal(jobs.flatMap((job) => job.requiredSkills || []));
  const requiredTerms = jdAnalysis.requiredTerms.length ? jdAnalysis.requiredTerms : fallbackTerms;
  const jdSkills = jdAnalysis.coreSkills.length ? jdAnalysis.coreSkills : fallbackTerms;
  const mustHaveTerms = jdAnalysis.coreSkills.length ? jdAnalysis.coreSkills : requiredTerms.slice(0, Math.min(8, requiredTerms.length));
  const weights = {
    terms: 0.65,
    skills: 0.25,
    experience: 0.1
  };
  const minExp = jdAnalysis.minExperienceYears;
  const hasTargetSignals = requiredTerms.length > 0 || jdSkills.length > 0 || minExp != null;
  if (!hasTargetSignals) return [];

  return candidates
    .map((candidate) => {
      const candidateTerms = new Set([
        ...candidate.skills.map((item) => String(item).toLowerCase()),
        ...tokenizeToTerms(candidate.currentRole || ""),
        ...tokenizeToTerms(candidate.currentCompany || ""),
        ...splitMultiDelimiter(candidate.profileSummary || "").map((item) => item.toLowerCase()),
        ...(Array.isArray(candidate.keywords) ? candidate.keywords.map((item) => String(item).toLowerCase()) : [])
      ]);

      const matchedTerms = requiredTerms.filter((term) => candidateTerms.has(String(term).toLowerCase()));
      const matchedSkills = jdSkills.filter((skill) => candidateTerms.has(String(skill).toLowerCase()));
      const matchedMustHaves = mustHaveTerms.filter((term) => candidateTerms.has(String(term).toLowerCase()));
      const missingMustHaves = mustHaveTerms.filter((term) => !candidateTerms.has(String(term).toLowerCase()));

      const termScore = requiredTerms.length ? matchedTerms.length / requiredTerms.length : 0;
      const skillScore = jdSkills.length ? matchedSkills.length / jdSkills.length : termScore;

      let expScore = requiredTerms.length || jdSkills.length ? 1 : 0;
      if (minExp != null) {
        const exp = candidate.experienceYears == null ? 0 : candidate.experienceYears;
        expScore = exp >= minExp ? 1 : exp / Math.max(minExp, 1);
      }

      const weightedPoints = {
        terms: roundTo(termScore * weights.terms * 100, 1),
        skills: roundTo(skillScore * weights.skills * 100, 1),
        experience: roundTo(expScore * weights.experience * 100, 1)
      };
      const score = Math.round(weightedPoints.terms + weightedPoints.skills + weightedPoints.experience);
      const candidateExp = candidate.experienceYears == null ? 0 : candidate.experienceYears;
      const experienceGapYears = minExp == null ? 0 : Math.max(0, Math.ceil(minExp - candidateExp));
      const confidenceLabel = getConfidenceLabel(score, matchedMustHaves.length, mustHaveTerms.length, experienceGapYears);
      const explanation = buildConfidenceExplanation({
        score,
        matchedTermsCount: matchedTerms.length,
        requiredTermCount: requiredTerms.length,
        matchedMustHaveCount: matchedMustHaves.length,
        mustHaveCount: mustHaveTerms.length,
        experienceGapYears
      });

      const bestJob = jobs
        .map((job) => {
          const required = (job.requiredSkills || []).map((item) => String(item).toLowerCase());
          const overlap = required.filter((term) => candidateTerms.has(term)).length;
          const ratio = required.length ? overlap / required.length : 0;
          return { job, ratio };
        })
        .sort((a, b) => b.ratio - a.ratio)[0];

      return {
        candidate,
        score: Math.max(0, Math.min(100, score)),
        matchedSkills,
        matchedTerms,
        matchedMustHaves,
        missingMustHaves,
        requiredTermCount: requiredTerms.length,
        mustHaveCount: mustHaveTerms.length,
        experienceGapYears,
        confidenceLabel,
        explanation,
        scoreBreakdown: {
          weights,
          normalized: {
            terms: roundTo(termScore * 100, 1),
            skills: roundTo(skillScore * 100, 1),
            experience: roundTo(expScore * 100, 1)
          },
          weightedPoints
        },
        bestJobTitle: bestJob?.job?.title || ""
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.candidate.name.localeCompare(b.candidate.name));
}

function calculateAvgDaysToHire() {
  const placements = state.placements.filter(isPlacementLinkedToActiveCandidate);
  if (!placements.length) return 0;

  const diffs = placements
    .map((placement) => {
      const candidate = findById(state.candidates, placement.candidateId);
      if (!candidate) return null;
      return daysBetween(candidate.createdAt, placement.date);
    })
    .filter((value) => typeof value === "number");

  if (!diffs.length) return 0;
  return Math.round(diffs.reduce((acc, item) => acc + item, 0) / diffs.length);
}

function filteredCandidates(options = {}) {
  const mode = options.mode === "deleted" ? "deleted" : "active";
  const ignoreSearch = Boolean(options.ignoreSearch);
  const ignoreRoleScope = Boolean(options.ignoreRoleScope);
  return state.candidates.filter(
    (item) => {
      const tracking = normalizeCandidateTracking(item);
      const resumeMeta = getCandidateResumeMeta(item);
      return (
        (mode === "deleted" ? isCandidateDeleted(item) : !isCandidateDeleted(item)) &&
        (ignoreRoleScope || canCurrentUserAccessCandidate(item)) &&
        inSelectedPeriod(item.createdAt) &&
        (ignoreSearch ||
          matchesSearch(
            `${item.name} ${item.email} ${item.phone} ${item.currentRole || ""} ${item.currentCompany || ""} ${item.location || ""} ${
              item.education || ""
            } ${item.linkedin || ""} ${resumeMeta.fileName} ${resumeMeta.fileType} ${item.source} ${item.recruiter} ${item.skills.join(" ")} ${item.profileSummary || ""} ${buildCandidateTrackingSearchText(tracking)}`
          ))
      );
    }
  );
}

function getVisibleCandidateCount() {
  return filteredCandidates({ mode: "active", ignoreSearch: true }).length;
}

function buildCandidateTrackingSearchText(tracking) {
  return [
    tracking.closureType,
    tracking.trackingStatus,
    tracking.screenedAt,
    tracking.submittedAt,
    tracking.rejectedAt,
    tracking.rejectionReason,
    tracking.nextStep,
    tracking.nextStepDate,
    tracking.technicalRating == null ? "" : `technical ${tracking.technicalRating}`,
    tracking.communicationRating == null ? "" : `communication ${tracking.communicationRating}`,
    tracking.overallRating == null ? "" : `overall ${tracking.overallRating}`,
    tracking.ratingNotes
  ].join(" ");
}

function canCurrentUserAccessCandidate(candidate) {
  const user = getCurrentUser();
  if (!user) return true;
  if (canUserAccessFounderWorkspace(user)) return true;

  const role = normalizeUserRole(user.role);
  const recruiterKey = normalizePersonKey(candidate?.recruiter);
  const userNameKey = normalizePersonKey(user.name);
  const userEmailKey = normalizePersonKey(user.email);
  if (role === "TA Manager") {
    const teamMemberKeys = new Set(
      state.users
        .filter((item) => normalizePersonKey(item.manager) === userNameKey || normalizePersonKey(item.manager) === userEmailKey)
        .flatMap((item) => [normalizePersonKey(item.name), normalizePersonKey(item.email)])
        .filter(Boolean)
    );
    return Boolean(recruiterKey && (recruiterKey === userNameKey || recruiterKey === userEmailKey || teamMemberKeys.has(recruiterKey)));
  }

  return Boolean(recruiterKey && (recruiterKey === userNameKey || recruiterKey === userEmailKey));
}

function normalizeCandidateStatus(value) {
  const text = String(value || "").trim().toUpperCase();
  if (text === "DELETED") return "DELETED";
  return "ACTIVE";
}

function isCandidateDeleted(candidate) {
  return normalizeCandidateStatus(candidate?.status) === "DELETED";
}

function filteredUsers() {
  return state.users.filter((item) => inSelectedPeriod(item.createdAt) && matchesSearch(`${item.name} ${item.email} ${item.phone} ${item.role} ${item.status}`));
}

function filteredJobs(options = {}) {
  const includeJobsFilters = Boolean(options.includeJobsFilters);
  const localSearch = String(ui.jobs.search || "").trim().toLowerCase();
  const statusFilter = String(ui.jobs.statusFilter || DEFAULT_JOB_FILTERS.statusFilter).toLowerCase();
  const clientFilter = String(ui.jobs.clientFilter || DEFAULT_JOB_FILTERS.clientFilter);

  return state.jobs.filter((item) => {
    if (!inSelectedPeriod(item.createdAt)) return false;
    if (!matchesSearch(`${item.title} ${item.location} ${item.status} ${item.jobType || ""} ${formatJobCommercials(item)} ${(item.requiredSkills || []).join(" ")}`)) return false;
    if (!includeJobsFilters) return true;

    const haystack = `${item.title} ${item.location} ${item.status} ${item.jobType || ""} ${formatJobCommercials(item)} ${(item.requiredSkills || []).join(" ")} ${(item.preferredSkills || []).join(" ")}`
      .toLowerCase()
      .trim();
    if (localSearch && !haystack.includes(localSearch)) return false;

    if (statusFilter !== "all" && !matchesJobStatusFilter(item.status, statusFilter)) return false;
    if (clientFilter !== "all" && String(item.clientId) !== clientFilter) return false;
    return true;
  });
}

function filteredClients() {
  return state.clients.filter((item) => inSelectedPeriod(item.createdAt) && matchesSearch(`${item.name} ${item.industry} ${item.owner}`));
}

function filteredInterviews() {
  return state.interviews.filter((item) => inSelectedPeriod(item.scheduledAt) && matchesSearch(`${item.round} ${item.status} ${item.candidateId} ${item.jobId}`));
}

function filteredPlacements() {
  return state.placements.filter(
    (item) => isPlacementLinkedToActiveCandidate(item) && canCurrentUserAccessPlacement(item) && inSelectedPeriod(getPlacementRecognitionDate(item)) && matchesSearch(`${item.recruiter} ${item.candidateId} ${item.jobId}`)
  );
}

function isPlacementLinkedToActiveCandidate(placement) {
  const candidate = findById(state.candidates, placement?.candidateId);
  return Boolean(candidate && !isCandidateDeleted(candidate));
}

function canCurrentUserAccessPlacement(placement) {
  const user = getCurrentUser();
  if (!user) return true;
  if (canUserAccessFounderWorkspace(user)) return true;
  const recruiterKey = normalizePersonKey(placement?.recruiter);
  return Boolean(recruiterKey && (recruiterKey === normalizePersonKey(user.name) || recruiterKey === normalizePersonKey(user.email)));
}

function inSelectedPeriod(dateText) {
  if (ui.period !== "current-month") return true;
  return isCurrentMonth(dateText);
}

function matchesSearch(text) {
  if (!ui.search) return true;
  return String(text).toLowerCase().includes(ui.search);
}

function stageRank(stage) {
  if (PIPELINE_DISPOSITION_STAGES.has(stage)) return -1;
  return PIPELINE_PROGRESS_RANK.get(stage) ?? 0;
}

function candidateHasReachedStage(candidate, targetStage) {
  const targetRank = stageRank(targetStage);
  if (targetRank < 0) return candidate?.stage === targetStage;
  if (!PIPELINE_DISPOSITION_STAGES.has(candidate?.stage)) {
    return stageRank(candidate?.stage) >= targetRank;
  }

  return getCandidateStageHistory(candidate).some(
    (movement) => stageRank(movement.oldStage) >= targetRank || stageRank(movement.newStage) >= targetRank
  );
}

function normalizeJobStatus(value) {
  const lower = String(value || "DRAFT").trim().toLowerCase().replace(/-/g, "_");
  if (["active", "open", "published"].includes(lower)) return "ACTIVE";
  if (lower === "paused") return "PAUSED";
  if (["hold", "on hold", "on_hold"].includes(lower)) return "ON_HOLD";
  if (lower === "filled") return "FILLED";
  if (["closed", "inactive"].includes(lower)) return "CLOSED";
  if (["cancelled", "canceled"].includes(lower)) return "CANCELLED";
  if (lower === "archived") return "ARCHIVED";
  return "DRAFT";
}

function normalizeJobVisibilityScope(value) {
  return String(value || "DIRECT_TEAM").trim().toUpperCase() === "ORGANIZATION" ? "ORGANIZATION" : "DIRECT_TEAM";
}

function displayJobStatus(value) {
  return normalizeJobStatus(value)
    .toLowerCase()
    .split("_")
    .map((part) => part ? part[0].toUpperCase() + part.slice(1) : "")
    .join(" ");
}

function isJobStatusActive(value) {
  return normalizeJobStatus(value) === "ACTIVE";
}

function matchesJobStatusFilter(statusValue, filterValue) {
  if (filterValue === "all") return true;
  const normalized = normalizeJobStatus(statusValue).toLowerCase();
  return normalized === filterValue;
}

function createJobDraft(initial = {}) {
  const source = initial && typeof initial === "object" ? initial : {};
  const locations = Array.isArray(source.locations) ? source.locations.map(String) : splitMultiDelimiter(source.location || "");
  const jobType = normalizeJobType(source.jobType);
  return {
    id: source.id ? String(source.id) : "",
    updatedAt: String(source.updatedAt || ""),
    original: source.original,
    jdText: String(source.jdText || ""),
    title: String(source.title || ""),
    clientId: String(source.clientId || ""),
    locations: uniqueStringsLocal(locations),
    workMode: normalizeWorkModeLabel(source.workMode),
    remoteScope: String(source.remoteScope || "India"),
    country: String(source.country || "India"),
    state: String(source.state || ""),
    city: String(source.city || ""),
    locationEntry: "",
    primaryTimeZone: String(source.primaryTimeZone || "Asia/Kolkata"),
    supportedTimeZones: uniqueStringsLocal(Array.isArray(source.supportedTimeZones) ? source.supportedTimeZones.map(String) : splitMultiDelimiter(source.supportedTimeZones || "")),
    timeZoneEntry: "Asia/Kolkata",
    workingHours: String(source.workingHours || ""),
    minTimeZoneOverlap: source.minTimeZoneOverlap == null ? "" : String(source.minTimeZoneOverlap),
    priority: String(source.priority || "NORMAL").toUpperCase(),
    visibilityScope: source.id ? String(source.visibilityScope || "DIRECT_TEAM") : "RECRUITMENT_TEAM",
    assignedRecruiterId: String(source.assignedRecruiterId || ""),
    jobType,
    openings: source.openings == null || source.openings === "" ? "1" : String(source.openings),
    expMin: source.expMin == null ? "" : String(source.expMin),
    expMax: source.expMax == null ? "" : String(source.expMax),
    currency: String(source.currency || "INR"),
    ctcMin: source.ctcMin == null ? "" : String(source.ctcMin),
    ctcMax: source.ctcMax == null ? "" : String(source.ctcMax),
    rateMin: source.rateMin == null ? "" : String(source.rateMin),
    rateMax: source.rateMax == null ? "" : String(source.rateMax),
    billingRateType: normalizeBillingRateType(source.billingRateType || "Monthly"),
    ctcNotDisclosed: Boolean(source.ctcNotDisclosed),
    requiredSkills: uniqueStringsLocal(Array.isArray(source.requiredSkills) ? source.requiredSkills.map(String) : splitComma(source.requiredSkills)),
    preferredSkills: uniqueStringsLocal(Array.isArray(source.preferredSkills) ? source.preferredSkills.map(String) : splitComma(source.preferredSkills))
  };
}

function normalizeWorkModeLabel(value) {
  const normalized = String(value || "Hybrid").trim().toLowerCase();
  if (normalized === "remote") return "Remote";
  if (normalized === "onsite" || normalized === "on-site") return "Onsite";
  return "Hybrid";
}

function addJobLocationFromInput() {
  const input = document.getElementById("jobLocationEntry");
  const location = String(input?.value || ui.jobs.draft.locationEntry || "").trim();
  if (!location) return;
  ui.jobs.draft.locations = uniqueStringsLocal([...(ui.jobs.draft.locations || []), location]);
  ui.jobs.draft.locationEntry = "";
  renderSection();
}

function addJobTimeZoneFromInput() {
  const input = document.getElementById("jobSupportedTimeZoneEntry");
  const timeZone = String(input?.value || ui.jobs.draft.timeZoneEntry || "").trim();
  if (!timeZone) return;
  ui.jobs.draft.supportedTimeZones = uniqueStringsLocal([...(ui.jobs.draft.supportedTimeZones || []), timeZone]);
  renderSection();
}

function renderJobCommercialFields(draft) {
  const jobType = normalizeJobType(draft.jobType);
  const currency = String(draft.currency || "INR");

  if (jobType === "FTE") {
    return `
      <div class="dialog-field">
        <span>Annual Package (LPA)</span>
        <div class="jobs-range">
          <input
            data-action="job-ctc-min"
            type="number"
            min="0"
            step="0.1"
            placeholder="Min LPA"
            value="${escapeHtml(String(draft.ctcMin || ""))}"
            ${draft.ctcNotDisclosed ? "disabled" : ""}
          />
          <span>to</span>
          <input
            data-action="job-ctc-max"
            type="number"
            min="0"
            step="0.1"
            placeholder="Max LPA"
            value="${escapeHtml(String(draft.ctcMax || ""))}"
            ${draft.ctcNotDisclosed ? "disabled" : ""}
          />
        </div>
        <label class="jobs-checkbox">
          <input data-action="job-ctc-not-disclosed" type="checkbox" ${draft.ctcNotDisclosed ? "checked" : ""} />
          <span>Not Disclosed</span>
        </label>
      </div>
    `;
  }

  return `
    <div class="dialog-field">
      <span>${jobType} Billing Rate</span>
      <select data-action="job-billing-rate-type">
        ${BILLING_RATE_TYPE_OPTIONS.map(
          (type) => `<option value="${type}" ${normalizeBillingRateType(draft.billingRateType) === type ? "selected" : ""}>${type} Rate</option>`
        ).join("")}
      </select>
    </div>

    <div class="dialog-field">
      <span>${normalizeBillingRateType(draft.billingRateType)} Rate (${currency})</span>
      <div class="jobs-range">
        <input
          data-action="job-rate-min"
          type="number"
          min="0"
          step="1"
          placeholder="Min"
          value="${escapeHtml(String(draft.rateMin || ""))}"
          ${draft.ctcNotDisclosed ? "disabled" : ""}
        />
        <span>to</span>
        <input
          data-action="job-rate-max"
          type="number"
          min="0"
          step="1"
          placeholder="Max"
          value="${escapeHtml(String(draft.rateMax || ""))}"
          ${draft.ctcNotDisclosed ? "disabled" : ""}
        />
      </div>
      <label class="jobs-checkbox">
        <input data-action="job-ctc-not-disclosed" type="checkbox" ${draft.ctcNotDisclosed ? "checked" : ""} />
        <span>Rate Not Disclosed</span>
      </label>
    </div>
  `;
}

function renderJobSkillChips(skills, skillType) {
  const list = Array.isArray(skills) ? skills : [];
  if (!list.length) {
    return `<span class="panel-subtitle">No skills added yet.</span>`;
  }

  return list
    .map(
      (skill) => `
        <span class="skill-pill">
          ${escapeHtml(skill)}
          <button
            class="jobs-chip-remove"
            type="button"
            data-action="remove-job-skill"
            data-skill-type="${escapeHtml(skillType)}"
            data-skill="${escapeHtml(skill)}"
            aria-label="Remove ${escapeHtml(skill)}"
          >
            ×
          </button>
        </span>
      `
    )
    .join("");
}

function addJobSkillFromInput(skillType) {
  const key = skillType === "preferredSkills" ? "preferredSkills" : "requiredSkills";
  const inputId = key === "preferredSkills" ? "jobPreferredSkillInput" : "jobRequiredSkillInput";
  const input = document.getElementById(inputId);
  if (!input) return;
  const value = String(input.value || "").trim();
  if (!value) return;
  ui.jobs.draft[key] = uniqueStringsLocal([...(ui.jobs.draft[key] || []), value]);
  input.value = "";
  renderSection();
}

function removeJobSkill(skillType, skill) {
  const key = skillType === "preferredSkills" ? "preferredSkills" : "requiredSkills";
  ui.jobs.draft[key] = (ui.jobs.draft[key] || []).filter((item) => String(item).toLowerCase() !== String(skill).toLowerCase());
}

function autofillJobFromJd(draftInput) {
  const draft = createJobDraft(draftInput);
  const jdText = String(draft.jdText || "").trim();
  if (!jdText) return draft;

  const extracted = analyzeJdInput(jdText, "");
  const title = inferJobTitleFromJd(jdText);
  const exp = extractExperienceRangeFromText(jdText);
  const required = extracted.coreSkills.length ? extracted.coreSkills : extracted.requiredTerms.slice(0, 12);
  const preferred = extractPreferredSkillsFromJd(jdText, required);
  const locations = INDIA_CITY_OPTIONS.filter((city) => jdText.toLowerCase().includes(city.toLowerCase()));

  draft.title = draft.title || title;
  draft.expMin = draft.expMin || (exp.min == null ? "" : String(exp.min));
  draft.expMax = draft.expMax || (exp.max == null ? "" : String(exp.max));
  draft.requiredSkills = uniqueStringsLocal([...(draft.requiredSkills || []), ...required]);
  draft.preferredSkills = uniqueStringsLocal([...(draft.preferredSkills || []), ...preferred]);
  if (!draft.locations.length && locations.length) {
    draft.locations = locations;
  }

  const lower = jdText.toLowerCase();
  if (lower.includes("remote")) draft.workMode = "Remote";
  if (lower.includes("hybrid")) draft.workMode = "Hybrid";
  if (lower.includes("onsite") || lower.includes("on-site")) draft.workMode = "Onsite";

  if (/\bc2h\b|contract\s*to\s*hire|contract-to-hire/.test(lower)) draft.jobType = "C2H";
  else if (/\bc2c\b|contract|corp\s*to\s*corp|corp-to-corp/.test(lower)) draft.jobType = "C2C";
  else if (lower.includes("full time") || lower.includes("full-time") || lower.includes("permanent")) draft.jobType = "FTE";
  if (lower.includes("hourly") || lower.includes("per hour")) draft.billingRateType = "Hourly";
  if (lower.includes("monthly") || lower.includes("per month")) draft.billingRateType = "Monthly";

  return draft;
}

function inferJobTitleFromJd(jdText) {
  const lines = String(jdText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return "";

  const directLine = lines.find((line) => /(engineer|developer|manager|analyst|designer|recruiter|specialist|architect)/i.test(line));
  if (directLine) {
    return directLine.replace(/^job title\s*[:\-]?\s*/i, "").slice(0, 80);
  }

  const sentenceMatch = String(jdText).match(/(?:looking for|hiring|position for)\s+(?:an?\s+)?([a-z0-9\s/+.-]{4,70})/i);
  if (sentenceMatch) return toTitleCase(sentenceMatch[1]).slice(0, 80);
  return "";
}

function extractExperienceRangeFromText(text) {
  const source = String(text || "");
  const rangeMatch = source.match(/(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years|year|yrs|yr)/i);
  if (rangeMatch) {
    return {
      min: Number(rangeMatch[1]),
      max: Number(rangeMatch[2])
    };
  }
  const min = extractExperienceFromText(source);
  return { min, max: null };
}

function extractPreferredSkillsFromJd(jdText, requiredSkills) {
  const lower = String(jdText || "").toLowerCase();
  const preferredSectionMatch = lower.match(/(?:nice to have|preferred skills|good to have)([\s\S]{0,400})/i);
  if (!preferredSectionMatch) return [];
  const preferredTerms = uniqueStringsLocal(extractCatalogSkills(preferredSectionMatch[1]));
  const requiredSet = new Set((requiredSkills || []).map((item) => String(item).toLowerCase()));
  return preferredTerms.filter((item) => !requiredSet.has(String(item).toLowerCase()));
}

function jobEditorFields(draft) {
  const title = String(draft.title || "").trim();
  const openings = Number(draft.openings || 1);
  const clientId = String(draft.clientId || "");
  const jobType = normalizeJobType(draft.jobType);
  const isFte = jobType === "FTE";
  return {
    title,
    jdText: String(draft.jdText || "").trim(),
    clientId,
    locations: uniqueStringsLocal(draft.locations || []),
    location: uniqueStringsLocal(draft.locations || []).join(", "),
    workMode: String(draft.workMode || "Hybrid"),
    jobType,
    openings: Number.isFinite(openings) && openings > 0 ? openings : 1,
    expMin: draft.expMin === "" ? "" : Number(draft.expMin),
    expMax: draft.expMax === "" ? "" : Number(draft.expMax),
    currency: String(draft.currency || "INR"),
    ctcMin: !isFte || draft.ctcNotDisclosed || draft.ctcMin === "" ? "" : Number(draft.ctcMin),
    ctcMax: !isFte || draft.ctcNotDisclosed || draft.ctcMax === "" ? "" : Number(draft.ctcMax),
    rateMin: isFte || draft.ctcNotDisclosed || draft.rateMin === "" ? "" : Number(draft.rateMin),
    rateMax: isFte || draft.ctcNotDisclosed || draft.rateMax === "" ? "" : Number(draft.rateMax),
    billingRateType: normalizeBillingRateType(draft.billingRateType),
    ctcNotDisclosed: Boolean(draft.ctcNotDisclosed),
    requiredSkills: uniqueStringsLocal(draft.requiredSkills || []),
    preferredSkills: uniqueStringsLocal(draft.preferredSkills || []),
    remoteScope: String(draft.remoteScope || ""),
    country: String(draft.country || ""),
    state: String(draft.state || ""),
    city: String(draft.city || ""),
    primaryTimeZone: String(draft.primaryTimeZone || ""),
    supportedTimeZones: uniqueStringsLocal(draft.supportedTimeZones || []),
    workingHours: String(draft.workingHours || ""),
    minTimeZoneOverlap: draft.minTimeZoneOverlap === "" ? null : Number(draft.minTimeZoneOverlap),
    priority: String(draft.priority || "NORMAL")
  };
}

// Only submit fields the manager changed. Defaults displayed by an input must
// never silently replace the source data or another manager's edits.
function changedJobFields(before, after) {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) =>
    JSON.stringify(before[key]) !== JSON.stringify(value)));
}

function adoptUpdatedDraft(latest, edits) {
  const next = createJobDraft({ ...latest, ...edits });
  next.original = latest;
  next.saveError = "The saved draft changed. Your edits are here. Check the updated details before continuing.";
  ui.jobs.draft = next;
}

function renderDraftConflict(draft) {
  const { latest, overlapping } = draft.conflict;
  const stored = jobEditorFields(createJobDraft(latest));
  const local = jobEditorFields(draft);
  const describe = (key, value) => {
    if (key === "clientId") return findById(state.clients, value)?.name || "Unassigned";
    return Array.isArray(value) ? value.join(", ") : String(value ?? "");
  };
  return `<div class="draft-conflict" role="alert"><strong>Another edit affects the same fields. Which values should we use?</strong>
    ${overlapping.filter(key => key !== "location").map(key => `
      <div class="sheet-values">${[["Your edit", local], ["Saved version", stored]].map(([label, data]) =>
        `<div><b>${label} · ${escapeHtml(key === "jdText" ? "JD" : toTitleCase(key.replace(/([A-Z])/g," $1")))}</b>
        <p data-scroll-preserve>${escapeHtml(describe(key, data[key]) || "Blank")}</p></div>`).join("")}</div>`).join("")}
    <div class="table-actions">
      <button class="tool-btn" type="button" data-action="resolve-draft-conflict" data-choice="mine">Keep my edits</button>
      <button class="tool-btn" type="button" data-action="resolve-draft-conflict" data-choice="latest">Use saved values</button>
    </div></div>`;
}

async function saveSharedJob(original, approve, decision, draft = null) {
  if (ui.jobs.pendingJob || !canApproveDraft(original)) return;
  const token = auth.token;
  const current = () => token === auth.token && (!draft || ui.jobs.draft === draft);
  const id = original.id;
  const before = jobEditorFields(createJobDraft(original));
  const edits = draft ? changedJobFields(before, jobEditorFields(draft)) : {};
  ui.jobs.pendingJob = id;
  ui.jobs.approvalNotice = null;
  if (draft) draft.saveError = "";
  renderSection();
  try {
    const write = reviewedRevision => approve
      ? jobsApiRequest(API_ROUTES.jobStatus(id), { method: "POST", body: {
          status: "ACTIVE", reviewedRevision, sheetDecision: decision,
          draftEdits: Object.keys(edits).length ? edits : undefined
        } })
      : jobsApiRequest(API_ROUTES.job(id), { method: "PATCH", body: { ...edits, reviewedRevision } });
    let result;
    try {
      result = await write(original.updatedAt);
    } catch (error) {
      if (!current() || error.status !== 409) throw error;
      const latest = (await jobsApiRequest(API_ROUTES.job(id))).data.job;
      if (!current()) return;
      replaceJobInState(latest);
      if (ui.jobs.sheetReview) await refreshRequirementSheet();
      if (!current()) return;
      if (!canApproveDraft(latest)) {
        if (!draft && isSharedRequirementOpen(latest)) {
          ui.jobs.approvalNotice = { text: latest.title + " is already active." };
          return;
        }
        throw new Error("This requirement is no longer a pending draft. Your changes have not been applied.");
      }
      const refreshed = jobEditorFields(createJobDraft(latest));
      const changed = changedJobFields(before, refreshed);
      const overlapping = Object.keys(changed).filter(key => Object.hasOwn(edits, key) &&
        JSON.stringify(refreshed[key]) !== JSON.stringify(edits[key]));
      const source = ui.jobs.sheetReview?.data?.items.find(item => item.jobId === id);
      const sourceChanged = decision ? !source?.canApplyJd || source.revision !== decision.revision : !!sheetApprovalBlock(source, ui.jobs.sheetReview);
      if (draft && overlapping.length) {
        draft.conflict = { latest, edits, overlapping };
        return;
      }
      if (approve && (Object.keys(changed).length || original.targetClosureAt !== latest.targetClosureAt || sourceChanged)) {
        if (draft) adoptUpdatedDraft(latest, edits);
        else ui.jobs.approvalNotice = { text: latest.title + " changed. Check the updated details below." };
        return;
      }
      // Retry once when only the version changed or when saving disjoint
      // draft fields. Never publish unseen content or switch a JD decision.
      if (original.updatedAt === latest.updatedAt) throw error;
      result = await write(latest.updatedAt);
    }
    if (!current()) return;
    const job = result?.data?.job;
    if (!job || (approve && !isSharedRequirementOpen(job))) throw new Error("Could not verify the saved requirement. Check its status.");
    replaceJobInState(job);
    requirementSnapshotVersion++;
    if (ui.jobs.sheetReview) {
      ui.jobs.sheetReview.checked = 0;
      ui.jobs.sheetReview.notice = null;
      ui.jobs.sheetReview.selected = "";
    }
    if (draft) {
      ui.jobs.mode = "list";
      ui.jobs.draft = createJobDraft();
    }
    ui.jobs.approvalNotice = { text: job.title + (approve ? " is active for all recruiters." : " saved as a draft.") };
    invalidateJobInsights();
    saveState(state);
  } catch (error) {
    if (!current()) return;
    const text = error instanceof Error ? error.message : "Unable to save this requirement. Try again.";
    if (draft) draft.saveError = text;
    else ui.jobs.approvalNotice = { text, error: true };
  } finally {
    if (token === auth.token) {
      ui.jobs.pendingJob = "";
      renderSection();
      if (draft && ui.jobs.mode === "list" && ui.activeSection === "jobs") {
        document.querySelector(".shared-requirements")?.scrollIntoView({ block: "start" });
      }
    }
  }
}

async function submitJobDraft(targetStatus, decision) {
  if (ui.jobs.isSaving || ui.jobs.pendingJob) return;
  const draft = ui.jobs.draft;
  if (draft.conflict) return;
  const fields = jobEditorFields(draft);
  if (!fields.title) {
    draft.saveError = "Add a job title in Review details.";
    renderSection();
    return;
  }
  if (canApproveDraft(draft.original)) {
    if (targetStatus === "ACTIVE" && !getJobPublishReadiness(draft).ready) return;
    return saveSharedJob(draft.original, targetStatus === "ACTIVE", decision, draft);
  }
  if (targetStatus === "ACTIVE") return;
  const body = {
    ...fields,
    ...(draft.id && isSharedRequirement(draft) ? { reviewedRevision: draft.updatedAt } : {}),
    status: draft.id ? normalizeJobStatus(findById(state.jobs, draft.id)?.status) : "DRAFT",
    visibilityScope: draft.visibilityScope,
    assignedRecruiterId: getDraftAssignedRecruiterId(draft)
  };
  draft.saveError = "";
  ui.jobs.isSaving = true;
  renderSection();
  try {
    const editing = Boolean(draft.id);
    const payload = await jobsApiRequest(editing ? API_ROUTES.job(draft.id) : API_ROUTES.jobs, {
      method: editing ? "PATCH" : "POST",
      body
    });
    if (ui.jobs.draft !== draft) return;
    ui.jobs.approvalNotice = null;
    const job = payload?.data?.job;
    if (!job) throw new Error("The Jobs API did not return the saved job.");
    replaceJobInState(job);
    if (ui.jobs.sheetReview) ui.jobs.sheetReview.checked = 0;
    recordActivity("job", `Job ${editing ? "updated" : "created"}: ${job.title} (${displayJobStatus(job.status)})`);
    ui.jobs.mode = "list";
    ui.jobs.draft = createJobDraft();
    invalidateJobInsights();
    saveState(state);
  } catch (error) {
    draft.saveError = error instanceof Error ? error.message : "Unable to save the job.";
  } finally {
    ui.jobs.isSaving = false;
    renderSection();
  }
}

async function jobsApiRequest(path, options = {}) {
  const response = await fetch(buildApiUrl(path), {
    method: options.method || "GET",
    signal: options.signal,
    cache: "no-store",
    headers: getAuthHeaders({
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {})
    }),
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.success) {
    throw Object.assign(new Error(payload?.error?.message || `Jobs request failed with HTTP ${response.status}`), { status: response.status });
  }
  return payload;
}

function replaceJobInState(job) {
  const index = state.jobs.findIndex((item) => String(item.id) === String(job.id));
  if (index >= 0) state.jobs[index] = job;
  else state.jobs.unshift(job);
}

function invalidateJobInsights() {
  ui.jobs.insights = null;
  ui.jobs.insightsError = "";
}

async function loadJobInsights() {
  if (ui.jobs.insightsLoading || Array.isArray(ui.jobs.insights)) return;
  ui.jobs.insightsLoading = true;
  ui.jobs.insightsError = "";
  renderSection();
  try {
    const payload = await jobsApiRequest(API_ROUTES.jobInsights);
    ui.jobs.insights = Array.isArray(payload?.data?.insights) ? payload.data.insights : [];
  } catch (error) {
    ui.jobs.insightsError = error instanceof Error ? error.message : "Unable to load demand insights.";
  } finally {
    ui.jobs.insightsLoading = false;
    renderSection();
  }
}

async function changeJobStatusViaApi(jobId, status) {
  if (!canManageRequirements()) return;
  const job = findById(state.jobs, jobId);
  if (!job || normalizeJobStatus(job.status) === normalizeJobStatus(status)) return;
  if (isSharedRequirement(job) && normalizeJobStatus(job.status) === "DRAFT" && normalizeJobStatus(status) === "ACTIVE") {
    return saveSharedJob(job, true);
  }
  const needsReason = ["PAUSED", "ON_HOLD", "CLOSED", "CANCELLED", "ARCHIVED"].includes(normalizeJobStatus(status));
  const reason = needsReason ? prompt(`Reason for changing this job to ${displayJobStatus(status)}:`) : "";
  if (needsReason && (!reason || !reason.trim())) {
    renderSection();
    return;
  }
  try {
    const payload = await jobsApiRequest(API_ROUTES.jobStatus(jobId), { method: "POST", body: { status, reason, reviewedRevision: job.updatedAt } });
    replaceJobInState(payload.data.job);
    if (ui.jobs.sheetReview) {
      ui.jobs.sheetReview.checked = 0;
      ui.jobs.sheetReview.notice = null;
    }
    invalidateJobInsights();
    saveState(state);
    renderSection();
  } catch (error) {
    if (error.status === 409 && ui.sheetIntakeEnabled && canManageRequirements() && normalizeJobStatus(status) === "ACTIVE") {
      const view = requirementReviewState();
      await refreshRequirementSheet();
      if (view !== ui.jobs.sheetReview) return;
      const item = view?.data?.items.find(row => row.jobId === jobId);
      if (item && normalizeJobStatus(job.status) === "DRAFT" && sheetApprovalBlock(item, view)) {
        if (item.changes.length && !sheetNeedsSync(view)) {
          view.selected = "";
          showSheetReview(jobId);
        }
        return;
      }
    }
    alert(error instanceof Error ? error.message : "Unable to change job status.");
    renderSection();
  }
}

async function archiveJobViaApi(jobId) {
  if (!canManageRequirements()) return;
  const job = findById(state.jobs, jobId);
  if (!job) return;
  const reason = prompt(`Why are you archiving “${job.title}”?`);
  if (!reason || !reason.trim()) return;
  try {
    const payload = await jobsApiRequest(API_ROUTES.jobArchive(jobId), { method: "POST", body: { reason } });
    replaceJobInState(payload.data.job);
    invalidateJobInsights();
    saveState(state);
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Unable to archive the job.");
  }
}

async function duplicateJobViaApi(jobId) {
  try {
    const payload = await jobsApiRequest(API_ROUTES.jobDuplicate(jobId), { method: "POST", body: {} });
    replaceJobInState(payload.data.job);
    ui.jobs.draft = createJobDraft(payload.data.job);
    ui.jobs.draft.original = payload.data.job;
    ui.jobs.mode = "create";
    ui.jobs.createStep = 2;
    invalidateJobInsights();
    saveState(state);
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Unable to duplicate the job.");
  }
}

async function permanentlyDeleteJobViaApi(jobId) {
  const job = findById(state.jobs, jobId);
  if (!job) return;
  const confirmation = prompt(`Permanent deletion is only allowed when no candidates, submissions, or interviews are linked. Type the exact job title to continue:\n\n${job.title}`);
  if (confirmation === null) return;
  try {
    await jobsApiRequest(API_ROUTES.job(jobId), { method: "DELETE", body: { confirmation } });
    state.jobs = state.jobs.filter((item) => String(item.id) !== String(jobId));
    invalidateJobInsights();
    saveState(state);
    renderSection();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Unable to delete the job.");
  }
}

async function createCandidatePoolFromJob(jobId) {
  try {
    const payload = await jobsApiRequest(API_ROUTES.jobCandidatePool(jobId), { method: "POST", body: {} });
    const pool = payload.data.pool;
    alert(`Candidate pool “${pool.name}” created with ${pool.memberCount} matching candidate(s). Existing candidate records were not moved or changed.`);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Unable to create the candidate pool.");
  }
}

async function createCandidatePoolFromInsight(key) {
  try {
    const payload = await jobsApiRequest(API_ROUTES.insightCandidatePool, { method: "POST", body: { key } });
    const pool = payload.data.pool;
    alert(`Proactive pool “${pool.name}” created with ${pool.memberCount} matching candidate(s).`);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Unable to create the candidate pool.");
  }
}

async function loadJobAudit(jobId) {
  ui.jobs.auditJobId = jobId;
  ui.jobs.auditEntries = [];
  ui.jobs.auditSources = [];
  ui.jobs.auditSourceError = "";
  ui.jobs.auditLoading = true;
  renderSection();
  try {
    const payload = await jobsApiRequest(API_ROUTES.job(jobId));
    if (ui.jobs.auditJobId !== jobId) return;
    ui.jobs.auditEntries = Array.isArray(payload?.data?.audit) ? payload.data.audit : [];
    if (canManageRequirements() && ui.jobs.auditEntries.some(entry => entry.action === "TITAN_EMAIL_DRAFT")) {
      try {
        const intake = await jobsApiRequest(`/api/jobs/${encodeURIComponent(jobId)}/intake-source`);
        if (ui.jobs.auditJobId === jobId) ui.jobs.auditSources = Array.isArray(intake.sources) ? intake.sources : [];
      } catch {
        if (ui.jobs.auditJobId === jobId) ui.jobs.auditSourceError = "Titan source information could not be loaded.";
      }
    }
  } catch (error) {
    if (ui.jobs.auditJobId === jobId) {
      alert(error instanceof Error ? error.message : "Unable to load job history.");
      ui.jobs.auditJobId = "";
    }
  } finally {
    if (!ui.jobs.auditJobId || ui.jobs.auditJobId === jobId) {
      ui.jobs.auditLoading = false;
      renderSection();
    }
  }
}

async function handleBulkUploadFiles(fileList) {
  if (ui.cvFolder?.running) return;
  const files = Array.from(fileList || []);
  if (!files.length || ui.bulkUpload.isProcessing) return;

  const { validFiles, rejectedResults } = validateBulkUploadFiles(files);

  if (!validFiles.length) {
    recordActivity("bulk-upload", "Bulk upload rejected due to invalid file types or size limits");
    appendRejectedBulkResults(rejectedResults, true);
    return;
  }

  ui.bulkUpload.isProcessing = true;
  renderSection();

  try {
    if (!ui.api.connected) {
      appendRejectedBulkResults(
        validFiles.map((file) => ({
          fileName: file.name,
          kind: (getFileExtension(file.name) || "Unknown").toUpperCase(),
          status: "Failed",
          added: 0,
          message: "Backend database unavailable; upload was not saved"
        })),
        true
      );
      alert("Bulk upload requires the backend database. No local-only candidates were saved.");
      return;
    }

    try {
      await handleBulkUploadViaBackend(validFiles);
    } catch (error) {
      ui.api.connected = false;
      ui.api.message = "Backend disconnected";
      renderApiStatus();
      appendRejectedBulkResults(
        validFiles.map((file) => ({
          fileName: file.name,
          kind: (getFileExtension(file.name) || "Unknown").toUpperCase(),
          status: "Failed",
          added: 0,
          message: error instanceof Error ? error.message : "Backend parse failed; upload was not saved"
        })),
        true
      );
      alert("Bulk upload failed before database save. No local-only candidates were created.");
      return;
    }

    if (rejectedResults.length) {
      appendRejectedBulkResults(rejectedResults, false);
    }
  } finally {
    ui.bulkUpload.isProcessing = false;
    renderSection();
  }
}

async function requestBulkUploadBackend(files, options = {}) {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append("files", file, file.name);
  });
  if (options.source) formData.append("source",options.source);
  if (options.batch) formData.append("batch",options.batch);
  if (options.previewOnly) formData.append("previewOnly", "true");

  const response = await fetch(buildApiUrl(API_ROUTES.parseBulkUpload), {
    method: "POST",
    headers: getAuthHeaders(),
    body: formData
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error?.message || "Backend parse failed");
  }

  return payload;
}

async function previewBulkImport(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length || ui.bulkUpload.isPreviewing) return;
  const spreadsheetFiles = files.filter((file) => ["csv", "xlsx"].includes(getFileExtension(file.name).toLowerCase()));
  if (spreadsheetFiles.length !== files.length) {
    alert("Import preview accepts CSV and XLSX files only.");
    return;
  }
  if (!ui.api.connected) {
    alert("Import preview requires the backend database connection.");
    return;
  }
  ui.bulkUpload.isPreviewing = true;
  renderSection();
  try {
    const payload = await requestBulkUploadBackend(spreadsheetFiles, { previewOnly: true });
    ui.bulkUpload.pendingImportFiles = spreadsheetFiles;
    ui.bulkUpload.preview = payload;
    recordActivity("bulk-upload", `Previewed ${spreadsheetFiles.length} spreadsheet file(s); no records saved`);
  } catch (error) {
    alert(error instanceof Error ? error.message : "Import preview failed.");
  } finally {
    ui.bulkUpload.isPreviewing = false;
    renderSection();
  }
}

async function handleBulkUploadViaBackend(files) {
  const payload = await requestBulkUploadBackend(files);

  const addedCandidates = Array.isArray(payload.addedCandidates) ? payload.addedCandidates.map(mapApiCandidateToLocal) : [];
  const duplicates = Array.isArray(payload.duplicates)
    ? payload.duplicates.map((group) => ({
        duplicateCandidate: mapApiCandidateToLocal(group.duplicateCandidate),
        matchedCandidates: Array.isArray(group.matchedCandidates)
          ? group.matchedCandidates.map((item) => mapApiCandidateToLocal(item))
          : [],
        reason: String(group.reason || "Potential duplicate")
      }))
    : [];
  const blockedDuplicates = Array.isArray(payload.blockedDuplicates)
    ? payload.blockedDuplicates.map((candidate) => ({
        name: String(candidate?.name || "Unknown"),
        email: String(candidate?.email || ""),
        phone: String(candidate?.phone || ""),
        reason: String(candidate?.reason || "Blocked duplicate")
      }))
    : [];

  applyNewCandidates(addedCandidates);

  const summary = payload.summary || {};
  const newResults = Array.isArray(payload.results) ? payload.results : [];

  state.bulkUpload = {
    totalFiles: Number(summary.totalFiles || files.length),
    pending: Number(summary.pending || 0),
    completed: Number(summary.completed || 0),
    failed: Number(summary.failed || 0),
    blockedCount: Number(summary.duplicateCandidates || blockedDuplicates.length),
    lastRunAt: new Date().toISOString(),
    results: [...newResults, ...(state.bulkUpload?.results || [])].slice(0, 120),
    duplicates,
    blockedDuplicates: [...blockedDuplicates, ...(state.bulkUpload?.blockedDuplicates || [])].slice(0, 120),
    candidateNotes: [...addedCandidates, ...(state.bulkUpload?.candidateNotes || [])].slice(0, 120)
  };

  if (addedCandidates.length) {
    recordActivity("bulk-upload", `Bulk upload added ${addedCandidates.length} candidate(s) via backend parser`);
  } else if (blockedDuplicates.length) {
    recordActivity("bulk-upload", `Bulk upload blocked ${blockedDuplicates.length} duplicate candidate(s)`);
  } else {
    recordActivity("bulk-upload", "Bulk upload processed via backend with no new candidates");
  }

  saveAndRender();
  void refreshPendingDuplicatesFromBackend();
}

async function handleBulkUploadLocal(files) {
  const summary = {
    totalFiles: files.length,
    pending: files.length,
    completed: 0,
    failed: 0,
    lastRunAt: new Date().toISOString(),
    results: []
  };

  const createdCandidates = [];
  const duplicateGroups = [];

  for (const file of files) {
    const extension = getFileExtension(file.name);

    if (file.size > BULK_MAX_FILE_SIZE) {
      summary.failed += 1;
      summary.pending -= 1;
      summary.results.push({
        fileName: file.name,
        kind: extension.toUpperCase() || "Unknown",
        status: "Failed",
        added: 0,
        message: "File exceeds 10MB limit"
      });
      continue;
    }

    try {
      if (extension === "csv") {
        const text = await readFileAsText(file);
        const csvCandidates = parseCsvToCandidates(text, file.name);
        const { addedCount, duplicateCount } = processParsedCandidates(csvCandidates, createdCandidates, duplicateGroups);

        summary.completed += 1;
        summary.pending -= 1;
        summary.results.push({
          fileName: file.name,
          kind: "CSV",
          status: "Completed",
          added: addedCount,
          message: `Parsed ${csvCandidates.length} row(s), ${duplicateCount} duplicate(s)`
        });
        continue;
      }

      if (BULK_CV_EXTENSIONS.has(extension)) {
        const { candidate: parsedCandidate, parseMode } = await parseLocalResumeCandidate(file);
        const { addedCount, duplicateCount } = processParsedCandidates([parsedCandidate], createdCandidates, duplicateGroups);

        summary.completed += 1;
        summary.pending -= 1;
        summary.results.push({
          fileName: file.name,
          kind: extension.toUpperCase(),
          status: "Completed",
          added: addedCount,
          message: duplicateCount
            ? "Detected duplicate candidate"
            : parseMode === "text"
              ? "Resume text parsed and candidate auto-synced"
              : "Profile auto-created from filename"
        });
        continue;
      }

      summary.failed += 1;
      summary.pending -= 1;
      summary.results.push({
        fileName: file.name,
        kind: extension.toUpperCase() || "Unknown",
        status: "Failed",
        added: 0,
        message: "Unsupported file format"
      });
    } catch (error) {
      summary.failed += 1;
      summary.pending -= 1;
      summary.results.push({
        fileName: file.name,
        kind: extension.toUpperCase() || "Unknown",
        status: "Failed",
        added: 0,
        message: "Could not parse file"
      });
    }
  }

  applyNewCandidates(createdCandidates);

  state.bulkUpload = {
    totalFiles: summary.totalFiles,
    pending: summary.pending,
    completed: summary.completed,
    failed: summary.failed,
    lastRunAt: summary.lastRunAt,
    results: [...summary.results, ...(state.bulkUpload?.results || [])].slice(0, 120),
    duplicates: [...duplicateGroups, ...(state.bulkUpload?.duplicates || [])].slice(0, 120),
    candidateNotes: [...createdCandidates, ...(state.bulkUpload?.candidateNotes || [])].slice(0, 120)
  };

  if (createdCandidates.length) {
    recordActivity("bulk-upload", `Bulk upload added ${createdCandidates.length} candidate(s) via offline parser`);
  } else {
    recordActivity("bulk-upload", "Bulk upload processed with no new candidates");
  }

  saveAndRender();
}

function openBulkPicker(kind = "all") {
  const inputId = kind === "cv" ? "bulkUploadCvInput" : kind === "csv" ? "bulkUploadCsvInput" : "bulkUploadInput";
  const input = document.getElementById(inputId);
  if (input) {
    input.click();
  }
}

function downloadBulkTemplate() {
  const template = [
    "name,email,phone,current role,experience years,skills,location,current company,education,summary",
    "\"Aarav Sharma\",aarav.sharma@example.com,+91-9876543210,\"Senior Recruiter\",\"6 years\",\"Recruitment|Sourcing|Stakeholder Management\",Pune,\"Agodly ATS\",\"MBA\",\"Handled volume hiring across IT and non-IT roles\"",
    "\"Neha Iyer\",neha.iyer@example.com,+91-9988776655,\"Backend Engineer\",\"5 years\",\"Node.js|TypeScript|PostgreSQL\",Bengaluru,\"TechBridge\",\"B.Tech\",\"Built hiring workflow APIs and integrations\""
  ].join("\n");

  const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "agodly_bulk_upload_template.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  recordActivity("bulk-upload", "CSV template downloaded");
  saveState(state);
}

function validateBulkUploadFiles(files) {
  const validFiles = [];
  const rejectedResults = [];

  files.forEach((file) => {
    const extension = getFileExtension(file.name);
    const kind = extension.toUpperCase() || "Unknown";

    if (!BULK_ALLOWED_EXTENSIONS.has(extension)) {
      rejectedResults.push({
        fileName: file.name,
        kind,
        status: "Failed",
        added: 0,
        message: "Unsupported file format. Allowed: CSV, PDF, DOC, DOCX"
      });
      return;
    }

    if (file.size > BULK_MAX_FILE_SIZE) {
      rejectedResults.push({
        fileName: file.name,
        kind,
        status: "Failed",
        added: 0,
        message: "File exceeds 10MB limit"
      });
      return;
    }

    validFiles.push(file);
  });

  return { validFiles, rejectedResults };
}

function appendRejectedBulkResults(rejectedResults, resetSummary) {
  if (!Array.isArray(rejectedResults) || !rejectedResults.length) return;

  const current = normalizeBulkUpload(state.bulkUpload);
  const base = resetSummary
    ? {
        ...current,
        totalFiles: 0,
        pending: 0,
        completed: 0,
        failed: 0,
        lastRunAt: new Date().toISOString()
      }
    : current;

  state.bulkUpload = {
    ...base,
    totalFiles: Number(base.totalFiles || 0) + rejectedResults.length,
    pending: 0,
    failed: Number(base.failed || 0) + rejectedResults.length,
    lastRunAt: new Date().toISOString(),
    results: [...rejectedResults, ...(base.results || [])].slice(0, 120)
  };

  saveAndRender();
}

function processParsedCandidates(parsedCandidates, createdCandidates, duplicateGroups) {
  let addedCount = 0;
  let duplicateCount = 0;

  parsedCandidates.forEach((candidate) => {
    const attributedCandidate = attributeLocalBulkUploadCandidate(candidate);
    const matches = findLocalDuplicateMatches(attributedCandidate, [...state.candidates, ...createdCandidates]);
    if (matches.length) {
      duplicateCount += 1;
      duplicateGroups.push({
        duplicateCandidate: attributedCandidate,
        matchedCandidates: matches,
        reason: buildDuplicateReasonLocal(candidate, matches)
      });
      return;
    }

    createdCandidates.push(attributedCandidate);
    addedCount += 1;
  });

  return { addedCount, duplicateCount };
}

function attributeLocalBulkUploadCandidate(candidate) {
  const currentUser = getCurrentUser();
  const uploaderName = String(currentUser?.name || "").trim() || String(currentUser?.email || "").trim() || "Unknown User";
  const parsedData = candidate?.parsedData && typeof candidate.parsedData === "object" && !Array.isArray(candidate.parsedData)
    ? candidate.parsedData
    : {};

  return {
    ...candidate,
    recruiter: uploaderName,
    parsedData: {
      ...parsedData,
      uploadedBy: uploaderName,
      uploadedByUserId: currentUser?.id || "",
      uploadedAt: new Date().toISOString()
    }
  };
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Read failed"));
    reader.readAsText(file);
  });
}

function parseCsvToCandidates(text, fileName) {
  const rows = parseCsv(text);
  if (!rows.length) return [];

  return rows
    .map((row, index) => createCandidateFromCsvRow(row, fileName, index))
    .filter(Boolean);
}

function parseCsv(text) {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length);

  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((item) => normalizeHeader(item));
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i]);
    if (!values.length) continue;
    const row = {};

    headers.forEach((header, index) => {
      row[header] = String(values[index] || "").trim();
    });

    rows.push(row);
  }

  return rows;
}

function parseCsvLine(line) {
  const output = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === "\"") {
      if (inQuotes && next === "\"") {
        current += "\"";
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      output.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  output.push(current.trim());
  return output;
}

function createCandidateFromCsvRow(row, fileName, index) {
  const get = (...keys) => {
    for (const key of keys) {
      const normalized = normalizeHeader(key);
      if (row[normalized]) return row[normalized];
    }
    return "";
  };

  const email = get("email", "email id", "mail");
  const phone = get("phone", "mobile", "phone number", "contact");
  const name = get("name", "candidate name", "full name") || deriveNameFromEmail(email) || `Candidate ${index + 1}`;
  const stage = get("stage", "status");
  const skillsRaw = get("skills", "skill", "technologies");
  const profileSummary = get("summary", "profile summary", "about", "objective");
  const location = get("location", "city");
  const education = get("education", "qualification");
  const currentCompany = get("current company", "company");
  const linkedin = get("linkedin", "linkedin profile", "linkedin url", "profile link");
  const experienceYears = extractExperienceFromText(get("experience", "experience years", "exp"));
  const currentRoleRaw = get("current role", "role", "designation", "title", "job title");
  const inferredRole = inferCurrentRoleFromText(`${currentRoleRaw} ${skillsRaw} ${profileSummary}`);

  if (!name && !email && !phone) return null;

  return {
    id: uid("cand"),
    name: cleanText(name),
    email: cleanText(email),
    phone: cleanText(phone),
    linkedin: normalizeLinkedInUrl(linkedin),
    skills: splitMultiDelimiter(skillsRaw),
    source: cleanText(get("source")) || `CSV Upload (${fileName})`,
    recruiter: cleanText(get("recruiter", "owner")) || "Bulk Upload",
    stage: PIPELINE_STAGES.includes(stage) ? stage : "Identified",
    jobId: cleanText(get("jobid", "job id", "job", "position id")),
    createdAt: todayISO(),
    profileSummary: cleanText(profileSummary),
    keywords: extractCatalogSkills(`${skillsRaw} ${profileSummary}`),
    experienceYears,
    currentRole: cleanText(currentRoleRaw) || inferredRole,
    location: cleanText(location),
    education: cleanText(education),
    currentCompany: cleanText(currentCompany),
    parsedData: {
      linkedin: normalizeLinkedInUrl(linkedin)
    }
  };
}

function createCandidateFromResumeFile(file) {
  const rawName = file.name.replace(/\.[^.]+$/, "");
  const emailMatch = rawName.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = rawName.match(/(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,14}/);

  const stripped = rawName
    .replace(emailMatch?.[0] || "", "")
    .replace(phoneMatch?.[0] || "", "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const inferredRole = inferCurrentRoleFromText(rawName);
  const inferredSkills = inferCandidateSkillsFromText(rawName);
  const inferredExperience = extractExperienceFromText(rawName);
  const summaryBits = [
    `Uploaded resume: ${file.name}`,
    inferredRole ? `Role: ${inferredRole}` : "",
    inferredExperience != null ? `Experience: ${inferredExperience} years` : "",
    inferredSkills.length ? `Skills: ${inferredSkills.join(", ")}` : ""
  ].filter(Boolean);

  return {
    id: uid("cand"),
    name: stripped || "Unknown Candidate",
    email: emailMatch ? emailMatch[0] : "",
    phone: phoneMatch ? phoneMatch[0].replace(/\s+/g, " ").trim() : "",
    linkedin: "",
    skills: inferredSkills,
    source: `Resume Upload (${file.name})`,
    recruiter: "Bulk Upload",
    stage: "Identified",
    jobId: "",
    createdAt: todayISO(),
    profileSummary: summaryBits.join(" | "),
    keywords: uniqueStringsLocal([
      ...extractCatalogSkills(rawName),
      ...inferredSkills.map((item) => String(item).toLowerCase())
    ]),
    experienceYears: inferredExperience,
    currentRole: inferredRole,
    location: "",
    education: "",
    currentCompany: "",
    parsedData: {
      originalResume: {
        fileName: file.name,
        fileType: getFileExtension(file.name).toUpperCase()
      }
    }
  };
}

async function parseLocalResumeCandidate(file) {
  const extension = getFileExtension(file?.name);
  if (!file || !extension) {
    return { candidate: createCandidateFromResumeFile(file || { name: "resume" }), parseMode: "filename" };
  }

  try {
    let rawText = "";

    if (extension === "pdf") {
      rawText = await extractPdfTextFromFile(file);
    } else if (extension === "docx") {
      rawText = await extractDocxTextFromFile(file);
    } else if (extension === "doc") {
      rawText = await extractDocBinaryTextFromFile(file);
    }

    const cleaned = cleanResumeText(rawText);
    if (!cleaned) {
      return { candidate: createCandidateFromResumeFile(file), parseMode: "filename" };
    }

    return {
      candidate: extractCandidateFromResumeText(cleaned, file.name),
      parseMode: "text"
    };
  } catch (_error) {
    return { candidate: createCandidateFromResumeFile(file), parseMode: "filename" };
  }
}

async function extractPdfTextFromFile(file) {
  if (!window?.pdfjsLib) return "";

  const workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
  if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
  }

  const data = await file.arrayBuffer();
  const document = await window.pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const line = (content.items || [])
      .map((item) => String(item?.str || "").trim())
      .filter(Boolean)
      .join(" ");
    if (line) pages.push(line);
  }

  return pages.join("\n");
}

async function extractDocxTextFromFile(file) {
  if (!window?.mammoth?.extractRawText) return "";
  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.extractRawText({ arrayBuffer });
  return String(result?.value || "");
}

async function extractDocBinaryTextFromFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const text = new TextDecoder("latin1").decode(arrayBuffer);
  return text
    .replace(/[^\x20-\x7E\r\n\t]/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .trim();
}

function extractCandidateFromResumeText(resumeText, fileName) {
  const text = cleanResumeText(resumeText);
  const lines = text
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter((line) => line.length > 1);

  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,14}/);
  const linkedin = extractLinkedInFromText(text);
  const experienceYears = extractExperienceFromText(text);
  const skills = inferCandidateSkillsFromText(`${text} ${fileName}`);
  const currentRole = findLikelyRoleFromLines(lines) || inferCurrentRoleFromText(`${text} ${fileName}`);
  const location = findLikelyLocationFromLines(lines);
  const education = findLikelyEducationFromLines(lines);
  const currentCompany = findLikelyCompanyFromLines(lines);
  const name = findLikelyNameFromLines(lines, fileName);
  const profileSummary = buildResumeSummary(text, currentRole, skills, experienceYears);

  return {
    id: uid("cand"),
    name,
    email: emailMatch ? emailMatch[0] : "",
    phone: phoneMatch ? phoneMatch[0].replace(/\s+/g, " ").trim() : "",
    linkedin,
    skills,
    source: `Resume Upload (${fileName})`,
    recruiter: "Bulk Upload",
    stage: "Identified",
    jobId: "",
    createdAt: todayISO(),
    profileSummary,
    keywords: uniqueStringsLocal([...extractCatalogSkills(text), ...skills.map((item) => String(item).toLowerCase())]),
    experienceYears,
    currentRole,
    location,
    education,
    currentCompany,
    parsedData: {
      linkedin,
      originalResume: {
        fileName,
        fileType: getFileExtension(fileName).toUpperCase()
      }
    }
  };
}

function cleanResumeText(value) {
  return String(value || "")
    .replace(/\u0000/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildResumeSummary(text, currentRole, skills, experienceYears) {
  const snippets = [
    currentRole ? `Role: ${currentRole}` : "",
    experienceYears != null ? `Experience: ${experienceYears} years` : "",
    Array.isArray(skills) && skills.length ? `Skills: ${skills.slice(0, 12).join(", ")}` : ""
  ].filter(Boolean);

  if (snippets.length) return snippets.join(" | ");
  return cleanResumeText(text).slice(0, 240);
}

function findLikelyNameFromLines(lines, fileName) {
  for (const line of (Array.isArray(lines) ? lines : []).slice(0, 14)) {
    if (/@/.test(line)) continue;
    if (/resume|curriculum|vitae|profile/i.test(line)) continue;
    if (line.length < 3 || line.length > 60) continue;
    const words = line.split(/\s+/g).filter(Boolean);
    if (words.length < 2 || words.length > 5) continue;
    if (words.some((word) => /\d/.test(word))) continue;
    return line;
  }

  return deriveCandidateNameFromFileName(fileName);
}

function findLikelyRoleFromLines(lines) {
  for (const line of (Array.isArray(lines) ? lines : []).slice(0, 30)) {
    const role = inferCurrentRoleFromText(line);
    if (role) return role;
  }
  return "";
}

function findLikelyLocationFromLines(lines) {
  const pattern = /\b([A-Za-z]{3,}(?:\s+[A-Za-z]{2,}){0,2},\s*[A-Za-z]{2,})\b/;
  for (const line of (Array.isArray(lines) ? lines : []).slice(0, 25)) {
    const match = line.match(pattern);
    if (match) return match[1].trim();
  }
  return "";
}

function findLikelyEducationFromLines(lines) {
  const pattern = /\b(B\.?Tech|M\.?Tech|BCA|MCA|MBA|BSc|MSc|Bachelor|Master|PhD)\b/i;
  for (const line of (Array.isArray(lines) ? lines : []).slice(0, 45)) {
    if (pattern.test(line)) return line.trim();
  }
  return "";
}

function findLikelyCompanyFromLines(lines) {
  const pattern = /(current company|present company|currently at|company)\s*[:\-]?\s*(.+)$/i;
  for (const line of (Array.isArray(lines) ? lines : []).slice(0, 40)) {
    const match = line.match(pattern);
    if (match && String(match[2] || "").trim()) return String(match[2]).trim();
  }
  return "";
}

function deriveCandidateNameFromFileName(fileName) {
  const raw = String(fileName || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return raw || "Unknown Candidate";
}

function candidateIdentityKey(candidate) {
  const email = String(candidate.email || "").trim().toLowerCase();
  const phone = String(candidate.phone || "").replace(/\D/g, "");
  const name = String(candidate.name || "").trim().toLowerCase();

  if (email) return `email:${email}`;
  if (phone) return `phone:${phone}`;
  if (name) return `id:${String(candidate.id || "").trim() || name}`;
  return `id:${String(candidate.id || uid("cand")).trim()}`;
}

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, " ")
    .replace(/[^\w\s]/g, "")
    .trim();
}

function deriveNameFromEmail(email) {
  const clean = String(email || "").trim();
  if (!clean.includes("@")) return "";
  return clean
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitMultiDelimiter(value) {
  if (!value) return [];
  return String(value)
    .split(/[|,;/]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function tokenizeToTerms(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9+.#/\s-]/g, " ")
    .split(/\s+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function extractCatalogSkills(text) {
  const lower = String(text || "").toLowerCase();
  return uniqueStringsLocal(AI_SKILL_CATALOG.filter((skill) => lower.includes(String(skill).toLowerCase())));
}

function extractSkillsFromFilename(text) {
  const lower = String(text || "").toLowerCase();
  return uniqueStringsLocal(
    FILENAME_SKILL_HINTS.filter((skill) => lower.includes(String(skill).toLowerCase())).map((item) => String(item))
  );
}

function inferCandidateSkillsFromText(text) {
  return uniqueStringsLocal([...extractCatalogSkills(text), ...extractSkillsFromFilename(text)]);
}

function extractExperienceFromText(text) {
  const match = String(text || "").match(/(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years|year|yrs|yr)/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractLinkedInFromText(text) {
  const match = String(text || "").match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9%._/-]+/i);
  return normalizeLinkedInUrl(match?.[0] || "");
}

function uniqueStringsLocal(items) {
  const seen = new Set();
  const output = [];

  items.forEach((item) => {
    const clean = String(item || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    output.push(clean);
  });

  return output;
}

function inferCurrentRoleFromText(value) {
  const text = String(value || "").toLowerCase();
  if (!text) return "";

  const directMatch = ROLE_HINTS.find((role) => text.includes(role));
  if (directMatch) return toTitleCase(directMatch);

  if (text.includes("engineer")) return "Software Engineer";
  if (text.includes("developer")) return "Software Developer";
  if (text.includes("recruit")) return "Recruiter";
  if (text.includes("designer")) return "Designer";
  if (text.includes("manager")) return "Manager";
  if (text.includes("analyst")) return "Analyst";

  return "";
}

function getCandidateCurrentRole(candidate) {
  const role = String(candidate?.currentRole || "").trim();
  if (role) return role;
  return inferCurrentRoleFromText(`${candidate?.profileSummary || ""} ${(candidate?.skills || []).join(" ")}`);
}

function roundTo(value, digits) {
  const factor = 10 ** Number(digits || 0);
  return Math.round(Number(value || 0) * factor) / factor;
}

function confidenceBadge(label) {
  const colorClass = label === "High" ? "green" : label === "Medium" ? "yellow" : "red";
  return `<span class="badge ${colorClass}">${escapeHtml(label)}</span>`;
}

function getConfidenceLabel(score, matchedMustHaveCount, mustHaveCount, experienceGapYears) {
  const mustHaveCoverage = mustHaveCount ? matchedMustHaveCount / mustHaveCount : 1;

  if (score >= 80 && mustHaveCoverage >= 0.65 && experienceGapYears <= 0) {
    return "High";
  }

  if (score >= 55 && mustHaveCoverage >= 0.35 && experienceGapYears <= 2) {
    return "Medium";
  }

  return "Low";
}

function buildConfidenceExplanation(input) {
  const {
    score,
    matchedTermsCount,
    requiredTermCount,
    matchedMustHaveCount,
    mustHaveCount,
    experienceGapYears
  } = input;

  const termLine = `Matched ${matchedTermsCount}/${requiredTermCount || 0} required terms`;
  const mustHaveLine =
    mustHaveCount > 0
      ? `${matchedMustHaveCount}/${mustHaveCount} must-have keywords covered`
      : "No explicit must-have keywords provided";
  const expLine =
    experienceGapYears > 0 ? `experience short by ${experienceGapYears} year(s)` : "experience requirement satisfied";

  return `${termLine}; ${mustHaveLine}; ${expLine}; confidence score ${score}%.`;
}

function toTitleCase(value) {
  return String(value || "")
    .split(/\s+/g)
    .map((word) => {
      if (!word) return "";
      if (word.includes(".")) return word.toUpperCase();
      return word[0].toUpperCase() + word.slice(1);
    })
    .join(" ")
    .trim();
}

function openCandidateProfileDialog(candidateId) {
  const match = (ui.aiMatch.currentMatches || []).find((item) => String(item.candidate.id) === String(candidateId));
  if (!match) {
    alert("Candidate match details are not available. Re-run AI Match.");
    return;
  }

  const candidate = match.candidate;
  const breakdown = match.scoreBreakdown || {};
  const weights = breakdown.weights || { terms: 0.65, skills: 0.25, experience: 0.1 };
  const normalized = breakdown.normalized || { terms: 0, skills: 0, experience: 0 };
  const points = breakdown.weightedPoints || { terms: 0, skills: 0, experience: 0 };

  ensureCandidateProfileDialogMounted();
  el.candidateProfileTitle.textContent = `Candidate Profile: ${candidate.name}`;
  el.candidateProfileContent.innerHTML = `
    <section class="profile-block">
      <h4>Candidate Details</h4>
      <div class="profile-grid">
        <p><strong>Name:</strong> ${escapeHtml(candidate.name || "-")}</p>
        <p><strong>Email:</strong> ${escapeHtml(candidate.email || "-")}</p>
        <p><strong>Phone:</strong> ${escapeHtml(candidate.phone || "-")}</p>
        <p><strong>Current Role:</strong> ${escapeHtml(getCandidateCurrentRole(candidate) || "-")}</p>
        <p><strong>Experience:</strong> ${candidate.experienceYears == null ? "-" : `${candidate.experienceYears} yrs`}</p>
        <p><strong>Location:</strong> ${escapeHtml(candidate.location || "-")}</p>
        <p><strong>Current Company:</strong> ${escapeHtml(candidate.currentCompany || "-")}</p>
        <p><strong>Education:</strong> ${escapeHtml(candidate.education || "-")}</p>
        <p><strong>Best Fit Role:</strong> ${escapeHtml(match.bestJobTitle || "General Fit")}</p>
      </div>
      <p class="profile-summary"><strong>Summary:</strong> ${escapeHtml(candidate.profileSummary || candidate.source || "-")}</p>
      <p class="profile-summary"><strong>Skills:</strong> ${escapeHtml((candidate.skills || []).join(", ") || "-")}</p>
    </section>

    <section class="profile-block">
      <h4>Exact Scoring Breakdown</h4>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Component</th>
              <th>Weight</th>
              <th>Normalized Score</th>
              <th>Weighted Points</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Term Match</td>
              <td>${roundTo(weights.terms * 100, 1)}%</td>
              <td>${roundTo(normalized.terms, 1)}%</td>
              <td>${roundTo(points.terms, 1)}</td>
            </tr>
            <tr>
              <td>Core Skill Match</td>
              <td>${roundTo(weights.skills * 100, 1)}%</td>
              <td>${roundTo(normalized.skills, 1)}%</td>
              <td>${roundTo(points.skills, 1)}</td>
            </tr>
            <tr>
              <td>Experience Fit</td>
              <td>${roundTo(weights.experience * 100, 1)}%</td>
              <td>${roundTo(normalized.experience, 1)}%</td>
              <td>${roundTo(points.experience, 1)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="profile-summary"><strong>Total Score:</strong> ${match.score}% (${match.confidenceLabel} confidence)</p>
      <p class="profile-summary"><strong>Matched Terms:</strong> ${escapeHtml(match.matchedTerms.join(", ") || "-")}</p>
      <p class="profile-summary"><strong>Missing Must-Haves:</strong> ${escapeHtml(match.missingMustHaves.join(", ") || "None")}</p>
      <p class="profile-summary"><strong>Experience Gap:</strong> ${
        match.experienceGapYears <= 0 ? "No gap" : `${match.experienceGapYears} year(s)`
      }</p>
      <p class="profile-summary">${escapeHtml(match.explanation)}</p>
    </section>
  `;

  el.candidateProfileDialog.showModal();
}

function getFileExtension(fileName) {
  const value = String(fileName || "");
  const index = value.lastIndexOf(".");
  if (index === -1) return "";
  return value.slice(index + 1).toLowerCase();
}

function cleanText(value) {
  return String(value || "").trim();
}

function parseNullableNumber(value) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildApiUrl(routePath) {
  const base = ui.api.base.replace(/\/$/, "");
  const path = String(routePath || "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function mapApiCandidateToLocal(candidate) {
  const input = candidate || {};
  const roleText = String(input.currentRole || "");
  const profileSummary = String(input.profileSummary || "");
  const sourceRaw = String(input.source || "").trim();
  const providedSkills = Array.isArray(input.skills) ? input.skills.map(String) : splitComma(input.skills);
  const inferredSkills = inferCandidateSkillsFromText(
    `${input.name || ""} ${profileSummary} ${sourceRaw} ${roleText} ${
      Array.isArray(input.keywords) ? input.keywords.join(" ") : String(input.keywords || "")
    }`
  );
  const skills = uniqueStringsLocal(providedSkills.length ? providedSkills : inferredSkills);
  const skillText = skills.join(" ");
  const source = sourceRaw || (profileSummary.toLowerCase().includes("uploaded resume") ? "Resume Upload" : "Bulk Upload");
  const keywords = uniqueStringsLocal([
    ...(Array.isArray(input.keywords) ? input.keywords.map(String) : []),
    ...skills.map((item) => String(item).toLowerCase()),
    ...extractCatalogSkills(`${profileSummary} ${roleText}`)
  ]);
  const tracking = normalizeCandidateTracking(input);
  const linkedInUrl = getCandidateLinkedIn(input);
  const parsedData =
    input.parsedData && typeof input.parsedData === "object" && !Array.isArray(input.parsedData)
      ? { ...input.parsedData }
      : {};
  parsedData.tracking = { ...tracking };
  if (linkedInUrl) parsedData.linkedin = linkedInUrl;

  return {
    id: String(input.id || uid("cand")),
    name: String(input.name || "Unknown Candidate"),
    email: String(input.email || ""),
    phone: String(input.phone || ""),
    linkedin: linkedInUrl,
    skills,
    source,
    recruiter: String(input.recruiter || "Bulk Upload"),
    stage: PIPELINE_STAGES.includes(input.stage) ? input.stage : "Identified",
    jobId: String(input.jobId || ""),
    closureType: tracking.closureType,
    trackingStatus: tracking.trackingStatus,
    screenedAt: tracking.screenedAt,
    submittedAt: tracking.submittedAt,
    rejectedAt: tracking.rejectedAt,
    rejectionReason: tracking.rejectionReason,
    nextStep: tracking.nextStep,
    nextStepDate: tracking.nextStepDate,
    technicalRating: tracking.technicalRating,
    communicationRating: tracking.communicationRating,
    overallRating: tracking.overallRating,
    ratingNotes: tracking.ratingNotes,
    createdAt: String(input.createdAt || todayISO()),
    updatedAt: String(input.updatedAt || input.createdAt || todayISO()),
    experienceYears:
      typeof input.experienceYears === "number" && Number.isFinite(input.experienceYears)
        ? input.experienceYears
        : null,
    currentRole: roleText || inferCurrentRoleFromText(`${profileSummary} ${skillText}`),
    profileSummary,
    keywords,
    location: String(input.location || ""),
    education: String(input.education || ""),
    currentCompany: String(input.currentCompany || ""),
    resumeUrl: String(input.resumeUrl || ""),
    parsedData,
    status: normalizeCandidateStatus(input.status),
    deletedAt: input.deletedAt ? String(input.deletedAt) : null
  };
}

function applyNewCandidates(candidates) {
  const records = Array.isArray(candidates) ? candidates : [];
  if (!records.length) return;

  const existing = new Set(state.candidates.map((item) => candidateIdentityKey(item)));
  records.forEach((candidate) => {
    const normalized = mapApiCandidateToLocal(candidate);
    const key = candidateIdentityKey(normalized);
    if (existing.has(key)) return;
    existing.add(key);
    state.candidates.push(normalized);
  });
}

function findLocalDuplicateMatches(candidate, pool) {
  const email = String(candidate.email || "").trim().toLowerCase();
  const phone = String(candidate.phone || "").replace(/\D/g, "");

  return pool.filter((item) => {
    const sameEmail = email ? String(item.email || "").trim().toLowerCase() === email : false;
    const samePhone = phone ? String(item.phone || "").replace(/\D/g, "") === phone : false;
    return sameEmail || samePhone;
  });
}

function buildDuplicateReasonLocal(candidate, matches) {
  const email = String(candidate.email || "").trim().toLowerCase();
  const phone = String(candidate.phone || "").replace(/\D/g, "");

  const hasEmail = email ? matches.some((item) => String(item.email || "").trim().toLowerCase() === email) : false;
  const hasPhone = phone ? matches.some((item) => String(item.phone || "").replace(/\D/g, "") === phone) : false;

  if (hasEmail && hasPhone) return "Matched by email and phone";
  if (hasEmail) return "Matched by email";
  if (hasPhone) return "Matched by phone";
  return "Potential duplicate";
}

function mergeCandidateFields(primary, duplicate) {
  primary.name = primary.name || duplicate.name || "Unknown Candidate";
  primary.email = primary.email || duplicate.email || "";
  primary.phone = primary.phone || duplicate.phone || "";
  primary.source = primary.source || duplicate.source || "Bulk Upload";
  primary.recruiter = primary.recruiter || duplicate.recruiter || "Bulk Upload";
  primary.currentRole = primary.currentRole || duplicate.currentRole || "";
  primary.skills = splitMultiDelimiter([...(primary.skills || []), ...(duplicate.skills || [])].join(","));

  if (primary.experienceYears == null && duplicate.experienceYears != null) {
    primary.experienceYears = duplicate.experienceYears;
  } else if (primary.experienceYears != null && duplicate.experienceYears != null) {
    primary.experienceYears = Math.max(primary.experienceYears, duplicate.experienceYears);
  }
}

function removeDuplicateGroup(duplicateId) {
  const current = Array.isArray(state.bulkUpload?.duplicates) ? state.bulkUpload.duplicates : [];
  state.bulkUpload.duplicates = current.filter((group) => String(group?.duplicateCandidate?.id || "") !== String(duplicateId));
}

async function mergeDuplicateCandidate(primaryId, duplicateId) {
  try {
    if (ui.api.connected) {
      const response = await fetch(buildApiUrl(API_ROUTES.mergeDuplicate), {
        method: "POST",
        headers: getAuthHeaders({
          "Content-Type": "application/json"
        }),
        body: JSON.stringify({
          primaryCandidateId: primaryId,
          duplicateCandidateId: duplicateId
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error?.message || "Merge failed");
      }

      const merged = mapApiCandidateToLocal(payload.mergedCandidate);
      const index = state.candidates.findIndex((item) => item.id === merged.id);
      if (index >= 0) {
        state.candidates[index] = { ...state.candidates[index], ...merged };
      } else {
        state.candidates.push(merged);
      }
    } else {
      const primary = findById(state.candidates, primaryId);
      const duplicateGroup = (state.bulkUpload?.duplicates || []).find(
        (group) => String(group?.duplicateCandidate?.id || "") === String(duplicateId)
      );
      const duplicate = duplicateGroup?.duplicateCandidate;
      if (!primary || !duplicate) {
        throw new Error("Duplicate group not found");
      }

      mergeCandidateFields(primary, duplicate);
    }

    removeDuplicateGroup(duplicateId);
    recordActivity("bulk-upload", `Duplicate merged into candidate ${primaryId}`);
    saveAndRender();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Could not merge duplicate candidate");
  }
}

async function ignoreDuplicateCandidate(duplicateId) {
  try {
    if (ui.api.connected) {
      const response = await fetch(buildApiUrl(API_ROUTES.ignoreDuplicate(duplicateId)), {
        method: "POST",
        headers: getAuthHeaders({ Accept: "application/json" })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error?.message || "Ignore duplicate failed");
      }
    }

    removeDuplicateGroup(duplicateId);
    recordActivity("bulk-upload", `Duplicate ignored: ${duplicateId}`);
    saveAndRender();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Could not ignore duplicate candidate");
  }
}

async function refreshPendingDuplicatesFromBackend() {
  const now = Date.now();
  if (ui.duplicateSyncInFlight) return;
  if (now - ui.lastDuplicateSyncAt < 10000) return;

  ui.duplicateSyncInFlight = true;
  ui.lastDuplicateSyncAt = now;

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.listDuplicates), {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success) {
      return;
    }

    const duplicates = Array.isArray(payload.duplicates)
      ? payload.duplicates.map((group) => ({
          duplicateCandidate: mapApiCandidateToLocal(group.duplicateCandidate || {}),
          matchedCandidates: Array.isArray(group.matchedCandidates)
            ? group.matchedCandidates.map((item) => mapApiCandidateToLocal(item))
            : [],
          reason: String(group.reason || "Potential duplicate")
        }))
      : [];

    state.bulkUpload.duplicates = duplicates;
    saveState(state);

    if (ui.activeSection === "bulk-upload") {
      renderSection();
    }
  } catch (_error) {
    // Silent: bulk-upload panel still works with local state.
  } finally {
    ui.duplicateSyncInFlight = false;
  }
}

function openCreateDialog() {
  if (ui.activeSection === "jobs") {
    ui.jobs.mode = "create";
    ui.jobs.createStep = 1;
    ui.jobs.draft = createJobDraft();
    renderSection();
    return;
  }

  const config = SECTION_CONFIG[ui.activeSection];
  const entity = config.entity;

  if (!entity || !FORM_SCHEMAS[entity]) return;

  if (entity === "users" && !canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can create new users.");
    return;
  }

  ensureRecordDialogMounted();
  el.recordDialog.dataset.entity = entity;
  el.recordDialogTitle.textContent = `New ${singularLabel(config.title)}`;

  el.recordFields.innerHTML = FORM_SCHEMAS[entity]
    .filter((field) => field.name !== "revenueTarget" || canCurrentUserAccessExecutiveFinance())
    .map((field) => {
      const defaultValue = getCreateDialogDefaultValue(entity, field.name);
      if (field.type === "manager-select") {
        return `${renderReportingManagerSelect({
          managerId: defaultValue,
          id: `dialog_${field.name}`,
          requiredForRecruiter: false
        })}<p class="manager-select-hint">Required when the new user is a Recruiter; this determines which manager-owned direct-team jobs they can see.</p>`;
      }
      if (field.type === "select") {
        return `
          <div class="dialog-field">
            <label for="dialog_${field.name}">${escapeHtml(field.label)}</label>
            <select id="dialog_${field.name}" name="${field.name}" ${field.required ? "required" : ""}>
              ${field.options
                .map(
                  (option) =>
                    `<option value="${escapeHtml(option)}" ${String(defaultValue) === String(option) ? "selected" : ""}>${escapeHtml(option)}</option>`
                )
                .join("")}
            </select>
          </div>
        `;
      }

      const type = field.type === "number" ? "number" : field.type;
      const attrs = [
        field.required ? "required" : "",
        field.placeholder ? `placeholder="${escapeHtml(field.placeholder)}"` : "",
        field.pattern ? `pattern="${escapeHtml(field.pattern)}"` : "",
        field.title ? `title="${escapeHtml(field.title)}"` : "",
        field.minLength ? `minlength="${escapeHtml(field.minLength)}"` : "",
        field.autocomplete ? `autocomplete="${escapeHtml(field.autocomplete)}"` : ""
      ]
        .filter(Boolean)
        .join(" ");
      return `
        <div class="dialog-field">
          <label for="dialog_${field.name}">${escapeHtml(field.label)}</label>
          <input id="dialog_${field.name}" name="${field.name}" type="${type}" value="${escapeHtml(defaultValue)}" ${attrs} />
        </div>
      `;
    })
    .join("");

  if (entity === "users") {
    const role = document.getElementById("dialog_role");
    role?.addEventListener("change", () => {
      const reporting = document.getElementById("dialog_managerId");
      if (reporting) reporting.closest(".dialog-field").outerHTML = renderReportingManagerSelect({
        role: role.value, managerId: reporting.value, id: reporting.id, requiredForRecruiter: role.value === "Recruiter"
      });
    });
  }
  el.recordDialog.showModal();
}

function getCreateDialogDefaultValue(entity, fieldName) {
  const currentUser = getCurrentUser();
  if (entity === "candidates") {
    if (fieldName === "recruiter") return currentUser?.name || currentUser?.email || "";
    if (fieldName === "source") return "Manual Entry";
    if (fieldName === "stage") return "Identified";
  }

  if (entity === "users" && fieldName === "status") return "Active";
  return "";
}

async function onSubmitRecord(event) {
  event.preventDefault();

  const entity = el.recordDialog.dataset.entity;
  if (!entity) return;

  const data = Object.fromEntries(new FormData(el.recordForm).entries());

  if (entity === "password-reset") {
    await submitPasswordDialog(data);
    return;
  }

  if (entity === "requirement-submission") {
    await submitRequirementDialog(data);
    return;
  }

  if (entity === "stage-movement") {
    await submitStageMovementDialog(data);
    return;
  }

  if (!FORM_SCHEMAS[entity]) return;

  if (entity === "users" && !canCurrentUserManageUsers()) {
    alert("Only CEO and Managing Director can create new users.");
    return;
  }

  if (entity === "candidates") {
    const currentUser = getCurrentUser();
    const uploadedBy = currentUser?.name || currentUser?.email || "Unknown User";
    const candidateInput = {
      email: String(data.email || "").trim(),
      phone: String(data.phone || "").trim()
    };
    const duplicates = findLocalDuplicateMatches(candidateInput, state.candidates);
    if (duplicates.length) {
      const proceed = confirm(
        `Potential duplicate found by email/phone: ${duplicates
          .slice(0, 3)
          .map((item) => item.name)
          .join(", ")}. Save this candidate anyway?`
      );
      if (!proceed) return;
    }

    const record = {
      id: uid("cand"),
      name: String(data.name || "").trim(),
      email: candidateInput.email,
      phone: candidateInput.phone,
      linkedin: "",
      skills: splitComma(data.skills),
      source: String(data.source || "").trim(),
      recruiter: String(data.recruiter || "").trim(),
      stage: String(data.stage || "Identified"),
      jobId: String(data.jobId || "").trim(),
      closureType: "FTE",
      trackingStatus: "Not Screened",
      screenedAt: "",
      submittedAt: "",
      rejectedAt: "",
      rejectionReason: "",
      nextStep: "Screen candidate",
      nextStepDate: "",
      technicalRating: null,
      communicationRating: null,
      overallRating: null,
      ratingNotes: "",
      createdAt: todayISO(),
      profileSummary: "",
      keywords: [],
      experienceYears: parseNullableNumber(data.experienceYears),
      currentRole: String(data.currentRole || "").trim(),
      location: String(data.location || "").trim(),
      education: "",
      currentCompany: String(data.currentCompany || "").trim(),
      resumeUrl: "",
      parsedData: {
        linkedin: "",
        uploadedBy,
        uploadedByUserId: currentUser?.id || "",
        uploadedAt: new Date().toISOString(),
        origin: "MANUAL_ENTRY",
        timeline: [
          {
            id: uid("evt"),
            eventType: "Candidate Created",
            candidateId: "",
            jobId: String(data.jobId || "").trim(),
            clientId: "",
            vendor: "",
            endClient: "",
            recruiter: String(data.recruiter || "").trim(),
            user: uploadedBy,
            timestamp: new Date().toISOString(),
            previousStage: "",
            currentStage: String(data.stage || "Identified"),
            remarks: "Manual profile created",
            attachments: []
          }
        ],
        feedbackHistory: [],
        submissions: [],
        tracking: {
          closureType: "FTE",
          trackingStatus: "Not Screened",
          screenedAt: "",
          submittedAt: "",
          rejectedAt: "",
          rejectionReason: "",
          nextStep: "Screen candidate",
          nextStepDate: "",
          technicalRating: null,
          communicationRating: null,
          overallRating: null,
          ratingNotes: ""
        }
      },
      status: "ACTIVE",
      deletedAt: null
    };
    record.parsedData.timeline[0].candidateId = record.id;

    if (!ui.api.connected) {
      alert("Candidate creation requires the backend database. Start the backend and try again; no local-only candidate was saved.");
      return;
    }

    let createdRecord = record;
    try {
      createdRecord = await createCandidateViaBackend(record);
    } catch (error) {
      if (error instanceof DuplicateCandidateError) {
        const proceed = confirm(
          `${error.message}: ${error.duplicates
            .slice(0, 3)
            .map((item) => item.name)
            .join(", ")}. Save this candidate anyway?`
        );
        if (!proceed) return;
        try {
          createdRecord = await createCandidateViaBackend(record, true);
        } catch (retryError) {
          alert(retryError instanceof Error ? retryError.message : "Could not create duplicate candidate.");
          return;
        }
      } else {
        ui.api.connected = false;
        ui.api.message = "Backend disconnected";
        renderApiStatus();
        alert(error instanceof Error ? error.message : "Candidate could not be saved to the database.");
        return;
      }
    }

    upsertCandidateInState(createdRecord);
    ui.candidates.selectedId = createdRecord.id;
    ui.candidates.editDraft = candidateDraftFromRecord(createdRecord);
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.lastQueryKey = "";
    recordActivity("candidate", `Candidate created: ${createdRecord.name}`);
  }

  if (entity === "clients") {
    const existing = resolveClientName(data.name);
    if (existing) {
      alert(existing.error || `${existing.name} already exists. Its details have not changed.`);
      return;
    }
    const record = {
      id: uid("cli"),
      name: String(data.name || "").trim(),
      industry: String(data.industry || "").trim(),
      owner: String(data.owner || "").trim(),
      createdAt: todayISO()
    };

    state.clients.push(record);
    recordActivity("client", `Client created: ${record.name}`);
    el.recordForm?.reset();
    closeRecordDialog();
    await saveAndRenderSyncNow("Client created and synced.");
    return;
  }

  if (entity === "jobs") {
    const client = jobClientSelection(data.clientId);
    if (client.error) {
      alert(client.error);
      return;
    }
    const requiredSkills = splitComma(data.requiredSkills);
    const rawLocations = splitMultiDelimiter(data.location || "");
    const locations = uniqueStringsLocal(rawLocations);
    const record = {
      id: uid("job"),
      title: String(data.title || "").trim(),
      jdText: "",
      clientId: client.id,
      locations,
      location: locations.join(", "),
      workMode: "Hybrid",
      jobType: "FTE",
      status: normalizeJobStatus(data.status || "Open"),
      openings: Number(data.openings || 1),
      expMin: "",
      expMax: "",
      currency: "INR",
      ctcMin: "",
      ctcMax: "",
      rateMin: "",
      rateMax: "",
      billingRateType: "Monthly",
      ctcNotDisclosed: false,
      requiredSkills: uniqueStringsLocal(requiredSkills),
      preferredSkills: [],
      createdAt: todayISO(),
      updatedAt: new Date().toISOString()
    };

    state.jobs.push(record);
    recordActivity("job", `Job created: ${record.title}`);
  }

  if (entity === "interviews") {
    const record = {
      id: uid("int"),
      candidateId: String(data.candidateId || "").trim(),
      jobId: String(data.jobId || "").trim(),
      round: String(data.round || "L1"),
      scheduledAt: String(data.scheduledAt || todayISO()),
      status: String(data.status || "Scheduled")
    };

    state.interviews.push(record);
    recordActivity("interview", `Interview scheduled for ${record.candidateId} (${record.round})`);
  }

  if (entity === "users") {
    const email = normalizeEmail(data.email);
    const role = normalizeUserRole(data.role);
    const password = String(data.password || "");
    const managerId = String(data.managerId || "").trim();
    const manager = managerId ? findById(state.users, managerId) : null;

    if (!isAgodlyCompanyEmail(email)) {
      alert("User email must end with @agodly.com.");
      return;
    }

    if (state.users.some((user) => normalizeEmail(user.email) === email)) {
      alert("A user with this Agodly email already exists.");
      return;
    }

    if (password.length < 8) {
      alert("Password must be at least 8 characters.");
      return;
    }

    if (role === "Recruiter" && !manager) {
      alert("Assign an active manager account before creating a recruiter. This enables direct-team job visibility.");
      return;
    }

    if (managerId && !isEligibleReportingManager(manager, "", role)) {
      alert("Choose an active reporting manager who is eligible for this role.");
      return;
    }

    const record = {
      id: uid("usr"),
      name: String(data.name || "").trim(),
      email,
      phone: String(data.phone || "").trim(),
      role,
      status: normalizeUserStatus(data.status),
      team: String(data.team || "").trim() || (BD_ROLES.has(role) ? "Business Development" : "Recruiting"),
      managerId: manager ? String(manager.id) : "",
      manager: manager ? String(manager.name || "") : "",
      managerEmail: manager ? normalizeEmail(manager.email) : "",
      monthlyTarget: normalizeMonthlyTarget(data.monthlyTarget, role),
      revenueTarget: normalizeRevenueTarget(data.revenueTarget),
      passwordConfigured: true,
      passwordSetAt: new Date().toISOString(),
      authProvider: "password",
      archivedAt: "",
      updatedAt: new Date().toISOString(),
      createdAt: todayISO()
    };

    state.users.push(record);
    recordActivity("users", `User created: ${record.name} (${record.role})`);
    el.recordForm?.reset();
    closeRecordDialog();
    try {
      // Sync first so the user exists server-side, then set its password (scrypt).
      await saveAndRenderSyncNow("User created and synced.");
      await apiSetUserPassword(record, password);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Password could not be saved on the server.");
    }
    return;
  }

  el.recordForm?.reset();
  closeRecordDialog();
  saveAndRender();
}

function exportState() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `agodly-ats-${todayISO()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function importState(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      state = normalizeState(parsed);
      recordActivity("system", "Dataset imported");
      saveAndRender();
    } catch {
      alert("Invalid JSON file. Use a previously exported Agodly ATS file.");
    } finally {
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}

function saveAndRender() {
  saveState(state);
  render();
  scheduleBackendStateSync();
}

async function saveAndRenderSyncNow(successMessage = "Backend synced.") {
  saveState(state);
  render();

  const synced = await syncStateToBackend({ force: true });
  if (!synced && ui.api.connected) {
    alert("Database sync failed. The change was not confirmed by the backend; refresh from the server before continuing.");
    return false;
  }

  if (synced) {
    ui.api.connected = true;
    ui.api.message = successMessage;
    renderApiStatus();
  }

  return synced;
}

function loadAuthState() {
  const token = String(localStorage.getItem(AUTH_TOKEN_KEY) || "").trim();
  const user = parseStoredAuthUser(localStorage.getItem(AUTH_USER_KEY));
  return { token, user, isChecking: Boolean(token), loginInProgress: false };
}

function parseStoredAuthUser(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeAuthUser(parsed);
  } catch {
    return null;
  }
}

function normalizeAuthUser(user) {
  if (!user || typeof user !== "object") return null;
  const email = String(user.email || "").trim().toLowerCase();
  if (!email) return null;

  return {
    id: String(user.id || email),
    name: sanitizeLine(String(user.name || email.split("@")[0] || "User"), 80),
    email,
    role: normalizeUserRole(user.role)
  };
}

function persistAuthState() {
  if (auth.token && auth.user) {
    localStorage.setItem(AUTH_TOKEN_KEY, auth.token);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(auth.user));
    return;
  }

  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

function isAuthenticated() {
  return Boolean(!auth.isChecking && auth.token && auth.user);
}

function renderLoginState() {
  const locked = auth.isChecking || !isAuthenticated();

  if (locked) {
    ensureLoginScreenMounted();
  } else {
    unmountLoginScreen();
  }

  el.layout?.classList.toggle("is-auth-locked", locked);

  if (locked && el.loginEmail && !el.loginEmail.value) {
    el.loginEmail.value = auth.user?.email || "";
  }

  if (locked && el.loginSubmitBtn) {
    el.loginSubmitBtn.disabled = Boolean(auth.isChecking || auth.loginInProgress);
    el.loginSubmitBtn.textContent = auth.isChecking ? "Verifying..." : "Sign In";
  }
}

function getAuthHeaders(extraHeaders = {}) {
  const headers = { ...extraHeaders };
  if (auth.token) {
    headers.Authorization = `Bearer ${auth.token}`;
  }
  return headers;
}

// Passwords are hashed server-side (scrypt). We send the plaintext over HTTPS to
// the backend, which stores only the hash — the browser never persists or syncs
// a password hash.
async function apiSetUserPassword(user, plainPassword) {
  const response = await fetch(buildApiUrl(API_ROUTES.authPassword), {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
    body: JSON.stringify({ userId: user.id, email: user.email, newPassword: String(plainPassword || "") })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error?.message || "Password could not be saved on the server.");
  }
}

async function onLoginSubmit(event) {
  event.preventDefault();
  if (auth.loginInProgress) return;

  const email = String(el.loginEmail?.value || "").trim();
  const password = String(el.loginPassword?.value || "");

  if (!email || !password) {
    setLoginError("Enter email and password.");
    return;
  }

  auth.loginInProgress = true;
  setLoginError("");
  if (el.loginSubmitBtn) el.loginSubmitBtn.disabled = true;

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.authLogin), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email, password })
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok || !payload?.success || !payload?.token || !payload?.user) {
      throw new Error(payload?.error?.message || "Login failed. Check credentials and backend status.");
    }

    ui.agents = null;
    ui.mockSearch = null;
    ui.missingCVs = null; ui.cvFolder = null; ui.repository = null; ui.driveBackup = false; ui.driveCounts = null;
    ui.mockIngestion = null;
    ui.driveDiscoveryEnabled = false;
    ui.drivePreview = { loading: false, folders: null, error: "" };
    Object.assign(ui.jobs, DEFAULT_JOB_FILTERS);
    ui.clientAliases = [];
    auth.token = String(payload.token);
    auth.user = normalizeAuthUser(payload.user);
    auth.isChecking = false;
    if (!auth.user) {
      throw new Error("Login succeeded but user profile was invalid.");
    }

    state = emptyState();
    persistAuthState();
    ensureAuthenticatedUserInState();
    localStorage.setItem(CURRENT_USER_ID_KEY, auth.user.id);
    if (el.loginPassword) el.loginPassword.value = "";
    ui.api.connected = false;
    ui.api.message = "Checking backend and database...";
    renderApiStatus();
    await checkBackendHealth();
  } catch (error) {
    auth.token = "";
    auth.user = null;
    auth.isChecking = false;
    state = emptyState();
    persistAuthState();
    setLoginError(error instanceof Error ? error.message : "Login failed.");
    renderLoginState();
  } finally {
    auth.loginInProgress = false;
    if (el.loginSubmitBtn) el.loginSubmitBtn.disabled = false;
  }
}

function setLoginError(message) {
  if (el.loginError) {
    el.loginError.textContent = message;
  }
}

async function validateStoredSession() {
  if (!auth.token) {
    auth.isChecking = false;
    state = emptyState();
    renderLoginState();
    return;
  }

  auth.isChecking = true;
  renderLoginState();

  try {
    const response = await fetch(buildApiUrl(API_ROUTES.authMe), {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok || !payload?.success || !payload?.user) {
      throw new Error("Stored session expired.");
    }

    auth.user = normalizeAuthUser(payload.user);
    if (BD_ROLES.has(auth.user?.role)) localStorage.removeItem(STORAGE_KEY);
    auth.isChecking = false;
    state = emptyState();
    persistAuthState();
    ensureAuthenticatedUserInState();
  } catch {
    auth.token = "";
    auth.user = null;
    auth.isChecking = false;
    state = emptyState();
    persistAuthState();
  } finally {
    render();
  }
}

async function logoutCurrentUser() {
  leaveBDWorkspace();
  for (const name of Object.values(bdModules)) window[name]?.reset();
  ui.activeSection = "dashboard";
  requirementStreamAbort?.abort();
  requirementStreamSession = "";
  requirementSnapshotVersion++;
  const token = auth.token;
  ui.agents = null;
  clearRequirementHistory();
  ui.isHydratingFromBackend = false;
  ui.titanIntakeEnabled = false;
  ui.sheetIntakeEnabled = false;
  ui.clientAliases = [];
  ui.mockSearch = null;
  ui.missingCVs = null; ui.cvFolder = null; ui.repository = null; ui.driveBackup = false; ui.driveCounts = null;
  ui.mockIngestion = null;
  ui.driveDiscoveryEnabled = false;
  ui.drivePreview = { loading: false, folders: null, error: "" };
  resetMessagingSessionState();
  auth.token = "";
  auth.user = null;
  auth.isChecking = false;
  state = emptyState();
  persistAuthState();
  render();

  if (!token) return;

  try {
    const result = await fetch(buildApiUrl(API_ROUTES.authLogout), {
      keepalive: true,
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    });
    if (!result.ok && result.status !== 401) throw new Error("Sign-out unavailable");
  } catch {
    if (!auth.token) setLoginError("Signed out on this device. The server could not confirm sign-out. Contact your administrator if this device was shared.");
  }
}

function ensureAuthenticatedUserInState() {
  const user = auth.user;
  if (!user) return;

  const existing = state.users.find((item) => item.id === user.id || normalizeEmail(item.email) === normalizeEmail(user.email));
  if (existing) {
    existing.name = user.name;
    existing.email = user.email;
    existing.role = normalizeUserRole(user.role);
    existing.status = "Active";
    return;
  }

  state.users.unshift({
    id: user.id,
    name: user.name,
    email: user.email,
    role: normalizeUserRole(user.role),
    team: "Leadership",
    manager: "",
    monthlyTarget: normalizeMonthlyTarget(25, user.role),
    revenueTarget: normalizeRevenueTarget(0),
    status: "Active",
    createdAt: todayISO()
  });
}

async function checkBackendHealth() {
  ui.api.message = "Checking backend...";
  ui.api.connected = false;
  renderApiStatus();

  const url = buildApiUrl(API_ROUTES.readiness);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json().catch(() => ({}));
    if (!payload?.success) {
      const issues = payload?.checks?.configuration?.issues;
      const issueText = Array.isArray(issues) && issues.length ? issues.join(" ") : "Database readiness check failed.";
      throw new Error(issueText);
    }
    ui.api.connected = true;
    ui.api.message = "Backend and database connected with valid session";
    ui.bootstrapError = "";
    ui.candidates.lastQueryKey = "";
    ui.candidates.inFlightQueryKey = "";
  } catch (error) {
    ui.api.connected = false;
    ui.api.message = "Backend/database unavailable";
    ui.bootstrapError = error instanceof Error ? error.message : "Database readiness check failed.";
    ui.candidates.inFlightQueryKey = "";
    ui.candidates.isLoading = false;
  }

  renderApiStatus();

  if (!ui.api.connected) {
    auth.isChecking = false;
    ui.bootstrapLoaded = false;
    render();
    return;
  }

  await validateStoredSession();
  if (!isAuthenticated()) {
    ui.bootstrapLoaded = false;
    return;
  }

  await hydrateStateFromBackend();
}

async function hydrateStateFromBackend(options = {}) {
  if (BD_ROLES.has(auth.user?.role)) return;
  if (ui.isHydratingFromBackend) return;

  const background = Boolean(options.background);
  const session = auth.token;
  const startingRequirementVersion = requirementSnapshotVersion;

  try {
    ui.isHydratingFromBackend = true;
    const response = await fetch(buildApiUrl(API_ROUTES.bootstrap), {
      method: "GET",
      headers: getAuthHeaders({ Accept: "application/json" })
    });
    const payload = await response.json().catch(() => ({}));

    if (session !== auth.token) return;
    if (!response.ok || !payload?.success || !payload?.data || typeof payload.data !== "object") {
      throw new Error(payload?.error?.message || `Bootstrap failed with HTTP ${response.status}`);
    }

    ui.titanIntakeEnabled = payload.features?.titanIntake === true;
    ui.sheetIntakeEnabled = payload.features?.sheetIntake === true;
    ui.clientAliases = Array.isArray(payload.features?.clientAliases) ? payload.features.clientAliases : [];
    if (!ui.sheetIntakeEnabled) ui.jobs.sheetReview = null;
    ui.driveBackup = payload.features?.driveBackup === true;
    ui.driveCounts = payload.features?.driveCounts || null;
    ui.mockSearch = payload.features?.mockMatching === true ? (ui.mockSearch || newMockSearch()) : null;
    const loadMockQueue = payload.features?.mockIngestion === true && !ui.mockIngestion;
    ui.mockIngestion = payload.features?.mockIngestion === true ? (ui.mockIngestion || { rows: null }) : null;
    ui.agents = ui.mockIngestion && ui.mockSearch ? (ui.agents || newAgentCentre()) : null;
    ui.driveDiscoveryEnabled = payload.features?.driveDiscovery === true;
    if (!ui.driveBackup) ui.missingCVs = null;
    if (!ui.driveDiscoveryEnabled) ui.drivePreview = { loading: false, folders: null, error: "" };
    const live = startingRequirementVersion !== requirementSnapshotVersion
      ? { jobs: state.jobs, clients: state.clients, requirementSubmissions: state.requirementSubmissions } : {};
    state = { ...normalizeState(payload.data), ...live };
    ensureAuthenticatedUserInState();
    saveState(state);
    ui.bootstrapError = "";
    render({ preserveScroll: background });
    ui.bootstrapLoaded = true;
    startRequirementStream();
    if (loadMockQueue) void runMockIngestion("refresh");
  } catch (error) {
    if (session !== auth.token) return;
    if (!background || !ui.bootstrapLoaded) {
      ui.bootstrapLoaded = false;
      ui.bootstrapError = error instanceof Error ? error.message : "Unable to load dashboard data";
      render({ preserveScroll: true });
    }
  } finally {
    if (session === auth.token) ui.isHydratingFromBackend = false;
  }
}

function resetMessagingSessionState() {}

function startSharedStateRefresh() {
  if (ui.sharedStateRefreshTimerId) return;

  ui.sharedStateRefreshTimerId = window.setInterval(() => {
    if (!document.hidden) void refreshSharedStateFromBackendIfIdle();
  }, SHARED_STATE_REFRESH_INTERVAL_MS);
}

async function refreshSharedStateFromBackendIfIdle() {
  if (BD_SECTIONS.includes(ui.activeSection)) return false;
  if (
    !ui.api.connected ||
    !ui.bootstrapLoaded ||
    !isAuthenticated() ||
    ui.isHydratingFromBackend ||
    ui.backendSyncInFlight ||
    ui.backendSyncTimerId ||
    hasFinanceEditDrafts() ||
    hasFinanceWorkdayDrafts() ||
    document.activeElement?.matches("[data-finance-field], [data-finance-workdays], .cv-search *, .agents *, .missing-cv-list *")
  ) {
    return false;
  }

  await hydrateStateFromBackend({ background: true });
  return true;
}

function scheduleBackendStateSync() {
  if (BD_ROLES.has(auth.user?.role)) return;
  if (!ui.api.connected || ui.isHydratingFromBackend || !isAuthenticated()) return;

  if (ui.backendSyncTimerId) {
    clearTimeout(ui.backendSyncTimerId);
  }

  ui.backendSyncTimerId = setTimeout(() => {
    ui.backendSyncTimerId = 0;
    void syncStateToBackend();
  }, 350);
}

async function syncStateToBackend(options = {}) {
  if (BD_ROLES.has(auth.user?.role)) return false;
  const force = Boolean(options.force);
  if (!ui.api.connected || ui.isHydratingFromBackend || !auth.token) return false;
  if (ui.backendSyncInFlight && !force) return false;

  if (ui.backendSyncTimerId) {
    clearTimeout(ui.backendSyncTimerId);
    ui.backendSyncTimerId = 0;
  }

  ui.backendSyncInFlight = true;
  const session = auth.token;
  const startingRequirementVersion = requirementSnapshotVersion;
  try {
    const response = await fetch(buildApiUrl(API_ROUTES.bootstrapSync), {
      method: "POST",
      headers: getAuthHeaders({
        "Content-Type": "application/json"
      }),
      body: JSON.stringify(state)
    });

    const payload = await response.json().catch(() => ({}));
    if (session !== auth.token) return false;

    if (!response.ok) {
      throw new Error(payload?.error?.message || `Backend sync failed with HTTP ${response.status}`);
    }

    if (payload?.success && payload?.data && typeof payload.data === "object") {
      const live = startingRequirementVersion !== requirementSnapshotVersion
        ? { jobs: state.jobs, clients: state.clients, requirementSubmissions: state.requirementSubmissions } : {};
      state = { ...normalizeState(payload.data), ...live };
      ensureAuthenticatedUserInState();
      saveState(state);
      render({ preserveScroll: true });
    }

    return true;
  } catch (error) {
    ui.api.message = error instanceof Error ? error.message : "Backend sync failed";
    renderApiStatus();
    return false;
  } finally {
    ui.backendSyncInFlight = false;
  }
}

function countStateRecords(snapshot) {
  const data = snapshot && typeof snapshot === "object" ? snapshot : {};
  const keys = ["users", "candidates", "clients", "jobs", "interviews", "placements", "activities"];
  return keys.reduce((acc, key) => {
    const rows = Array.isArray(data[key]) ? data[key].length : 0;
    return acc + rows;
  }, 0);
}

function renderApiStatus() {
  el.apiDot?.classList.toggle("ok", ui.api.connected);
  el.apiDot?.classList.toggle("down", !ui.api.connected);
  if (el.apiStatus) el.apiStatus.textContent = ui.api.message;
  if (el.apiBaseText) el.apiBaseText.textContent = ui.api.base;
}

function emptyState() {
  return {
    bulkUpload: normalizeBulkUpload({}),
    users: [],
    candidates: [],
    clients: [],
    jobs: [],
    requirementSubmissions: [],
    interviews: [],
    placements: [],
    activities: []
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return demoState();

    return normalizeState(JSON.parse(raw));
  } catch {
    return demoState();
  }
}

function saveState(value) {
  if (!isAuthenticated() || BD_ROLES.has(auth.user?.role)) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeStateForBrowserStorage(value)));
}

function sanitizeStateForBrowserStorage(value) {
  const snapshot = normalizeState(value);
  snapshot.jobs = snapshot.jobs.filter(job => !isSharedRequirement(job) || (job.approvedAt && job.status !== "DRAFT"));
  snapshot.users = snapshot.users.map((user) => {
    const sanitized = { ...user };
    delete sanitized.password;
    delete sanitized.passwordHash;
    sanitized.passwordConfigured = Boolean(user.passwordConfigured || user.passwordHash || user.password);
    return sanitized;
  });

  return snapshot;
}

function normalizeState(value) {
  const source = value && typeof value === "object" ? value : {};
  const jobs = normalizeJobs(source.jobs);
  const placements = normalizePlacements(source.placements).map((placement) => {
    if (placement.clientId) return placement;
    const job = jobs.find((item) => item.id === placement.jobId);
    return job?.clientId ? { ...placement, clientId: job.clientId } : placement;
  });

  return {
    bulkUpload: normalizeBulkUpload(source.bulkUpload),
    users: normalizeUsers(source.users),
    candidates: normalizeCandidates(source.candidates),
    clients: normalizeClients(source.clients),
    jobs,
    requirementSubmissions: Array.isArray(source.requirementSubmissions) ? source.requirementSubmissions : [],
    interviews: normalizeInterviews(source.interviews),
    placements,
    activities: normalizeActivities(source.activities)
  };
}

function normalizeBulkUpload(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    totalFiles: Number(source.totalFiles || 0),
    pending: Number(source.pending || 0),
    completed: Number(source.completed || 0),
    failed: Number(source.failed || 0),
    blockedCount: Number(source.blockedCount || 0),
    lastRunAt: String(source.lastRunAt || ""),
    results: Array.isArray(source.results)
      ? source.results
          .filter((item) => item && item.fileName)
          .map((item) => ({
            fileName: String(item.fileName),
            kind: String(item.kind || ""),
            status: String(item.status || "Completed"),
            added: Number(item.added || 0),
            blocked: Number(item.blocked || 0),
            message: String(item.message || "")
          }))
      : [],
    blockedDuplicates: Array.isArray(source.blockedDuplicates)
      ? source.blockedDuplicates
          .filter((candidate) => candidate && (candidate.email || candidate.phone))
          .map((candidate) => ({
            name: String(candidate.name || "Unknown"),
            email: String(candidate.email || ""),
            phone: String(candidate.phone || ""),
            reason: String(candidate.reason || "Blocked duplicate")
          }))
      : [],
    duplicates: Array.isArray(source.duplicates)
      ? source.duplicates
          .map((group) => ({
            duplicateCandidate: mapApiCandidateToLocal(group?.duplicateCandidate || {}),
            matchedCandidates: Array.isArray(group?.matchedCandidates)
              ? group.matchedCandidates.map((item) => mapApiCandidateToLocal(item))
              : [],
            reason: String(group?.reason || "Potential duplicate")
          }))
          .filter((group) => group.duplicateCandidate?.id)
      : [],
    candidateNotes: Array.isArray(source.candidateNotes)
      ? source.candidateNotes.map((item) => mapApiCandidateToLocal(item))
      : []
  };
}

function normalizeUsers(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id && item.name)
    .map((item) => ({
      id: String(item.id),
      name: String(item.name),
      email: String(item.email || ""),
      phone: String(item.phone || ""),
      role: normalizeUserRole(item.role),
      status: normalizeUserStatus(item.status),
      team: String(item.team || "Recruiting"),
      manager: String(item.manager || ""),
      managerId: String(item.managerId || ""),
      managerEmail: String(item.managerEmail || ""),
      monthlyTarget: Number(item.monthlyTarget || normalizeMonthlyTarget("", normalizeUserRole(item.role))),
      revenueTarget: normalizeRevenueTarget(item.revenueTarget),
      passwordHash: String(item.passwordHash || ""),
      passwordConfigured: Boolean(item.passwordConfigured || item.passwordHash || item.password),
      passwordSetAt: String(item.passwordSetAt || ""),
      authProvider: String(item.authProvider || (item.passwordHash ? "password" : "")),
      archivedAt: String(item.archivedAt || ""),
      updatedAt: String(item.updatedAt || ""),
      createdAt: String(item.createdAt || todayISO())
    }));
}

function normalizeCandidates(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id && item.name)
    .map((item) => {
      const sourceRaw = String(item.source || "").trim();
      const profileSummary = String(item.profileSummary || "");
      const currentRoleRaw = String(item.currentRole || "");
      const tracking = normalizeCandidateTracking(item);
      const linkedInUrl = getCandidateLinkedIn(item);
      const storedSkills = Array.isArray(item.skills) ? item.skills.map(String) : splitComma(item.skills);
      const inferredSkills = inferCandidateSkillsFromText(
        `${item.name || ""} ${profileSummary} ${sourceRaw} ${currentRoleRaw} ${
          Array.isArray(item.keywords) ? item.keywords.join(" ") : String(item.keywords || "")
        }`
      );
      const skills = uniqueStringsLocal(storedSkills.length ? storedSkills : inferredSkills);
      const normalizedSource = sourceRaw || (profileSummary.toLowerCase().includes("uploaded resume") ? "Resume Upload" : "Bulk Upload");
      const derivedKeywords = uniqueStringsLocal([
        ...(Array.isArray(item.keywords) ? item.keywords.map(String) : []),
        ...skills.map((skill) => String(skill).toLowerCase()),
        ...extractCatalogSkills(`${profileSummary} ${currentRoleRaw}`)
      ]);

      const parsedData =
        item.parsedData && typeof item.parsedData === "object" && !Array.isArray(item.parsedData)
          ? { ...item.parsedData }
          : {};
      parsedData.tracking = { ...tracking };
      parsedData.stageHistory = normalizeStageHistory(parsedData.stageHistory);
      parsedData.timeline = normalizeTimelineEvents(parsedData.timeline);
      parsedData.feedbackHistory = normalizeFeedbackHistory(parsedData.feedbackHistory);
      parsedData.submissions = normalizeCandidateSubmissions(parsedData.submissions);
      if (linkedInUrl) parsedData.linkedin = linkedInUrl;

      return {
        id: String(item.id),
        name: String(item.name),
        email: String(item.email || ""),
        phone: String(item.phone || ""),
        linkedin: linkedInUrl,
        skills,
        source: normalizedSource,
        recruiter: String(item.recruiter || "Unassigned"),
        stage: PIPELINE_STAGES.includes(item.stage) ? item.stage : "Identified",
        jobId: String(item.jobId || ""),
        closureType: tracking.closureType,
        trackingStatus: tracking.trackingStatus,
        screenedAt: tracking.screenedAt,
        submittedAt: tracking.submittedAt,
        rejectedAt: tracking.rejectedAt,
        rejectionReason: tracking.rejectionReason,
        nextStep: tracking.nextStep,
        nextStepDate: tracking.nextStepDate,
        technicalRating: tracking.technicalRating,
        communicationRating: tracking.communicationRating,
        overallRating: tracking.overallRating,
        ratingNotes: tracking.ratingNotes,
        createdAt: String(item.createdAt || ""),
        currentRole: currentRoleRaw || inferCurrentRoleFromText(`${profileSummary} ${skills.join(" ")}`),
        profileSummary,
        keywords: derivedKeywords,
        experienceYears:
          typeof item.experienceYears === "number" && Number.isFinite(item.experienceYears)
            ? item.experienceYears
            : null,
        location: String(item.location || ""),
        education: String(item.education || ""),
        currentCompany: String(item.currentCompany || ""),
        resumeUrl: String(item.resumeUrl || ""),
        parsedData,
        status: normalizeCandidateStatus(item.status),
        deletedAt: item.deletedAt ? String(item.deletedAt) : null
      };
    });
}

function normalizeClients(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id && item.name)
    .map((item) => ({
      id: String(item.id),
      name: String(item.name),
      industry: String(item.industry || ""),
      owner: String(item.owner || ""),
      createdAt: String(item.createdAt || todayISO())
    }));
}

function normalizeJobs(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id && item.title)
    .map((item) => {
      const rawLocations = Array.isArray(item.locations) ? item.locations : splitMultiDelimiter(item.location || "");
      const locations = uniqueStringsLocal(rawLocations);
      const requiredSkills = Array.isArray(item.requiredSkills) ? item.requiredSkills.map(String) : splitComma(item.requiredSkills);
      const preferredSkills = Array.isArray(item.preferredSkills) ? item.preferredSkills.map(String) : splitComma(item.preferredSkills);

      return {
        id: String(item.id),
        referenceNo: String(item.referenceNo || ""),
        title: String(item.title),
        jdText: String(item.jdText || item.description || ""),
        clientId: String(item.clientId || ""),
        locations,
        location: locations.join(", "),
        workMode: normalizeWorkModeLabel(item.workMode),
        remoteScope: String(item.remoteScope || ""),
        country: String(item.country || ""),
        state: String(item.state || ""),
        city: String(item.city || ""),
        primaryTimeZone: String(item.primaryTimeZone || ""),
        supportedTimeZones: uniqueStringsLocal(Array.isArray(item.supportedTimeZones) ? item.supportedTimeZones.map(String) : splitMultiDelimiter(item.supportedTimeZones || "")),
        workingHours: String(item.workingHours || ""),
        minTimeZoneOverlap: item.minTimeZoneOverlap == null || item.minTimeZoneOverlap === "" ? "" : Number(item.minTimeZoneOverlap),
        jobType: normalizeJobType(item.jobType),
        status: normalizeJobStatus(item.status),
        visibilityScope: String(item.visibilityScope || "DIRECT_TEAM"),
        approvedAt: String(item.approvedAt || ""),
        statusReason: String(item.statusReason || ""),
        priority: String(item.priority || "NORMAL").toUpperCase(),
        ownerUserId: String(item.ownerUserId || ""),
        assignedRecruiterId: String(item.assignedRecruiterId || ""),
        openings: Number(item.openings || 1),
        expMin: item.expMin == null || item.expMin === "" ? "" : Number(item.expMin),
        expMax: item.expMax == null || item.expMax === "" ? "" : Number(item.expMax),
        currency: String(item.currency || "INR"),
        ctcMin: item.ctcMin == null || item.ctcMin === "" ? "" : Number(item.ctcMin),
        ctcMax: item.ctcMax == null || item.ctcMax === "" ? "" : Number(item.ctcMax),
        rateMin: item.rateMin == null || item.rateMin === "" ? "" : Number(item.rateMin),
        rateMax: item.rateMax == null || item.rateMax === "" ? "" : Number(item.rateMax),
        billingRateType: normalizeBillingRateType(item.billingRateType),
        ctcNotDisclosed: Boolean(item.ctcNotDisclosed),
        requiredSkills: uniqueStringsLocal(requiredSkills),
        preferredSkills: uniqueStringsLocal(preferredSkills),
        openedAt: String(item.openedAt || ""),
        targetClosureAt: String(item.targetClosureAt || ""),
        closedAt: String(item.closedAt || ""),
        archivedAt: String(item.archivedAt || ""),
        createdAt: String(item.createdAt || todayISO()),
        updatedAt: String(item.updatedAt || "")
      };
    });
}

function normalizeInterviews(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id),
      candidateId: String(item.candidateId || ""),
      jobId: String(item.jobId || ""),
      round: String(item.round || "L1"),
      scheduledAt: String(item.scheduledAt || ""),
      status: String(item.status || "Scheduled")
    }));
}

function normalizePlacements(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id),
      candidateId: String(item.candidateId || ""),
      jobId: String(item.jobId || ""),
      clientId: String(item.clientId || ""),
      clientName: String(item.clientName || ""),
      recruiter: String(item.recruiter || "Unassigned"),
      engagementType: String(item.engagementType || ""),
      projectStartDate: String(item.projectStartDate || item.startDate || ""),
      billableStartDate: String(item.billableStartDate || ""),
      billingStatus: String(item.billingStatus || ""),
      projectEndDate: String(item.projectEndDate || item.endDate || ""),
      recognitionDate: String(item.recognitionDate || item.date || ""),
      closureDate: String(item.closureDate || item.projectEndDate || item.endDate || ""),
      monthlyRevenue: item.monthlyRevenue == null || item.monthlyRevenue === "" ? Number(item.revenue || 0) : normalizeMoneyValue(item.monthlyRevenue),
      monthlyCost: item.monthlyCost == null || item.monthlyCost === "" ? normalizeMoneyValue(item.cost) : normalizeMoneyValue(item.monthlyCost),
      oneTimeRevenue: item.oneTimeRevenue == null || item.oneTimeRevenue === "" ? Number(item.revenue || 0) : normalizeMoneyValue(item.oneTimeRevenue),
      oneTimeCost: item.oneTimeCost == null || item.oneTimeCost === "" ? normalizeMoneyValue(item.cost) : normalizeMoneyValue(item.oneTimeCost),
      rateHistory: Array.isArray(item.rateHistory) ? item.rateHistory.filter((entry) => entry && typeof entry === "object").map((entry) => ({ effectiveDate: String(entry.effectiveDate || ""), revenue: normalizeMoneyValue(entry.revenue), cost: normalizeMoneyValue(entry.cost), changedAt: String(entry.changedAt || ""), changedBy: String(entry.changedBy || "") })) : [],
      actualWorkedDaysByMonth: Array.isArray(item.actualWorkedDaysByMonth) ? item.actualWorkedDaysByMonth.filter((entry) => entry && /^\d{4}-\d{2}$/.test(String(entry.monthKey || "")) && Number.isInteger(Number(entry.workedDays)) && Number(entry.workedDays) >= 0).map((entry) => ({ monthKey: String(entry.monthKey), workedDays: Number(entry.workedDays), savedAt: String(entry.savedAt || ""), savedBy: String(entry.savedBy || "") })) : [],
      revenue: Number(item.revenue || 0),
      cost: normalizeMoneyValue(item.cost),
      margin:
        item.margin == null || item.margin === ""
          ? Number(item.revenue || 0) - normalizeMoneyValue(item.cost)
          : Number(item.margin || 0),
      date: String(item.date || "")
    }));
}

function normalizeActivities(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id),
      type: String(item.type || "system"),
      module: String(item.module || item.type || "system"),
      action: String(item.action || item.type || "system"),
      message: String(item.message || ""),
      actorName: String(item.actorName || ""),
      actorEmail: String(item.actorEmail || ""),
      actorRole: String(item.actorRole || ""),
      details: item.details && typeof item.details === "object" && !Array.isArray(item.details) ? { ...item.details } : {},
      timestamp: String(item.timestamp || new Date().toISOString())
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function getActivityActor() {
  const user = getCurrentUser();
  return {
    name: String(user?.name || "System"),
    email: String(user?.email || ""),
    role: String(user?.role || "")
  };
}

function recordActivity(type, message, details = {}) {
  const actor = getActivityActor();
  const safeDetails = details && typeof details === "object" && !Array.isArray(details) ? { ...details } : {};
  state.activities.unshift({
    id: uid("act"),
    type,
    module: String(safeDetails.module || type || "system"),
    action: String(safeDetails.action || type || "system"),
    message,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    details: safeDetails,
    timestamp: new Date().toISOString()
  });
  state.activities = state.activities.slice(0, 500);
}

function getDemoCandidateTracking(candidate) {
  const stage = candidate.stage || "Identified";
  const tracking = {
    closureType: candidate.id === "cand-004" ? "Contractual" : "FTE",
    trackingStatus: normalizeTrackingStatus("", stage),
    screenedAt: stageRank(stage) >= stageRank("Qualified") ? daysAgo(18) : "",
    submittedAt: stageRank(stage) >= stageRank("Submitted") ? daysAgo(12) : "",
    rejectedAt: stage === "Dropped" ? daysAgo(4) : "",
    rejectionReason: stage === "Dropped" ? "Rejected after manager review" : "",
    nextStep: stage === "Identified" ? "Screen candidate" : stage === "Offer" ? "Offer approval" : stage === "Onboarded" ? "Closure completed" : "Manager follow-up",
    nextStepDate: stage === "Onboarded" || stage === "Dropped" ? "" : daysAgo(-3),
    technicalRating: stageRank(stage) >= stageRank("Interview") ? 8 : null,
    communicationRating: stageRank(stage) >= stageRank("Interview") ? 7.5 : null,
    overallRating: stageRank(stage) >= stageRank("Interview") ? 8 : null,
    ratingNotes: stageRank(stage) >= stageRank("Interview") ? "Good manager feedback; proceed with next stage." : ""
  };

  return {
    ...tracking,
    parsedData: { tracking }
  };
}

function demoState() {
  const bulkUpload = {
    totalFiles: 0,
    pending: 0,
    completed: 0,
    failed: 0,
    lastRunAt: "",
    results: [],
    duplicates: [],
    candidateNotes: []
  };

  const users = [
    {
      id: "usr-001",
      name: "Rakesh Patil",
      email: "admin@agodly.com",
      phone: "+91 98765 43210",
      role: "Managing Director",
      status: "Active",
      team: "Leadership",
      manager: "",
      monthlyTarget: 0,
      revenueTarget: 0,
      createdAt: daysAgo(180)
    },
    {
      id: "usr-002",
      name: "Maya Thompson",
      email: "maya@agodly.com",
      phone: "+91 90000 12345",
      role: "Recruiter",
      status: "Active",
      team: "Technology Hiring",
      manager: "Rakesh Patil",
      monthlyTarget: 25,
      revenueTarget: 250000,
      createdAt: daysAgo(95)
    },
    {
      id: "usr-003",
      name: "Ravi Mehta",
      email: "ravi@agodly.com",
      phone: "+91 90000 23456",
      role: "Recruiter",
      status: "Active",
      team: "Technology Hiring",
      manager: "Rakesh Patil",
      monthlyTarget: 40,
      revenueTarget: 400000,
      createdAt: daysAgo(88)
    },
    {
      id: "usr-004",
      name: "Anika Shah",
      email: "anika@agodly.com",
      phone: "+91 90000 34567",
      role: "Recruiter",
      status: "Inactive",
      team: "Interview Panel",
      manager: "Rakesh Patil",
      monthlyTarget: 12,
      revenueTarget: 150000,
      createdAt: daysAgo(37)
    }
  ];

  const clients = [
    { id: "cli-001", name: "Agodly Infotech LLP", industry: "Technology", owner: "Rakesh Patil", createdAt: daysAgo(110) },
    { id: "cli-002", name: "Northline Retail", industry: "Retail", owner: "Maya Thompson", createdAt: daysAgo(74) },
    { id: "cli-003", name: "Viron Health", industry: "Healthcare", owner: "Arun Iyer", createdAt: daysAgo(45) }
  ];

  const jobs = [
    {
      id: "job-001",
      title: "Senior Backend Engineer",
      clientId: "cli-001",
      location: "Austin, TX",
      status: "Open",
      openings: 2,
      jobType: "FTE",
      currency: "INR",
      ctcMin: 18,
      ctcMax: 28,
      ctcNotDisclosed: false,
      requiredSkills: ["node.js", "typescript", "postgresql", "aws"],
      createdAt: daysAgo(51)
    },
    {
      id: "job-002",
      title: "Talent Acquisition Specialist",
      clientId: "cli-001",
      location: "Remote",
      status: "Open",
      openings: 1,
      jobType: "C2H",
      currency: "INR",
      rateMin: 120000,
      rateMax: 180000,
      billingRateType: "Monthly",
      ctcNotDisclosed: false,
      requiredSkills: ["sourcing", "stakeholder management", "ats"],
      createdAt: daysAgo(35)
    },
    {
      id: "job-003",
      title: "Product Designer",
      clientId: "cli-002",
      location: "San Francisco, CA",
      status: "Paused",
      openings: 1,
      jobType: "C2C",
      currency: "USD",
      rateMin: 45,
      rateMax: 65,
      billingRateType: "Hourly",
      ctcNotDisclosed: false,
      requiredSkills: ["figma", "design systems", "user research"],
      createdAt: daysAgo(78)
    },
    {
      id: "job-004",
      title: "DevOps Engineer",
      clientId: "cli-003",
      location: "Seattle, WA",
      status: "Open",
      openings: 1,
      jobType: "FTE",
      currency: "INR",
      ctcMin: 20,
      ctcMax: 32,
      ctcNotDisclosed: false,
      requiredSkills: ["kubernetes", "terraform", "aws", "python"],
      createdAt: daysAgo(24)
    }
  ];

  const candidates = [
    {
      id: "cand-001",
      name: "Nina Patel",
      email: "nina.patel@example.com",
      phone: "+1 415 555 0179",
      skills: ["node.js", "typescript", "postgresql", "aws"],
      source: "LinkedIn",
      recruiter: "Maya Thompson",
      stage: "Interview",
      jobId: "job-001",
      createdAt: daysAgo(23)
    },
    {
      id: "cand-002",
      name: "Daniel Cho",
      email: "daniel.cho@example.com",
      phone: "+1 206 555 0132",
      skills: ["sourcing", "ats", "communication"],
      source: "Referral",
      recruiter: "Ravi Mehta",
      stage: "Qualified",
      jobId: "job-002",
      createdAt: daysAgo(19)
    },
    {
      id: "cand-003",
      name: "Olivia Bennett",
      email: "olivia.bennett@example.com",
      phone: "+1 646 555 0198",
      skills: ["figma", "design systems", "user research"],
      source: "Website",
      recruiter: "Maya Thompson",
      stage: "Submitted",
      jobId: "job-003",
      createdAt: daysAgo(42)
    },
    {
      id: "cand-004",
      name: "Arjun Malhotra",
      email: "arjun.malhotra@example.com",
      phone: "+1 917 555 0122",
      skills: ["kubernetes", "terraform", "aws", "python"],
      source: "LinkedIn",
      recruiter: "Anika Shah",
      stage: "Offer",
      jobId: "job-004",
      createdAt: daysAgo(14)
    },
    {
      id: "cand-005",
      name: "Sara Miller",
      email: "sara.miller@example.com",
      phone: "+1 332 555 0190",
      skills: ["node.js", "typescript", "microservices"],
      source: "Referral",
      recruiter: "Ravi Mehta",
      stage: "Onboarded",
      jobId: "job-001",
      createdAt: daysAgo(61)
    },
    {
      id: "cand-006",
      name: "Noah James",
      email: "noah.james@example.com",
      phone: "+1 818 555 0127",
      skills: ["react", "typescript", "figma"],
      source: "LinkedIn",
      recruiter: "Anika Shah",
      stage: "Dropped",
      jobId: "job-003",
      createdAt: daysAgo(31)
    },
    {
      id: "cand-007",
      name: "Kiara Singh",
      email: "kiara.singh@example.com",
      phone: "+1 202 555 0181",
      skills: ["sourcing", "negotiation", "analytics"],
      source: "Naukri",
      recruiter: "Maya Thompson",
      stage: "Identified",
      jobId: "job-002",
      createdAt: daysAgo(5)
    }
  ];

  const candidatesWithDetails = candidates.map((candidate) => ({
    ...candidate,
    profileSummary: `${candidate.name} profile sourced via ${candidate.source}`,
    keywords: extractCatalogSkills(`${candidate.skills.join(" ")} ${candidate.source}`),
    experienceYears: null,
    currentRole: inferCurrentRoleFromText(candidate.skills.join(" ")),
    location: "",
    education: "",
    currentCompany: "",
    ...getDemoCandidateTracking(candidate)
  }));

  const interviews = [
    {
      id: "int-001",
      candidateId: "cand-001",
      jobId: "job-001",
      round: "L2",
      scheduledAt: daysAgo(-2),
      status: "Scheduled"
    },
    {
      id: "int-002",
      candidateId: "cand-004",
      jobId: "job-004",
      round: "Client",
      scheduledAt: daysAgo(4),
      status: "Completed"
    },
    {
      id: "int-003",
      candidateId: "cand-002",
      jobId: "job-002",
      round: "L1",
      scheduledAt: daysAgo(-1),
      status: "Scheduled"
    }
  ];

  const placements = [
    {
      id: "plc-001",
      candidateId: "cand-005",
      jobId: "job-001",
      recruiter: "Ravi Mehta",
      revenue: 9000,
      cost: 2500,
      margin: 6500,
      date: daysAgo(8)
    }
  ];

  const activities = [
    {
      id: "act-001",
      type: "system",
      message: "Demo dataset initialized",
      timestamp: new Date().toISOString()
    },
    {
      id: "act-002",
      type: "pipeline",
      message: "Arjun Malhotra moved to Offer",
      timestamp: new Date(Date.now() - 1000 * 60 * 35).toISOString()
    },
    {
      id: "act-003",
      type: "users",
      message: "User created: Anika Shah (Recruiter)",
      timestamp: new Date(Date.now() - 1000 * 60 * 130).toISOString()
    }
  ];

  return { bulkUpload, users, candidates: candidatesWithDetails, clients, jobs, interviews, placements, activities };
}

function findById(collection, id) {
  return collection.find((item) => item.id === id);
}

function formatCurrency(value) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(amount);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || "");
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function splitComma(value) {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function daysAgo(numberOfDays) {
  const base = new Date();
  base.setDate(base.getDate() - numberOfDays);
  return base.toISOString().split("T")[0];
}

function daysBetween(start, end) {
  const startDate = new Date(start);
  const endDate = new Date(end);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0;

  const ms = endDate.getTime() - startDate.getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)));
}

function isCurrentMonth(dateText) {
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) return false;

  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function isCurrentYear(dateText) {
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) return false;

  return date.getFullYear() === new Date().getFullYear();
}

function todayISO() {
  return new Date().toISOString().split("T")[0];
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function singularLabel(value) {
  if (value.endsWith("s")) return value.slice(0, -1);
  return value;
}

function sanitizeLine(value, maxLength = 120) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
