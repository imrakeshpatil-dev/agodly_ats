// Evidence cards use only the scoped report rows. No profile lookup or background generation.
(() => {
  "use strict";
  const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const escape = text => String(text ?? "").replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clean = text => String(text || "").trim().replace(/\s+/g, " ");
  const key = text => clean(text).toLowerCase();
  const count = (n, label) => n + " " + label + (n === 1 ? "" : "s");
  const opened = job => Date.parse(job.openedAt || job.createdAt);
  const approved = job => job.countsAsDemand !== false && !["DRAFT", "UNLINKED"].includes(job.status) &&
    (job.status !== "CANCELLED" || job.openedAt) && opened(job) <= Date.now();

  // Keep grouped evidence alongside each finding so the drill-down always matches the number.
  function groups(rows, field) {
    const byValue = new Map();
    for (const row of rows) {
      const name = field(row);
      if (!byValue.has(name)) byValue.set(name, []);
      byValue.get(name).push(row);
    }
    return byValue;
  }

  function skills(jobs) {
    const bySkill = new Map();
    for (const job of jobs) {
      const seen = new Set();
      for (const label of job.skills || job.requiredSkills || []) {
        const id = key(label);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        if (!bySkill.has(id)) bySkill.set(id, { label: clean(label), rows: [] });
        bySkill.get(id).rows.push(job);
      }
    }
    return [...bySkill.values()].sort((a, b) => b.rows.length - a.rows.length || a.label.localeCompare(b.label));
  }

  function riskList(jobs, settings) {
    const now = Date.now();
    const alerts = [];
    for (const job of jobs) {
      if (job.status !== "ACTIVE" || job.closedAt || !approved(job) || !(job.openings > job.joins)) continue;
      const conditions = [];
      const add = (since, limit, label, next) => {
        const elapsed = Math.floor((now - Date.parse(since)) / 3600000);
        if (since && elapsed >= limit) conditions.push({ label, elapsed, limit, next, overdue: elapsed - limit });
      };
      if (!job.firstSubmissionAt && !job.submissions) {
        add(job.openedAt, settings.submissionHours, "No submission", "Check the shortlist with recruiting.");
      }
      add(job.pendingSince, settings.feedbackHours, "Feedback pending", "Follow up on client feedback.");
      if (conditions.length) alerts.push({ job, reasons: conditions.sort((a,b) => b.overdue - a.overdue) });
    }
    return alerts.sort((a,b) => b.reasons[0].overdue - a.reasons[0].overdue);
  }

  const riskLabel = item => item.reasons.map(r => r.label + " · " + r.elapsed + "h").join(" / ");
  const target = (action, id) => `data-bd="${action}" data-key="${escape(id)}"`;
  const tile = (tag, title, detail) => `<span class="bi-tag">${escape(tag)}<span aria-hidden="true">↗</span></span>
    <strong>${escape(title)}</strong><small>${escape(detail)}</small>`;
  const card = (attr, tone, tag, title, detail) => `<button type="button" class="bi-card bd-${tone}" ${attr}>
    ${tile(tag, title, detail)}</button>`;
  const panel = (label, cards, extra = "") => `<section class="bd-panel bi-panel">
    <header class="bd-head"><h2>${escape(label)}</h2>${extra}</header>
    <div class="bi-cards">${cards.join("")}</div></section>`;
  const more = (label, type, rows, drill) => rows.length > 3 ?
    `<button type="button" class="bd-button bd-link" ${drill(label, type, rows)}>View all ${rows.length}</button>` : "";

  function overview(rows, data, drill) {
    const byAccount = groups(rows.jobs.filter(approved), j => j.accountId);
    // Classify against earlier approved demand like Analytics, even if it predates
    // the selected period. Skill counts and dates refer only to the selected roles.
    const first = new Map();
    for (const job of data.requirements) {
      if (!byAccount.has(job.accountId) || !approved(job)) continue;
      const old = first.get(job.accountId);
      if (!old || opened(job) < opened(old) || (opened(job) === opened(old) && job.id.localeCompare(old.id) < 0)) {
        first.set(job.accountId, job);
      }
    }
    const clientRisks = new Set(riskList(rows.jobs, data.settings).map(r => r.job.accountId));
    const prospects = [];
    for (const account of rows.accounts) {
      if (!account.clientId || account.stage === "Lost") continue;
      const jobs = byAccount.get(account.id);
      if (!jobs || !first.has(account.id) || !jobs.some(j => j.id !== first.get(account.id).id)) continue;
      const top = skills(jobs)[0];
      const recurring = top && top.rows.length > 1;
      const latest = jobs.reduce((last, j) => Math.max(last, opened(j)), 0);
      const quiet = (Date.now() - latest) / 86400000 >= data.settings.dormantDays;
      const fact = recurring ? top.label + " in " + top.rows.length + " of " + count(jobs.length, "role") :
        jobs.length === 1 ? "1 additional role" : count(jobs.length, "role");
      const risk = clientRisks.has(account.id);
      const suggestion = risk ? "Resolve delivery delays first." : quiet ? "Check for new hiring plans." : recurring ? "Ask about similar openings." : "Confirm upcoming demand.";
      prospects.push({ account, latest, n: jobs.length, card: card(target("account", account.id), risk || quiet ? "gold" : "teal",
        quiet ? "Revisit demand" : "Repeat demand", account.name, fact + " · Latest " + day.format(latest) + ". " + suggestion) });
    }
    if (!prospects.length) return "";
    prospects.sort((a,b) => b.latest - a.latest || b.n - a.n);
    const title = "Repeat business opportunities";
    return panel(title, prospects.slice(0,3).map(p => p.card), more(title, "accounts", prospects.map(p => p.account), drill));
  }

  function delivery(jobs, data, drill) {
    const list = riskList(jobs, data.settings);
    if (!list.length) return "";
    const accounts = new Map(data.accounts.map(a => [a.id, a.name]));
    const label = "Delivery at risk";
    return panel(label + " · " + count(list.length, "requirement"), list.slice(0,3).map(item => {
      const { job, reasons } = item;
      const title = [accounts.get(job.accountId), job.title || job.reference].filter(Boolean).join(" · ");
      const limits = reasons.map(r => r.limit + "h").join(" / ");
      return card(target("job", job.id), "red", riskLabel(item), title,
        "Alert after " + limits + ". " + reasons[0].next);
    }), more(label, "delivery", list.map(r => r.job), drill));
  }

  function account(a, jobs, settings) {
    const history = jobs.filter(job => job.accountId === a.id && approved(job)).sort((x,y) => opened(y) - opened(x));
    if (!history.length) return "";
    const top = skills(history).slice(0, 3);
    const summary = top.map(s => s.label + " (" + s.rows.length + ")").join(" · ");
    const latest = history[0];
    const cards = [card(target("job", latest.id), "blue", "Latest role · " + day.format(opened(latest)), latest.title || latest.reference,
      summary ? "Most requested skills by role · " + summary : "No required skills recorded.")];
    const [risk] = riskList(history, settings);
    if (risk) {
      cards.push(card(target("job", risk.job.id), "red", riskLabel(risk), risk.job.title || risk.job.reference, risk.reasons[0].next));
    } else if (a.stage !== "Lost" && history.length >= 2) {
      const shared = top[0] && top[0].rows.length > 1;
      cards.push(card(target("task", a.id), "teal", "Plan a follow-up", shared ? "Check future " + top[0].label + " needs" : "Ask about the hiring plan",
        shared ? top[0].rows.length + " roles requested this skill." : "This client has opened multiple roles."));
    }
    return panel("Hiring history · " + count(history.length, "requirement"), cards);
  }

  // Only group explicit, unambiguous reasons. A negation, qualifier or mixed
  // explanation keeps its original wording. Each loss belongs to at most one group.
  const themes = [
    ["Price or budget", /^(?:price|pricing|budget|rates?|fees?|costs?|commercials?)$|\b(?:over|above|beyond|outside|no|low|insufficient|limited|exceeded|exceeds) (?:the |their )?budget\b|\b(?:budget|rates?|fees?|prices?|costs?|pricing|commercials?) (?:was |were |is |are )?(?:too (?:high|low)|mismatch|constraints?|issues?|cuts?|reduced|rejected|exceeded|shortfall|insufficient|limited|unavailable|high|low)\b|\b(?:too expensive|unaffordable|high (?:price|cost|rates?|fees?)|price gap)\b/],
    ["Deferred or paused", /\b(?:deferred|postponed|on hold|paused|hiring freeze|hiring frozen|freeze on hiring|pushed (?:back|to next)|put on ice)\b/],
    ["Vendor competition", /^(?:competitor|another vendor|other vendor)$|\b(?:lost to|awarded to|went with|chosen|chose|selected|preferred|signed with|opted for|filled by|closed by) (?:a |an |the )?(?:competitor|rival|(?:another|existing|different|alternate|other|incumbent|preferred) (?:vendor|supplier|agency|partner))\b|\b(?:competitor|another vendor|other agency|incumbent) (?:won|selected|was chosen|was selected|filled)\b/],
    ["Filled internally", /\b(?:filled|closed|hired|sourced) (?:the (?:role|position) )?(?:internally|in[- ]house)\b|\binternal (?:hire|transfer|candidate selected|candidate hired|hiring)\b/],
    ["Missing response or feedback", /^(?:no (?:reply|response|feedback)|unresponsive|ghosted)$|\b(?:no (?:response|reply|feedback) from (?:the )?(?:customer|client)|client (?:stopped responding|unresponsive))\b/]
  ];
  function lossGroup(row) {
    const reason = key(row.reason).replace(/[.!]+$/, "");
    if (/^(?:|[-–—]+|n[./ ]?a|none|other|unknown|tbd|tbc|unspecified|unavailable|reason (?:unknown|unavailable|not (?:given|provided|specified))|no reason(?: (?:given|provided|recorded))?|not (?:known|available|specified|provided|shared|applicable))$/.test(reason)) return "";
    const literal = "literal/" + reason;
    if (/\b(?:not|never|unlikely|possibly|perhaps|maybe|uncertain|unclear|suspected|likely|probably|denied|ruled out|no longer|no (?:pricing|budget|rate|cost) (?:issues?|problems?|concerns?|constraints?|mismatch))\b|n['’]t\b|\?/.test(reason)) return literal;
    const matches = themes.filter(([, pattern]) => pattern.test(reason));
    return matches.length === 1 ? "theme/" + matches[0][0] : literal;
  }

  // Analytics provides already filtered rows, including historical owner attribution.
  function analytics(jobs, lost, drill, priorLost = []) {
    const cards = [];
    const reportCard = (tone, tag, title, detail, rows) =>
      cards.push(drill(title, rows, tile(tag, title, detail), "bi-card bd-" + tone));
    const repeat = jobs.filter(job => job.repeat);
    if (repeat.length) {
      const clients = new Set(repeat.map(j => j.accountId)).size;
      const [top] = skills(repeat);
      const detail = top && top.rows.length > 1 ? top.label + " appears in " + top.rows.length + " repeat roles." :
        "Check which accounts are hiring again.";
      reportCard("teal", "Repeat demand", count(repeat.length, "role") + " from " + count(clients, "client"), detail, repeat);
    }
    if (lost.length) {
      const losses = groups(lost, lossGroup);
      const unknown = losses.get("") || [];
      losses.delete("");
      const earlier = groups(priorLost, lossGroup);
      const common = [...losses].sort((a,b) => b[1].length - a[1].length);
      const total = lost.length - unknown.length;
      const priorKnown = priorLost.length - (earlier.get("")?.length || 0);
      for (const [cause, cases] of common.slice(0, 3)) {
        if (cases.length === 1 && common.length > 1) break;
        const comparison = priorKnown ? " · " + (earlier.get(cause)?.length || 0) + " in the prior period" : "";
        const grouped = cause.startsWith("theme/");
        const method = grouped ? "Grouped by wording" : "Literal reason";
        const label = (cases.length > 1 ? "Recurring loss" : "Recorded loss") + " · " + method;
        const title = grouped ? cause.slice(6) : clean(cases[0].reason);
        reportCard("gold", label, title,
          cases.length + " of " + total + " with a known reason" + comparison + ". Review original reasons.", cases);
      }
      if (common.length > 1 && common[0][1].length === 1) reportCard("gold", "Loss analysis",
        "No recurring reason", count(total, "record") + " with distinct reasons. Review original reasons.", lost.filter(lossGroup));
      if (unknown.length) reportCard("violet", "Missing loss reasons", count(unknown.length, "record"),
        "Review the account history before drawing conclusions.", unknown);
    }
    return cards.length ? panel("Business patterns in this period", cards) : "";
  }

  globalThis.AgodlyBDInsights = { overview, account, delivery, analytics };
})();
