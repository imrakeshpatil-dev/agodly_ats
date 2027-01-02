// Standalone view for the ATS section container. All data comes from the signed-in BD API.
(() => {
  "use strict";

  const icons = {
    assist: "M10 4l2.3 6.7L19 13l-6.7 2.3L10 22l-2.3-6.7L1 13l6.7-2.3L10 4Zm9-3v7m-3.5-3.5h7",
    plus: "M12 5v14M5 12h14",
    close: "m6 6 12 12M6 18 18 6",
    right: "m9 6 6 6-6 6",
    left: "m15 6-6 6 6 6",
    arrow: "M5 19 19 5M6 5h13v13",
    check: "m4 12 5 5L20 6",
    clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4m8-4v4M3 10h18M7 14h2m3 0h2m-7 3h2",
    company: "M2 21h20M4 21V3h11v18m0-12h5v12M8 7h3m-3 4h3m-3 4h3",
    people: "M16 21v-2q0-5-7-5t-7 5v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM17 4a3 3 0 0 1 0 6m1 4q4 1 4 6",
    role: "M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2Zm4 0V4h6v3M3 11q9 5 18 0m-9 1v3",
    chart: "M3 4v17h18M8 16v-4m5 4V5m5 11V8",
    pipeline: "M4 5h16M4 12h12M4 19h8",
    note: "M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8m-8 4h4",
    feedback: "M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2ZM7 9h10m-10 4h6",
    bell: "M5 10a7 7 0 1 1 14 0v3l2 4H3l2-4ZM10 20q2 3 4 0",
    refresh: "M20 5v5h-5M4 19v-5h5M20 10a8 8 0 0 0-15-2m-1 6a8 8 0 0 0 15 2",
    edit: "M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zm10-10 4 4",
    flag: "M5 21V4q4-2 8 0t7 0v10q-3 2-7 0t-8 0"
  };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
  const pretty = text => String(text || "").toLowerCase().replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
  const icon = name => name ? `<svg class="bd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>` : "";
  const action = (name, key = "") => `data-bd="${name}" data-key="${esc(key)}"`;
  const button = (name, label, glyph, key, style = "") =>
    `<button type="button" class="bd-button ${style}" ${action(name, key)}>${icon(glyph)}${esc(label)}</button>`;
  const iconButton = (name, label, glyph, key) =>
    `<button type="button" class="bd-button bd-icon-only" aria-label="${esc(label)}" title="${esc(label)}" ${action(name, key)}>${icon(glyph)}</button>`;
  const link = (name, label, key) => button(name, label, "", key, "bd-link");
  const badge = (text, tone = "blue") => `<span class="bd-badge bd-${tone}">${esc(text)}</span>`;
  const muted = text => `<small>${esc(text)}</small>`;
  const empty = (title, detail = "", cta = "") =>
    `<div class="bd-empty"><strong>${esc(title)}</strong>${detail ? muted(detail) : ""}${cta}</div>`;
  const panel = (title, content, controls = "", detail = "") => `<section class="bd-panel">
    <header class="bd-head"><div><h2>${esc(title)}</h2>${detail ? muted(detail) : ""}</div>${controls}</header>${content}</section>`;
  const table = (caption, columns, rows, fallback) => !rows.length ? fallback :
    `<div class="bd-scroll" tabindex="0" role="region" aria-label="${esc(caption)}">
      <table aria-label="${esc(caption)}"><thead><tr>${columns.map(c => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>
    </div>`;
  const options = (items, selected) => items.map(entry => {
    const [id, label] = Array.isArray(entry) ? entry : [entry, entry];
    return `<option value="${esc(id)}"${id === selected ? " selected" : ""}>${esc(label)}</option>`;
  }).join("");

  // The requirements tracker and the business day use India time, including on laptops abroad.
  const ist = "Asia/Kolkata";
  const asDay = new Intl.DateTimeFormat("sv-SE", { timeZone: ist });
  const asDate = new Intl.DateTimeFormat("en-IN", { timeZone: ist, day: "numeric", month: "short", year: "numeric" });
  const asTime = new Intl.DateTimeFormat("en-IN", { timeZone: ist, hour: "numeric", minute: "2-digit", hour12: true });
  const day = date => date ? asDay.format(new Date(date)) : "";
  const dateText = date => date ? asDate.format(new Date(date)) : "—";
  const when = date => date ? `${dateText(date)} · ${asTime.format(new Date(date))}` : "—";
  const daysFrom = (date, n) => day(Date.parse(day(date)) + n * 86400000);
  const periods = [["", "All time"], ["today", "Today"], ["week", "This week"], ["month", "This month"], ["quarter", "This quarter"]];
  function inPeriod(value, period) {
    if (!period) return true;
    if (!value) return false;
    const today = day(Date.now());
    const target = day(value);
    if (period === "today") return today === target;
    if (period === "week") {
      const monday = daysFrom(today, -((new Date(today).getUTCDay() + 6) % 7));
      return target >= monday && target < daysFrom(monday, 7);
    }
    if (period === "month") return today.slice(0, 7) === target.slice(0, 7);
    const quarter = date => date.slice(0, 4) + Math.ceil(Number(date.slice(5, 7)) / 3);
    return quarter(today) === quarter(target);
  }

  const stagesWithClient = ["Client onboarded", "Business generated"];
  const kinds = ["Follow-up", "Meeting", "Proposal", "Clarification", "Feedback"];
  const tones = ["blue", "blue", "violet", "violet", "gold", "gold", "teal", "teal", "slate", "red"];
  const stageTag = stage => badge(stage, tones[session.data.stages.indexOf(stage)] || "slate");
  const statusTag = status => badge(pretty(status), ({
    ACTIVE: "teal", FILLED: "teal", DRAFT: "gold", ON_HOLD: "gold", UNLINKED: "red", CANCELLED: "red"
  })[status] || "slate");
  const taskStatus = task => {
    if (task.completedAt) return "Completed";
    const today = day(Date.now());
    return task.dueDate < today ? "Overdue" : task.dueDate === today ? "Due today" : "Upcoming";
  };
  const taskTag = task => {
    const status = taskStatus(task);
    return badge(status, { Overdue: "red", "Due today": "gold", Upcoming: "blue", Completed: "teal" }[status]);
  };
  const sum = (rows, field) => rows.reduce((n, row) => n + row[field], 0);
  const activeJob = job => job.status === "ACTIVE" && !job.closedAt;
  const openSeats = job => activeJob(job) ? Math.max(0, job.openings - job.joins) : 0;
  const since = value => (Date.now() - Date.parse(value)) / 3600000;
  const dormant = a => a.stage === "Dormant" || since(session.lastActivity.get(a.id)) >= session.data.settings.dormantDays * 24;
  const age = job => {
    if (!job.openedAt) return "—";
    const end = job.closedAt ? Date.parse(job.closedAt) : Date.now();
    return Math.max(0, Math.floor((end - Date.parse(job.openedAt)) / 86400000)) + "d";
  };
  const duration = hours => {
    if (hours <= 0) return "0h";
    if (hours < 1) return Math.ceil(hours * 60) + "m";
    return hours >= 48 ? Math.floor(hours / 24) + "d " + Math.floor(hours % 24) + "h" : Math.floor(hours) + "h";
  };
  const firstSubmission = job => !job.openedAt ? "—" : job.firstSubmissionAt ?
    duration((Date.parse(job.firstSubmissionAt) - Date.parse(job.openedAt)) / 3600000) :
    activeJob(job) ? badge("Waiting", lateSubmission(job) ? "red" : "gold") : "—";
  const lateSubmission = job => activeJob(job) && job.openedAt && !job.firstSubmissionAt &&
    since(job.openedAt) >= session.data.settings.submissionHours;
  const lateFeedback = job => job.pendingSince && since(job.pendingSince) >= session.data.settings.feedbackHours;
  const cleanFilters = () => ({ period: "", owner: "", account: "", status: "" });
  let session = null;

  const accountName = id => session.accounts.get(id)?.name || "Unlinked";
  const ownerName = id => session.owners.get(id) || (id ? "Assigned" : "Unassigned");
  const byAccount = id => row => row.accountId === id;
  const nextTask = id => session.nextTasks.get(id);
  const accountLink = id => session.accounts.has(id) ? link("account", accountName(id), id) : esc(accountName(id));
  const jobLink = job => `${link("job", job.title || job.reference || "Untitled requirement", job.id)}
    ${muted([job.reference, accountName(job.accountId)].filter(Boolean).join(" · "))}`;
  const issue = job => job.issue ? `<small class="bd-issue">${esc(job.issue)}</small>` : "";

  function indexSnapshot(data) {
    const s = session;
    s.data = data;
    if (s.filters.status && ["bd-delivery", "bd-requirements"].includes(s.section) &&
      !data.requirements.some(job => job.status === s.filters.status)) s.filters.status = "";
    s.accounts = new Map(data.accounts.map(a => [a.id, a]));
    s.owners = new Map(data.users.map(u => [u.id, u.name]));
    s.jobs = new Map(data.requirements.map(job => [job.id, job]));
    s.nextTasks = new Map();
    s.lastActivity = new Map(data.accounts.map(a => [a.id, a.updatedAt || a.createdAt]));
    for (const task of data.tasks) {
      if (task.completedAt) continue;
      const next = s.nextTasks.get(task.accountId);
      if (!next || task.dueDate < next.dueDate) s.nextTasks.set(task.accountId, task);
    }
    for (const agreement of data.agreements || []) {
      if ((s.lastActivity.get(agreement.accountId) || "") < agreement.updatedAt) s.lastActivity.set(agreement.accountId, agreement.updatedAt);
    }
    for (const job of data.requirements) {
      for (const date of [job.createdAt, job.openedAt, job.lastSubmissionAt, job.closedAt]) {
        if (date && (!s.lastActivity.get(job.accountId) || Date.parse(date) > Date.parse(s.lastActivity.get(job.accountId)))) s.lastActivity.set(job.accountId, date);
      }
    }
  }

  function selectRows() {
    const { section, data, accounts, filters: f } = session;
    const jobsPage = ["bd-requirements", "bd-delivery"].includes(section);
    const tasksPage = section === "bd-tasks";
    const match = a => (!f.owner || (a?.ownerId || "none") === f.owner) && (!f.account || a?.id === f.account)
      && (tasksPage || jobsPage || !f.status || a?.stage === f.status);
    const visible = a => match(accounts.get(a.accountId));
    const own = data.accounts.filter(match);
    const tasks = data.tasks.filter(t => visible(t) && inPeriod(t.dueDate, f.period) &&
      (!tasksPage || !f.status || (f.status === "Open" ? !t.completedAt : taskStatus(t) === f.status)))
      .sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt) || a.dueDate.localeCompare(b.dueDate));
    const jobs = data.requirements.filter(job => visible(job) && inPeriod(job.openedAt || job.createdAt, f.period)
      && (!jobsPage || !f.status || job.status === f.status));
    const renewals = data.renewals.filter(row => visible(row) &&
      (!jobsPage || !f.status || session.jobs.get(row.jobId)?.status === f.status) && inPeriod(row.endDate, f.period) &&
      row.endDate >= day(Date.now()) && row.endDate <= daysFrom(Date.now(), data.settings.renewalDays));
    return {
      accounts: own.filter(a => inPeriod(session.lastActivity.get(a.id), f.period)),
      prospects: own.filter(a => !a.clientId && !["Lost", "Dormant"].includes(a.stage) && inPeriod(a.createdAt, f.period)),
      onboarded: own.filter(a => a.clientId && inPeriod(a.onboardedAt, f.period)),
      agreements: (data.agreements || []).filter(item => visible(item) &&
        inPeriod(["Submitted", "Awaiting signature"].includes(item.state) ? item.updatedAt : item.expiryDate, f.period)),
      tasks, jobs, renewals
    };
  }

  function filterBar() {
    const { section, data, filters } = session;
    const jobs = ["bd-requirements", "bd-delivery"].includes(section);
    const tasks = section === "bd-tasks";
    const statuses = jobs ? [...new Set(data.requirements.map(job => job.status))].sort().map(st => [st, pretty(st)])
      : tasks ? ["Open", "Overdue", "Due today", "Upcoming", "Completed"] : data.stages;
    const field = (key, label, opts) => `<label>${label}<select data-filter="${key}">${options(opts, filters[key])}</select></label>`;
    const owners = [...session.owners].sort((a, b) => a[1].localeCompare(b[1]));
    const names = data.accounts.map(a => [a.id, a.name]).sort((a, b) => a[1].localeCompare(b[1]));
    return `<div class="bd-filters" role="group" aria-label="Filter this view">
      ${field("period", tasks ? "Due date" : jobs ? "Opened or drafted" : section === "bd" ? "Period" : "Latest activity", periods)}
      ${field("owner", "Account owner", [["", "Whole team"], ...owners, ["none", "Unassigned"]])}
      ${field("account", "Account", [["", "All accounts"], ...names])}
      ${field("status", "Status", [["", "All statuses"], ...statuses])}
      ${button("clear", "Reset", "", "", "bd-link")}
    </div>`;
  }

  function controls() {
    const { section, data } = session;
    const needAccount = !data.accounts.length;
    const addAccount = button("newAccount", "New prospect", "plus", "", "bd-primary");
    const addTask = button("task", "Add task", "plus", "", section === "bd-tasks" ? "bd-primary" : "");
    const actions = {
      bd: (needAccount ? "" : addTask) + addAccount,
      "bd-clients": addAccount,
      "bd-pipeline": (session.filters.status ? "" :
        iconButton("scrollLeft", "Previous stage", "left") + iconButton("scrollRight", "Next stage", "right")) + addAccount,
      "bd-tasks": needAccount ? addAccount : (session.assist?.notesButton() || "") + button("meeting", "Schedule meeting", "calendar") + addTask,
      "bd-requirements": button("draft", "New JD draft", "plus", "", "bd-primary"),
      "bd-delivery": button("feedback", "Log feedback", "feedback", "", "bd-primary")
    };
    const labels = {
      bd: ["Daily overview", new Intl.DateTimeFormat("en-IN", { timeZone: ist, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(Date.now()) + " · IST"],
      "bd-clients": ["Accounts & contacts", "Select a company to see decision makers, tasks and activity."],
      "bd-pipeline": ["Account stages", "Drag a card to another stage or use Move on the card."],
      "bd-tasks": ["Follow-ups & meetings", "Due dates follow India time. Meetings are recorded internally."],
      "bd-requirements": ["Requirement tracker", "Track incoming requests and send JD drafts for management approval."],
      "bd-delivery": ["Recruitment progress", "Read-only ATS totals by requirement. Log client feedback here."]
    }[section];
    return `<section class="bd-panel">
      <header class="bd-head"><div><h2>${esc(labels[0])}</h2>${muted(labels[1])}</div>
        <div class="bd-actions">${iconButton("refresh", "Refresh data", "refresh")}
          ${button("alerts", "Alerts", "bell")}${actions[section]}</div></header>
      ${filterBar()}
    </section>`;
  }

  const noRows = (message, detail = "") => empty(message, detail, Object.values(session.filters).some(Boolean)
    ? link("clear", "Reset filters") : "");
  function accountTable(accounts) {
    return table("Accounts", ["Account", "Stage", "Owner", "Primary contact", "Next step", "Last activity", "Actions"],
      accounts.map(a => {
        const person = a.contacts.find(c => c.decisionMaker) || a.contacts[0];
        const task = nextTask(a.id);
        return [
          accountLink(a.id) + muted([a.industry, a.location].filter(Boolean).join(" · ")),
          stageTag(a.stage),
          esc(ownerName(a.ownerId)),
          person ? esc(person.name) + muted(person.title || person.email || person.phone) : link("contact", "Add contact", a.id),
          task ? link("taskDetail", task.title, task.id) + muted(dateText(task.dueDate)) : esc(a.nextAction || "—"),
          dateText(session.lastActivity.get(a.id)),
          button("edit", a.ownerId || !session.data.canAssign ? "Edit" : "Assign", "edit", a.id)
        ];
      }), noRows("No accounts in this view", "Add a prospect or broaden your filters."));
  }

  function tasksTable(tasks) {
    return table("Tasks", ["Task", "Account", "Owner", "Due", "Status", "Actions"],
      tasks.map(t => [link("taskDetail", t.title, t.id) + muted(t.kind), accountLink(t.accountId),
        esc(ownerName(session.accounts.get(t.accountId)?.ownerId)), dateText(t.dueDate), taskTag(t),
        t.completedAt ? muted(when(t.completedAt)) : button("complete", "Complete", "check", t.id)]),
      noRows("No tasks in this view", "Add a follow-up or schedule a meeting from an account."));
  }

  function jobTable(jobs, delivery = false) {
    const columns = delivery ? ["Requirement", "Status", "Age", "Open seats", "Submitted", "Interviews", "Offers", "Joins", "First submission", "Feedback"] :
      ["Requirement", "Source", "Owner", "Status", "Openings", "Opened or drafted", "Age", "First submission", "Feedback"];
    return table("Requirements", columns, jobs.map(job => {
      const feedback = !job.accountId || job.status === "UNLINKED" ? "—" : (job.pendingSince ?
        badge(duration(since(job.pendingSince)) + " pending", lateFeedback(job) ? "red" : "gold") + "<br>" : "") +
        link("feedback", "Log feedback", job.id);
      const name = jobLink(job) + issue(job);
      return delivery ? [name, statusTag(job.status), age(job), openSeats(job), job.submissions, job.interviews,
        job.offers, job.joins, firstSubmission(job), feedback] :
        [name, esc(job.source), esc(ownerName(session.accounts.get(job.accountId)?.ownerId)), statusTag(job.status),
          job.openings, dateText(job.openedAt || job.createdAt), age(job), firstSubmission(job), feedback];
    }), noRows("No requirements in this view", "Approved jobs and incoming requests will appear here."));
  }

  function renewalTable(rows) {
    return table("Upcoming renewals", ["Account", "Requirement", "End date", "Contracts", "Action"],
      rows.map(r => [accountLink(r.accountId), session.jobs.has(r.jobId) ? jobLink(session.jobs.get(r.jobId)) : "—",
        dateText(r.endDate), r.count, button("task", "Add task", "plus", r.accountId)]), noRows("No renewals due soon"));
  }

  function agreementTable(rows) {
    const tone = { Expired: "red", Expiring: "gold", Active: "teal", Scheduled: "blue", Terminated: "slate", Declined: "slate" };
    return table("Client agreements", ["Agreement", "Status", "Expiry", "Terms", "Documents", "Action"], rows.map(a => [
      `<strong>${esc(a.title)}</strong>${muted(a.kind + " · " + accountName(a.accountId))}`,
      badge(a.state, tone[a.state] || "violet"), dateText(a.expiryDate),
      esc([a.engagementModel, a.paymentTerms].filter(Boolean).join(" · ") || "—"),
      esc(a.documents.length), link("agreements", "View agreements", a.accountId)
    ]), noRows("No agreements in this list"));
  }

  const listRenderers = { agreements: agreementTable, accounts: accountTable, tasks: tasksTable, jobs: jobTable, delivery: rows => jobTable(rows, true), renewals: renewalTable };
  function drill(title, type, rows) {
    const key = session.details.length;
    session.details.push({ title, type, rows });
    return action("detail", key);
  }

  function metric(title, glyph, tone, type, rows, count = rows.length) {
    return `<button type="button" class="bd-metric bd-${tone}" ${drill(title, type, rows)}>
      <span>${icon(glyph)}<strong>${count}</strong>${icon("arrow")}</span>${esc(title)}</button>`;
  }
  const metrics = (...items) => `<div class="bd-metrics">${items.join("")}</div>`;

  function deliveryMetrics(jobs) {
    return metrics(
      metric("Open positions", "role", "gold", "delivery", jobs.filter(openSeats), jobs.reduce((n, job) => n + openSeats(job), 0)),
      ...[["submissions", "note", "blue"], ["interviews", "calendar", "violet"], ["offers", "flag", "gold"], ["joins", "people", "teal"]]
        .map(([field, glyph, tone]) => metric(pretty(field), glyph, tone, "delivery", jobs.filter(job => job[field]), sum(jobs, field))),
      metric("Pending feedback", "feedback", "red", "delivery", jobs.filter(j => j.pendingSince))
    );
  }

  function taskMetrics(tasks) {
    return metrics(
      ...[["Overdue", "red"], ["Due today", "gold"], ["Upcoming", "blue"], ["Completed", "teal"]].map(([title, tone]) =>
        metric(title, title === "Completed" ? "check" : "clock", tone, "tasks", tasks.filter(t => taskStatus(t) === title)))
    );
  }

  function jobMetrics(jobs) {
    return metrics(metric("Requirements", "role", "blue", "jobs", jobs),
      metric("Awaiting approval", "note", "gold", "jobs", jobs.filter(j => j.status === "DRAFT")),
      metric("Active", "flag", "teal", "jobs", jobs.filter(activeJob)),
      metric("Missing information", "bell", "red", "jobs", jobs.filter(j => j.issue || j.status === "UNLINKED")));
  }

  function daily({ accounts, tasks, jobs, renewals, agreements }) {
    const settings = session.data.settings;
    const stale = accounts.filter(a => a.clientId && a.stage !== "Lost" && dormant(a));
    const queues = [
      ["Overdue follow-ups & tasks", "clock", "red", "tasks", tasks.filter(t => taskStatus(t) === "Overdue")],
      ["Due today", "calendar", "gold", "tasks", tasks.filter(t => taskStatus(t) === "Due today")],
      ["Missing requirement details", "note", "gold", "jobs", jobs.filter(j => j.issue || j.status === "UNLINKED")],
      [`No first submission · ${settings.submissionHours}h+`, "role", "red", "delivery", jobs.filter(lateSubmission)],
      [`Feedback overdue · ${settings.feedbackHours}h+`, "feedback", "red", "delivery", jobs.filter(lateFeedback)],
      ["Awaiting signature or registration", "note", "violet", "agreements",
        agreements.filter(a => a.state === "Awaiting signature" || a.state === "Submitted")],
      [`Agreements expiring · next ${settings.renewalDays} days`, "bell", "gold", "agreements", agreements.filter(a => a.state === "Expiring")],
      ["Expired agreements", "clock", "red", "agreements", agreements.filter(a => a.state === "Expired")],
      [`Deployments ending · next ${settings.renewalDays} days`, "flag", "blue", "renewals", renewals],
      [`Dormant clients · marked or ${settings.dormantDays}d idle`, "company", "slate", "accounts", stale]
    ];
    return panel("Daily action centre", `<div class="bd-queue">${queues.map(([label, glyph, tone, type, rows]) =>
      `<button type="button" ${drill(label, type, rows)} class="bd-${tone}">${icon(glyph)}<span>${esc(label)}</span>
        ${badge(type === "renewals" ? sum(rows, "count") : rows.length, rows.length ? tone : "slate")}${icon("right")}</button>`).join("")}</div>`,
      link("navigate", "All tasks", "bd-tasks"));
  }

  function dashboard(rows) {
    const { accounts, tasks, jobs, prospects, onboarded } = rows;
    const stages = session.data.stages.map(stage => accounts.filter(a => a.stage === stage));
    const max = Math.max(...stages.map(items => items.length), 1);
    const pipeline = panel("Pipeline by stage", `<div class="bd-funnel">${stages.map((items, i) =>
      `<button type="button" class="bd-${tones[i]}" ${drill(session.data.stages[i], "accounts", items)}>
        <span>${esc(session.data.stages[i])}</span><span class="bd-track"><i style="width:${100 * items.length / max}%"></i></span>
        <strong>${items.length}</strong></button>`).join("")}</div>`, link("navigate", "Open board", "bd-pipeline"));
    const summary = metrics(
      metric("Active prospects", "flag", "blue", "accounts", prospects),
      metric("Active clients", "people", "teal", "accounts", accounts.filter(a => a.clientId && a.stage !== "Lost" && !dormant(a))),
      metric("Meetings", "calendar", "violet", "tasks", tasks.filter(t => t.kind === "Meeting")),
      metric("Clients onboarded", "company", "teal", "accounts", onboarded),
      metric("Requirements", "role", "gold", "jobs", jobs),
      metric("Active requirements", "flag", "blue", "jobs", jobs.filter(activeJob)),
      metric("Awaiting approval", "note", "gold", "jobs", jobs.filter(j => j.status === "DRAFT")),
      metric("Business generated", "chart", "teal", "accounts", accounts.filter(a => a.stage === "Business generated"))
    );
    const help = muted(`Active clients exclude lost and dormant accounts, including accounts with no activity for ${session.data.settings.dormantDays}+ days.` +
      (session.filters.period ? " The period applies to prospect creation, client onboarding, latest account activity, task and renewal due dates, requirement opening or draft dates, and agreement expiry or pending update dates." : ""));
    const progress = window.AgodlyBDPerformance?.overview(session.data);
    const overview = `<div class="bd-management">
      <button type="button" ${action("navigate", "bd-performance")}>
        ${icon("flag")}<span>Target achievement ${muted([session.data.canAssign ? "Team" : "Personal", progress?.detail || "View this month"].join(" · "))}</span>
        <strong>${esc(progress?.value || "—")}</strong>${icon("right")}</button>
      <button type="button" ${action("navigate", "bd-analytics")}>
        ${icon("chart")}<span>Business analytics ${muted("Compare acquisition, hiring demand and fulfilment")}</span>${icon("right")}</button>
    </div>`;
    return `${overview}${summary}${help}${globalThis.AgodlyBDInsights?.overview(rows, session.data, drill) || ""}<div class="bd-split">${daily(rows)}${pipeline}</div>
      ${panel("Delivery", deliveryMetrics(jobs), link("navigate", "View delivery", "bd-delivery"))}`;
  }

  function board(accounts) {
    const { stages } = session.data;
    const lane = (stage, i) => {
      if (session.filters.status && session.filters.status !== stage) return "";
      const items = accounts.filter(a => a.stage === stage);
      return `<section class="bd-lane bd-${tones[i]}" data-lane="${esc(stage)}">
        <header class="bd-head"><h3>${esc(stage)}</h3>${badge(items.length, tones[i])}</header>
        ${items.map(a => {
          const task = nextTask(a.id);
          return `<article draggable="true" data-card="${esc(a.id)}" class="bd-card">
            ${accountLink(a.id)}${muted([ownerName(a.ownerId), a.industry].filter(Boolean).join(" · "))}
            <p>${esc(a.stage === "Lost" ? a.lostReason : a.nextAction || task?.title || "No next step set")}</p>
            ${task ? `<div class="bd-actions">${taskTag(task)}${muted(dateText(task.dueDate))}</div>` : ""}
            ${a.expectedClose ? muted("Expected close · " + dateText(a.expectedClose)) : ""}
            <div class="bd-head">${button("move", "Move", "right", a.id)}${link("task", "Add task", a.id)}</div></article>`;
        }).join("") || `<div class="bd-drop">Drop account here</div>`}
      </section>`;
    };
    return `<div class="bd-board" role="region" aria-label="Account pipeline" tabindex="0">${stages.map(lane).join("")}</div>`;
  }

  function render() {
    const s = session;
    const rows = selectRows();
    const left = s.view.querySelector(".bd-board")?.scrollLeft || 0;
    const screens = {
      bd: () => dashboard(rows),
      "bd-pipeline": () => board(rows.accounts),
      "bd-clients": () => panel(`Accounts (${rows.accounts.length})`, accountTable(rows.accounts)),
      "bd-tasks": () => taskMetrics(rows.tasks) + panel("Task list", tasksTable(rows.tasks)),
      "bd-requirements": () => jobMetrics(rows.jobs) + panel("Requirements", jobTable(rows.jobs)),
      "bd-delivery": () => deliveryMetrics(rows.jobs) + (globalThis.AgodlyBDInsights?.delivery(rows.jobs, s.data, drill) || "") + panel("Delivery by requirement", jobTable(rows.jobs, true), "",
        "Age runs from opening to closure or today. First submission is the elapsed time from opening. Open seats exclude joins.") +
        panel("Upcoming renewals", renewalTable(rows.renewals), "", `Contracts ending in the next ${s.data.settings.renewalDays} days.`)
    };
    s.details = [];
    s.view.innerHTML = controls() + screens[s.section]();
    if (left) s.view.querySelector(".bd-board").scrollLeft = left;
  }

  function dialog(title, content, wide = false) {
    const s = session;
    const modal = document.createElement("dialog");
    modal.className = "bd-dialog" + (wide ? " bd-wide" : "");
    modal.setAttribute("aria-label", title);
    modal.innerHTML = `<header class="bd-head"><h2>${esc(title)}</h2>${iconButton("close", "Close", "close")}</header>
      <div class="bd-stack">${content}<div class="bd-error" data-message role="alert" hidden></div></div>`;
    modal.addEventListener("cancel", event => { if (s.saving) event.preventDefault(); });
    modal.addEventListener("close", () => modal.remove(), { once: true });
    s.shell.append(modal);
    modal.showModal();
    return modal;
  }

  function closeAll() {
    [...session.shell.querySelectorAll("dialog[open]")].reverse().forEach(d => d.close());
  }

  const facts = entries => `<dl class="bd-facts">${entries.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value || (value === 0 ? 0 : "—"))}</dd></div>`).join("")}</dl>`;

  function timeline(events) {
    if (!events.length) return empty("No activity recorded");
    return `<ol class="bd-timeline">${events.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map(e => `<li>
      <strong>${esc([e.kind, e.outcome].filter(Boolean).join(" · "))}</strong>
      ${muted([when(e.createdAt), e.actorName].filter(Boolean).join(" · "))}
      <p>${esc(e.text)}</p></li>`).join("")}</ol>`;
  }

  function accountDetail(a) {
    const { data } = session;
    const tasks = data.tasks.filter(byAccount(a.id));
    const jobs = data.requirements.filter(byAccount(a.id));
    const placements = data.placements?.find(byAccount(a.id));
    const contracts = data.renewals.filter(byAccount(a.id));
    const agreements = (data.agreements || []).filter(byAccount(a.id));
    const contribution = data.canConfigure && a.clientId && session.clientContribution?.(a.clientId);
    const revisions = agreements.flatMap(item => [...item.history, item].map(version => ({
      kind: version.kind, actorName: version.updatedBy, createdAt: version.updatedAt,
      text: [version.title, version.status, "Version " + version.version].join(" · ")
    })));
    const people = a.contacts.map(c => `<div class="bd-contact">
      <div><strong>${esc(c.name)}</strong> ${c.decisionMaker ? badge("Decision maker", "teal") : ""}
      ${muted([c.title, c.email, c.phone].filter(Boolean).join(" · "))}</div>
      ${button("contact", "Edit", "edit", c.id)}</div>`).join("");
    const modal = dialog(a.name, `<div class="bd-head"><div class="bd-actions">${stageTag(a.stage)}
      ${badge(a.clientId ? "ATS client" : "Prospect", a.clientId ? "teal" : "slate")}</div>
      <div class="bd-actions">${button("move", "Move", "right", a.id)}${button("edit", "Edit account", "edit", a.id)}</div></div>
      ${facts([["Account owner", ownerName(a.ownerId)], ["Industry", a.industry], ["Location", a.location],
        ["Website", a.website], ["Expected close", dateText(a.expectedClose)],
        [a.stage === "Lost" ? "Reason lost" : "Next step", a.stage === "Lost" ? a.lostReason : a.nextAction]])}
      <div class="bd-actions">${button("task", "Add task", "plus", a.id, "bd-primary")}
        ${button("meeting", "Schedule meeting", "calendar", a.id)}${button("note", "Add note", "note", a.id)}
        ${a.clientId ? button("draft", "New JD draft", "role", a.id) : ""}</div>
      ${session.assist?.accountButtons(a) || ""}
      ${globalThis.AgodlyBDInsights?.account(a, jobs, data.settings) || ""}
      ${contribution ? panel("Client contribution", facts([["Recognised revenue", contribution.revenue],
        ["Company revenue share", contribution.share], ["Gross margin", contribution.margin]]),
        link("navigateRevenue", "Open Revenue", a.clientId), contribution.label + " · CEO and MD only") : ""}
      ${panel("Contacts", people || muted("No contacts added."), link("contact", "Add contact", a.id))}
      ${panel("Agreements & documents", agreements.length ? agreementTable(agreements) : muted("No agreements or vendor registrations recorded."),
        link("agreements", agreements.length ? "Manage" : "Add agreement", a.id))}
      ${panel("Tasks & meetings", tasks.length ? tasksTable(tasks) : muted("No tasks scheduled."))}
      ${panel("Requirements", jobs.length ? jobTable(jobs) : muted(a.clientId ? "No requirements yet." : "Onboard this account to create a JD draft."))}
      ${placements ? panel("Placement history", facts([["Active contracts", placements.activeContracts],
        ["Closed contracts", placements.closedContracts], ["FTE placements", placements.fte]]) +
        (contracts.length ? renewalTable(contracts) : ""), "", "Recorded placements across all periods. Upcoming end dates are shown when available.") : ""}
      ${panel("Activity timeline", timeline([...data.events.filter(byAccount(a.id)), ...revisions]))}`, true);
    modal.dataset.account = a.id;
  }

  function jobDetail(job) {
    dialog(job.title || job.reference || "Requirement", `<div class="bd-head"><div>${accountLink(job.accountId)}
      ${muted([job.reference, job.source].filter(Boolean).join(" · "))}</div>${statusTag(job.status)}</div>
      ${issue(job)}
      ${facts([["Openings", job.openings], ["Open positions", openSeats(job)], ["Age", age(job)],
        ["Opened", dateText(job.openedAt)], ["First submission", when(job.firstSubmissionAt)], ["Last submission", when(job.lastSubmissionAt)],
        ["Submissions", job.submissions], ["Interviews", job.interviews], ["Offers", job.offers], ["Joins", job.joins],
        ["Feedback pending since", when(job.pendingSince)], ["Closed", dateText(job.closedAt)]])}
      <div>Time to first submission · ${firstSubmission(job)}</div>
      ${job.accountId && job.status !== "UNLINKED" ? `<div class="bd-actions">${button("feedback", "Log feedback", "feedback", job.id, "bd-primary")}
        ${button("task", "Add task", "plus", job.accountId)}</div>` : ""}
      ${session.assist?.poolButton(job) || ""}
      ${panel("Feedback & activity", timeline(session.data.events.filter(e => e.jobId === job.id)))}`);
  }

  function taskDetail(task) {
    dialog(task.title, `<div class="bd-head">${accountLink(task.accountId)}${taskTag(task)}</div>
      ${facts([["Type", task.kind], ["Due date", dateText(task.dueDate)], ["Completed", when(task.completedAt)]])}
      <p class="bd-notes">${esc(task.notes)}</p>
      <div class="bd-actions">${task.completedAt ? "" : button("complete", "Complete", "check", task.id, "bd-primary")}
        ${button("task", "Add follow-up", "plus", task.accountId)}${task.kind === "Meeting" ? session.assist?.notesButton(task.accountId) || "" : ""}</div>`);
  }

  function field(name, label, value = "", config = {}) {
    const { type = "text", list, required, full, max = 160, hint = "", rows, extra = "" } = config;
    const attrs = `name="${name}" ${required ? "required" : ""} ${extra}`;
    const control = list ? `<select ${attrs}>${options(list, value)}</select>` :
      rows ? `<textarea ${attrs} maxlength="${max}" rows="${rows}" placeholder="${esc(hint)}">${esc(value)}</textarea>` :
        `<input ${attrs} type="${type}" value="${esc(value)}" maxlength="${max}" placeholder="${esc(hint)}">`;
    return `<label class="${full ? "bd-full" : ""}"><span>${esc(label)}${required ? ' <em>*</em>' : ""}</span>${control}</label>`;
  }

  function form(title, actionName, fields, submit, ids = {}) {
    const modal = dialog(title, `<form class="bd-form">
      ${fields}
      <footer class="bd-full bd-actions">${button("close", "Cancel")}
        <button class="bd-button bd-primary" type="submit">${esc(submit)}</button></footer>
    </form>`);
    modal.querySelector("form").addEventListener("submit", event => {
      event.preventDefault();
      const target = event.currentTarget;
      const values = Object.fromEntries([...new FormData(target)].map(([name, value]) => [name, value.trim()]));
      for (const el of target.querySelectorAll("[required]")) {
        if (!el.disabled && !values[el.name]) {
          el.focus();
          return reportError("Please complete the required fields.");
        }
      }
      if (actionName === "contact") values.decisionMaker = !!values.decisionMaker;
      if (actionName === "draft") {
        values.requiredSkills = values.requiredSkills.split(",").map(skill => skill.trim()).filter(Boolean);
        if (values.requiredSkills.length > 30 || values.requiredSkills.some(skill => skill.length > 80)) {
          return reportError("Enter up to 30 skills, each no longer than 80 characters.");
        }
        values.openings = Number(values.openings);
        for (const key of ["minExperience", "maxExperience"]) {
          if (values[key]) values[key] = Number(values[key]);
          else delete values[key];
        }
      }
      if (actionName === "settings") for (const key in values) values[key] = Number(values[key]);
      save({ action: actionName, ...ids, ...values });
    });
    return modal;
  }

  function accountForm(a, moveOnly = false, destination) {
    const { data, user } = session;
    const currentStage = destination || a?.stage || data.stages[0];
    const owner = a ? a.ownerId : user.id;
    const owners = data.users.map(u => [u.id, u.name]);
    if (a && data.canConfigure) owners.unshift(["", "Unassigned"]);
    if (owner && !session.owners.has(owner)) owners.unshift([owner, "Current owner"]);
    const fields = `${a ? `<div class="bd-full"><strong>${esc(a.name)}</strong> · ${esc(a.stage)}</div>` :
        field("name", "Company name", "", { required: true, full: true })}
      ${field("stage", "Stage", currentStage, { required: true, list: data.stages, full: moveOnly || !data.canAssign })}
      ${!moveOnly && data.canAssign ? field("ownerId", "Account owner", owner, {
        list: owners }) : ""}
      <div class="bd-full" data-lost>${field("lostReason", "Why was this opportunity lost?", a?.lostReason, { required: true, rows: 2, max: 500 })}</div>
      <small class="bd-full" data-onboard>Saving this stage will link the account to the ATS as a client.</small>
      ${moveOnly ? "" : [
        field("industry", "Industry", a?.industry),
        field("location", "Location", a?.location),
        field("website", "Website", a?.website, { max: 500, hint: "https://example.com" }),
        field("expectedClose", "Expected close", a?.expectedClose, { type: "date" }),
        field("nextAction", "Next step", a?.nextAction, { rows: 2, full: true, max: 500 })
      ].join("")}`;
    const modal = form(moveOnly ? "Move account" : a ? "Edit account" : "New prospect", a ? "updateAccount" : "createAccount",
      fields, moveOnly ? "Move account" : a ? "Save changes" : "Create account", a ? { accountId: a.id } : {});
    const stage = modal.querySelector('[name="stage"]');
    function toggleFields() {
      const lost = modal.querySelector("[data-lost]");
      lost.hidden = lost.querySelector("textarea").disabled = stage.value !== "Lost";
      modal.querySelector("[data-onboard]").hidden = !!a?.clientId || !stagesWithClient.includes(stage.value);
    }
    stage.addEventListener("change", toggleFields);
    toggleFields();
  }

  function contactForm(key, container) {
    const a = session.accounts.get(container?.dataset.account || key);
    const c = a.contacts.find(item => item.id === key);
    form(c ? "Edit contact" : "Add contact", "contact", `<strong class="bd-full">${esc(a.name)}</strong>
      ${field("name", "Full name", c?.name, { required: true })}
      ${field("title", "Job title", c?.title)}
      ${field("email", "Email", c?.email, { type: "email", max: 254 })}
      ${field("phone", "Phone", c?.phone, { type: "tel", max: 50 })}
      <label class="bd-check bd-full"><input type="checkbox" name="decisionMaker" ${c?.decisionMaker ? "checked" : ""}>Decision maker</label>`,
      "Save contact", { accountId: a.id, ...(c ? { contactId: c.id } : {}) });
  }

  const accountField = (accounts, id) => field("accountId", "Account", id || session.filters.account,
    { list: [["", "Choose an account"], ...accounts.map(a => [a.id, a.name])], full: true, required: true });

  function taskForm(accountId, kind, title = "") {
    form(kind === "Meeting" ? "Schedule meeting" : "Add task", "task", `${accountField(session.data.accounts, accountId)}
      ${field("kind", "Type", kind, { required: true, list: kinds })}
      ${field("dueDate", "Due date (IST)", day(Date.now()), { required: true, type: "date" })}
      ${field("title", "Title", title, { required: true, full: true })}
      ${field("notes", "Notes", "", { full: true, max: 4000, rows: 4, hint: "Include meeting time, location or follow-up details." })}
      <small class="bd-full">This creates an internal reminder. No invitations or emails are sent.</small>`, "Save task");
  }

  function draftForm(accountId) {
    const clients = session.data.accounts.filter(a => a.clientId);
    if (!clients.length) return dialog("New JD draft", empty("No linked clients yet",
      "Move an account to Client onboarded before adding a draft.", link("navigate", "Open pipeline", "bd-pipeline")));
    const modal = form("New JD draft", "draft", `<small class="bd-full">Management reviews this draft before recruitment begins.</small>
      ${accountField(clients, accountId)}
      ${field("jdText", "Job description", "", { required: true, full: true, rows: 6, max: 30000, hint: "Paste the client’s JD here, then review the details below." })}
      ${session.assist?.jobButton() || ""}
      ${field("title", "Job title", "", { required: true, max: 140, full: true })}
      ${field("jobType", "Hiring type", "", { required: true, list: [["", "Select type"], "C2C", "C2H", "FTE"] })}
      ${field("openings", "Openings", 1, { type: "number", required: true, extra: 'min="1" max="10000"' })}
      ${field("location", "Location", "", { required: true })}
      ${field("workMode", "Work mode", "", { required: true, list: [["", "Select mode"], ["REMOTE", "Remote"], ["ONSITE", "On-site"], ["HYBRID", "Hybrid"]] })}
      ${field("requiredSkills", "Required skills", "", { full: true, max: 2450, hint: "Separate skills with commas" })}
      ${field("minExperience", "Minimum years", "", { type: "number", extra: 'min="0" max="80" step="0.1"' })}
      ${field("maxExperience", "Maximum years", "", { type: "number", extra: 'min="0" max="80" step="0.1"' })}
      ${field("workingHours", "Shift / working hours", "", { full: true, max: 120 })}`, "Submit for approval");
    session.assist?.bindJob(modal);
  }

  function feedbackForm(jobId) {
    const jobs = session.data.requirements.filter(j => j.accountId && j.status !== "UNLINKED" && (!jobId || j.id === jobId));
    if (!jobs.length) return dialog("Log feedback", empty("No linked requirements available"));
    form("Log client feedback", "feedback", `${field("jobId", "Requirement", jobId, {
      required: true, full: true, list: [["", "Choose a requirement"], ...jobs.map(j => [j.id, [accountName(j.accountId), j.reference, j.title].filter(Boolean).join(" · ")])]
    })}
      ${field("outcome", "Outcome", "", { required: true, full: true, list: [["", "Select outcome"], "Pending", "Interview", "Selected", "Rejected", "On hold", "Other"] })}
      ${field("text", "Feedback", "", { rows: 5, max: 4000, full: true, required: true })}
      <small class="bd-full">Record requirement-level feedback only. Omit candidate names and personal details. This does not change ATS stages.</small>`,
      "Save feedback");
  }

  function alertsForm() {
    const { settings, canConfigure } = session.data;
    const labels = {
      submissionHours: "First submission (hours)", feedbackHours: "Client feedback (hours)",
      dormantDays: "Client inactivity (days)", renewalDays: "Renewal notice (days)"
    };
    const info = `<small class="bd-full">Alerts appear in the daily action centre. These limits apply to the whole team.</small>`;
    if (!canConfigure) return dialog("Alert settings", info + facts(Object.entries(labels).map(([key, label]) => [label, settings[key]])) +
      muted("Management can change these limits."));
    form("Alert settings", "settings", info + Object.entries(labels).map(([key, label]) => field(key, label, settings[key],
      { required: true, type: "number", extra: `min="1" max="${key.endsWith("Hours") ? 720 : 365}"` })).join(""), "Save limits");
  }

  function onAction(event) {
    const node = event.target.closest("[data-bd]");
    if (!node || session.saving) return;
    const { bd, key } = node.dataset;
    const modal = node.closest("dialog");
    const { accounts, data, jobs, details } = session;
    const task = () => data.tasks.find(t => t.id === key);
    if (bd.startsWith("assist-")) return session.assist?.open(bd.slice(7), key, modal, node);
    switch (bd) {
      case "close": return modal.close();
      case "navigate": return session.navigate(key);
      case "agreements": return session.navigate("bd-agreements", key);
      case "navigateRevenue": return session.navigate("revenue", key);
      case "scrollLeft":
      case "scrollRight": {
        const board = session.view.querySelector(".bd-board");
        const [first, second] = board.children;
        const distance = second ? second.offsetLeft - first.offsetLeft : 0;
        return board.scrollBy({ left: bd === "scrollLeft" ? -distance : distance, behavior: "smooth" });
      }
      case "clear":
        closeAll();
        session.filters = cleanFilters();
        return render();
      case "refresh": return refresh();
      case "alerts": return alertsForm();
      case "detail": {
        const item = details[Number(key)];
        return dialog(item.title, listRenderers[item.type](item.rows), true);
      }
      case "account": return accountDetail(accounts.get(key));
      case "newAccount": return accountForm();
      case "edit": return accountForm(accounts.get(key));
      case "move": return accountForm(accounts.get(key), true);
      case "contact": return contactForm(key, modal);
      case "note": return form("Add note", "note", `<strong class="bd-full">${esc(accountName(key))}</strong>
        ${field("text", "Activity note", "", { required: true, full: true, rows: 5, max: 4000 })}`, "Save note", { accountId: key });
      case "task": return taskForm(key, "Follow-up");
      case "meeting": return taskForm(key, "Meeting");
      case "taskDetail": return taskDetail(task());
      case "complete": return save({ action: "completeTask", accountId: task().accountId, taskId: key });
      case "draft": return draftForm(key);
      case "job": return jobDetail(jobs.get(key));
      case "feedback": return feedbackForm(key);
    }
  }

  function bindBoard(s) {
    let dragging;
    const clearLane = () => s.shell.querySelector(".bd-over")?.classList.remove("bd-over");
    s.shell.addEventListener("dragstart", event => {
      const card = event.target.closest("[data-card]");
      if (!card || s.saving) return;
      dragging = card.dataset.card;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragging);
    });
    s.shell.addEventListener("dragover", event => {
      const lane = event.target.closest("[data-lane]");
      if (!dragging || !lane) return;
      event.preventDefault();
      const board = lane.parentElement;
      const edge = board.getBoundingClientRect();
      if (event.clientX < edge.left + 45) board.scrollLeft -= 25;
      if (event.clientX > edge.right - 45) board.scrollLeft += 25;
      if (!lane.classList.contains("bd-over")) {
        clearLane();
        lane.classList.add("bd-over");
      }
    });
    s.shell.addEventListener("dragend", () => { dragging = null; clearLane(); });
    s.shell.addEventListener("drop", event => {
      const stage = event.target.closest("[data-lane]")?.dataset.lane;
      const a = s.accounts.get(dragging);
      if (!stage || !a) return;
      event.preventDefault();
      clearLane();
      dragging = null;
      if (a.stage === stage) return;
      if (stage === "Lost" || (!a.clientId && stagesWithClient.includes(stage))) return accountForm(a, true, stage);
      save({ action: "updateAccount", accountId: a.id, stage });
    });
  }

  const current = (s, token) => session === s && s.token === token && s.root.contains(s.shell);
  function reportError(message) {
    clearTimeout(session.toast);
    const modal = [...session.shell.querySelectorAll("dialog[open]")].at(-1);
    const box = modal?.querySelector("[data-message]") || session.notice;
    box.className = "bd-error";
    box.hidden = false;
    box.textContent = message;
    box.scrollIntoView({ block: "nearest" });
  }

  async function save(body) {
    const s = session;
    if (s.saving) return;
    if (body.action === "feedback") body.accountId = s.jobs.get(body.jobId).accountId;
    const token = ++s.token;
    const accountId = [...s.shell.querySelectorAll("dialog[open][data-account]")].at(-1)?.dataset.account;
    s.saving = true;
    clearTimeout(s.toast);
    s.shell.setAttribute("aria-busy", "true");
    const submits = s.shell.querySelectorAll('button[type="submit"], button[data-bd="complete"]');
    submits.forEach(b => { b.disabled = true; });
    try {
      const data = await s.request(body);
      if (!current(s, token)) return;
      closeAll();
      indexSnapshot(data);
      render();
      const messages = {
        createAccount: "Account created.", updateAccount: "Account updated.", contact: "Contact saved.",
        note: "Note added.", task: "Task scheduled.", completeTask: "Task completed.",
        feedback: "Feedback recorded.", draft: "Draft submitted for management approval.", settings: "Alert limits saved."
      };
      if (accountId && s.accounts.has(accountId)) accountDetail(s.accounts.get(accountId));
      const notice = s.shell.querySelector("dialog[open] [data-message]") || s.notice;
      if (notice !== s.notice) notice.parentNode.prepend(notice);
      notice.className = "bd-notice";
      notice.hidden = false;
      notice.textContent = messages[body.action];
      s.toast = setTimeout(() => { notice.hidden = true; }, 4000);
    } catch (error) {
      if (current(s, token)) reportError(error.message || "Unable to save. Please try again.");
    } finally {
      if (current(s, token)) {
        s.saving = false;
        s.shell.removeAttribute("aria-busy");
        submits.forEach(b => { b.disabled = false; });
      }
    }
  }

  async function refresh(background = false) {
    const s = session;
    if (s.saving || s.loading || s.shell.querySelector("dialog[open]")) return;
    const token = ++s.token;
    s.loading = true;
    if (!background) s.shell.setAttribute("aria-busy", "true");
    try {
      const data = await s.request();
      if (!current(s, token) || s.shell.querySelector("dialog[open]")) return;
      if (!s.data || !background || JSON.stringify(s.data) !== JSON.stringify(data) || day(s.updated) !== day(Date.now()) || Math.floor(s.updated / 300000) !== Math.floor(Date.now() / 300000)) {
        indexSnapshot(data);
        render();
      }
      s.updated = Date.now();
      s.notice.hidden = true;
    } catch (error) {
      if (!current(s, token)) return;
      if (!s.data) {
        s.view.innerHTML = empty("Could not load business development", error.message, button("refresh", "Try again", "refresh"));
      } else {
        s.notice.className = "bd-error";
        s.notice.hidden = false;
        s.notice.textContent = "Refresh failed. Showing the last available data. " + error.message;
      }
    } finally {
      if (s === session) s.loading = false;
      if (current(s, token)) s.shell.removeAttribute("aria-busy");
    }
  }

  function unmount() {
    if (!session) return;
    clearInterval(session.timer);
    clearTimeout(session.toast);
    closeAll();
    session.shell.remove();
    session = null;
  }

  function mount({ root, section, user, request, navigate, clientContribution }) {
    if (session?.root === root && session.user.id === user.id && session.user.role === user.role && session.section === section && root.contains(session.shell)) {
      // The parent re-renders on sync. Keep active dialogs, filters and keyboard focus.
      Object.assign(session, { user, request, navigate, clientContribution });
      return;
    }
    unmount();
    const shell = document.createElement("div");
    shell.className = "bd-workspace bd-stack";
    shell.innerHTML = `<div role="status" hidden></div><div class="bd-stack">${empty("Loading business development…")}</div>`;
    root.replaceChildren(shell);
    const s = { root, section, user, request, navigate, clientContribution, shell, view: shell.lastElementChild, notice: shell.firstElementChild,
      filters: cleanFilters(), token: 0 };
    session = s;
    s.assist = globalThis.AgodlyBDAssist?.create({
      s, button, field, dialog, badge, muted, esc, accountField, taskForm, kinds, facts, reportError,
      update(data) { indexSnapshot(data); render(); },
      refreshAccount(id) {
        if (session !== s) return;
        const parent = [...s.shell.querySelectorAll("dialog[open][data-account]")].at(-1);
        if (parent?.dataset.account === id) {
          parent.close();
          if (s.accounts.has(id)) accountDetail(s.accounts.get(id));
        }
      },
      active: modal => session === s && s.shell.contains(modal) && modal.open
    });
    shell.addEventListener("click", onAction);
    shell.addEventListener("change", event => {
      const key = event.target.dataset.filter;
      if (!key || s.saving) return;
      s.filters[key] = event.target.value;
      render();
      shell.querySelector(`[data-filter="${key}"]`).focus({ preventScroll: true });
    });
    bindBoard(s);
    s.timer = setInterval(() => {
      if (session === s && !document.hidden && !shell.querySelector("select:focus, .bd-over")) refresh(true);
    }, 60000);
    return refresh();
  }

  window.AgodlyBD = { mount, unmount, reset: unmount };
})();
