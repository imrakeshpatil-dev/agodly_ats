// Reports use the same permission-scoped, read-only snapshot as the delivery tracker.
(() => {
  "use strict";

  const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
  const readable = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const periods = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"], ["quarter", "Quarterly"], ["year", "Financial year"]];
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const day = value => value && Number.isFinite(Date.parse(value)) ? calendar.format(new Date(value)) : "";
  const iso = date => date.toISOString().slice(0, 10);
  const offset = (d, n) => iso(new Date(Date.parse(d) + n * 86400000));
  const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
  const label = d => readable.format(new Date(d));
  const range = p => p.start === p.end ? label(p.start) : `${label(p.start)} – ${label(p.end)}`;
  const inside = (d, p) => d >= p.start && d <= p.end;
  const num = n => n.toLocaleString("en-IN");
  const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "—";
  const count = (list, key) => list.reduce((n, row) => n + row[key], 0);
  const unique = rows => new Set(rows.map(r => r.accountId));
  const groups = (rows, key) => {
    const result = new Map();
    for (const row of rows) {
      const id = key(row);
      if (!result.has(id)) result.set(id, []);
      result.get(id).push(row);
    }
    return [...result].sort((a, b) => b[1].length - a[1].length);
  };

  // Work on calendar days in UTC after converting timestamps to the business date.
  // This keeps date-only inputs stable on devices outside India.
  function period(unit, anchor, today, shift = 0) {
    let start, end;
    if (unit === "day" || unit === "week") {
      const week = unit === "week";
      const monday = (new Date(anchor).getUTCDay() + 6) % 7;
      start = offset(anchor, week ? 7 * shift - monday : shift);
      end = offset(start, week ? 6 : 0);
    } else {
      const [y, m] = anchor.split("-").map(Number);
      const span = { month: 1, quarter: 3, year: 12 }[unit];
      const month = unit === "year" ? (m < 4 ? -9 : 3) : Math.floor((m - 1) / span) * span;
      start = iso(new Date(Date.UTC(y, month + span * shift, 1)));
      end = iso(new Date(Date.UTC(y, month + span * (shift + 1), 0)));
    }
    const d = new Date(start);
    const fy = d.getUTCFullYear() - (d.getUTCMonth() < 3 ? 1 : 0);
    const fyName = `FY ${fy}–${String(fy + 1).slice(-2)}`;
    const title = unit === "year" ? fyName : unit === "quarter" ? `Q${1 + Math.floor((d.getUTCMonth() + 9) % 12 / 3)} · ${fyName}` :
      periods.find(x => x[0] === unit)[1];
    return { start, end: end > today ? today : end, complete: end <= today, title };
  }

  function previous(unit, selected) {
    const prior = period(unit, selected.start, selected.start, -1);
    if (!selected.complete) {
      const last = offset(prior.start, days(selected.end, selected.start));
      if (last < prior.end) prior.end = last;
    }
    return prior;
  }

  function index(data, filters) {
    const accounts = new Map(data.accounts.map(a => [a.id, a]));
    const owners = new Map(data.users.map(u => [u.id, u.name]));
    const historicalOwner = id => owners.has(id) ? id : id ? "_former" : "_none";
    const inScope = (id, owner) => accounts.has(id) && (!filters.account || filters.account === id) &&
      (!filters.owner || filters.owner === owner);
    owners.set("_none", "Unassigned");
    owners.set("_former", "Previous owner");
    const events = new Map();
    for (const event of data.events) {
      if (!events.has(event.accountId)) events.set(event.accountId, []);
      events.get(event.accountId).push(event);
    }
    const acquired = [], lost = [], clients = [], jobs = [], starts = [];
    for (const a of accounts.values()) {
      const owner = historicalOwner(a.ownerId);
      const joined = day(a.onboardedAt);
      if (a.clientId && joined && joined <= filters.end && inScope(a.id, owner)) {
        clients.push({ accountId: a.id, date: joined, owner, label: "Client" });
      }
      const history = events.get(a.id) || [];
      if (joined && a.clientId && history.some(e => e.kind === "Account created")) {
        const conversion = history.find(e => ["Stage", "Account created"].includes(e.kind) && e.createdAt === a.onboardedAt);
        const transferred = history.find(e => e.kind === "Owner" && e.createdAt > a.onboardedAt);
        const credited = historicalOwner(conversion?.ownerId ?? (transferred ? transferred.previousOwnerId || "" : a.ownerId));
        if (inScope(a.id, credited)) acquired.push({ accountId: a.id, date: joined, owner: credited, label: "Client onboarded" });
      }
      for (const e of history) {
        if (!["Stage", "Account created"].includes(e.kind)) continue;
        // Older audit rows have only a stage label. Never infer a loss from arbitrary notes.
        const legacy = !e.toStage && /^(?:[^·]+ → )?Lost(?: · |$)/.test(e.text);
        if (e.toStage !== "Lost" && !legacy) continue;
        const date = day(e.createdAt);
        const credited = historicalOwner(e.ownerId ?? a.ownerId);
        if (!date || !inScope(a.id, credited)) continue;
        const reason = e.lostReason || e.text.split(" · ").slice(1).join(" · ") || "Reason unavailable";
        const correction = e.fromStage === "Lost" || (legacy && e.text.startsWith("Lost → "));
        if (correction) {
          const entry = lost.findLast(r => r.accountId === a.id);
          if (entry) entry.reason = reason;
        } else {
          lost.push({ accountId: a.id, owner: credited, date, label: "Lost opportunity", reason });
        }
      }
    }

    // Classify first vs repeat against the client's complete approved history BEFORE
    // owner/date filters. A transfer must never manufacture a first requirement.
    const first = new Set(), lastDemand = new Map();
    const linked = data.requirements.filter(j => accounts.has(j.accountId) && j.countsAsDemand !== false && !["DRAFT","UNLINKED"].includes(j.status))
      .sort((a, b) => Date.parse(a.openedAt || a.createdAt) - Date.parse(b.openedAt || b.createdAt) || a.id.localeCompare(b.id));
    for (const job of linked) {
      const { accountId } = job;
      const date = day(job.openedAt || job.createdAt);
      const owner = historicalOwner(job.ownerId ?? accounts.get(accountId).ownerId);
      const repeat = first.has(accountId);
      const activated = date && (job.status !== "CANCELLED" || job.openedAt);
      if (activated) {
        first.add(accountId);
        if (date <= filters.end) lastDemand.set(accountId, date);
      }
      if (!inScope(accountId, owner)) continue;
      const seats = Math.max(0, Number(job.openings) || 0);
      const dates = (job.joinDates || []).map(day).filter(Boolean);
      const filled = Math.min(seats, dates.filter(d => d <= filters.end).length);
      const type = ["C2C","C2H","FTE"].includes(job.jobType) ? job.jobType : "Other / unspecified";
      const skills = [...new Set((job.requiredSkills || []).map(x => String(x).trim().toLowerCase()).filter(Boolean))];
      const base = { accountId, owner, label: [job.reference, job.title].filter(Boolean).join(" · "), type };
      if (activated) jobs.push({ ...base, date, seats, filled, repeat, skills });
      for (const date of dates) starts.push({ ...base, date, detail: "Started" });
    }
    const limit = data.settings.dormantDays;
    const inactive = [];
    for (const row of clients) {
      const last = lastDemand.get(row.accountId) || row.date;
      if (days(filters.end, last) >= limit) inactive.push({ ...row, date: last,
        label: lastDemand.has(row.accountId) ? "Last requirement" : "Onboarded without demand",
        detail: `${days(filters.end, last)} days` });
    }
    return { accounts, owners, jobs, acquired, starts, lost, inactive, limit };
  }

  function summary(source, unit, selected) {
    const prior = previous(unit, selected);
    const take = rows => rows.filter(r => inside(r.date, selected));
    const jobs = take(source.jobs);
    const before = unique(source.jobs.filter(r => inside(r.date, prior)));
    const active = unique(jobs);
    const retained = jobs.filter(r => before.has(r.accountId));
    const comparisons = [["month", "MoM"], ["quarter", "QoQ"], ["year", "YoY"]].map(([kind, title]) => {
      const current = period(kind, selected.end, selected.end);
      const base = previous(kind, current);
      const then = source.jobs.filter(r => inside(r.date, base));
      const now = source.jobs.filter(r => inside(r.date, current));
      return { title, current, base, then, now, growth: then.length ? (now.length - then.length) / then.length : null };
    });
    return { jobs, acquired: take(source.acquired), lost: take(source.lost), starts: take(source.starts),
      before, active, retained, prior, comparisons, seats: count(jobs, "seats"), filled: count(jobs, "filled") };
  }

  const select = (name, title, entries, value) => `<label>${title}<select data-report-filter="${name}">
    ${entries.map(([id, text]) => `<option value="${esc(id)}"${id === value ? " selected" : ""}>${esc(text)}</option>`).join("")}
    </select></label>`;
  const panel = (title, description, html) => `<section class="bd-panel"><header class="bd-head"><div>
    <h2>${title}</h2><small>${esc(description)}</small></div></header>${html}</section>`;
  const empty = text => `<div class="bd-empty"><small>${esc(text)}</small></div>`;
  const table = (title, columns, rows) => `<div class="bd-scroll" tabindex="0" role="region" aria-label="${esc(title)}">
    <table><thead><tr>${columns.map(c => `<th scope="col">${c}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(cells => `<tr>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

  function report(s, today) {
    const { data, filters: f } = s;
    const selected = period(f.unit, f.anchor || today, today);
    const source = index(data, { ...f, end: selected.end });
    const { owners, accounts, inactive, limit } = source;
    const { jobs, prior, before, retained, active, acquired, lost, starts, comparisons, filled, seats } = summary(source, f.unit, selected);
    const company = id => accounts.get(id)?.name || "Unknown account";
    const member = id => owners.get(id) || "Unassigned";
    const all = "All owners";
    const detail = [];
    const drill = (name, rows, content, css, description = range(selected)) => {
      const i = detail.push({ name, rows, description });
      return `<button type="button" class="${css}" data-report-drill="${i - 1}">${content}</button>`;
    };
    s.details = detail;
    s.source = source;
    const stamp = [range(selected), f.owner ? member(f.owner) : all, f.account ? company(f.account) : "All accounts"].map(esc).join(" · ");
    const header = `<section class="bd-panel br-scope">
      <header class="bd-head"><div><h2>Business performance</h2><small>${selected.title} · ${stamp} · IST</small></div>
      <div class="bd-actions"><button class="bd-button" type="button" data-report="refresh">Refresh</button>
      <button class="bd-button bd-primary" type="button" data-report="print">Print report</button></div></header>
      <div class="bd-filters">
      ${select("unit", "Period", periods, f.unit)}
      <label>Period containing<input type="date" data-report-filter="anchor" min="2000-04-01" max="${today}" value="${f.anchor || today}"></label>
      ${select("owner", "BD owner", [["", all], ...owners], f.owner)}
      ${select("account", "Account", [["", "All accounts"], ...[...accounts.values()].sort((a,b) => a.name.localeCompare(b.name)).map(a => [a.id, a.name])], f.account)}
      <button class="bd-button bd-link" type="button" data-report="reset">Reset</button></div>
      </section>`;
    const metric = (title, rows, tone, value, hint) => drill(title, rows,
      `<span>${title}<b aria-hidden="true">↗</b></span><strong>${value}</strong><small>${esc(hint)}</small>`, `bd-metric bd-${tone}`);
    const complete = j => j.seats && j.seats === j.filled;
    const metrics = `<div class="bd-metrics br-metrics">
      ${metric("New clients", acquired, "teal", num(acquired.length), "Onboarded through BD")}
      ${metric("Requirements generated", jobs, "blue", num(jobs.length), `${num(active.size)} contributing client${active.size === 1 ? "" : "s"}`)}
      ${metric("Openings filled", jobs, "gold", pct(filled, seats), `${num(filled)} of ${num(seats)} seats from these roles`)}
      ${metric("Successful closures", starts, "violet", num(starts.length), "Joins from all requirement dates")}</div>`;

    const trend = Array.from({ length: 6 }, (_, i) => {
      const p = period(f.unit, selected.start, today, i - 5);
      const rows = source.jobs.filter(j => inside(j.date, p));
      const clients = source.acquired.filter(a => inside(a.date, p));
      const caption = ["year", "quarter"].includes(f.unit) ? p.title : f.unit === "month" ? label(p.start).slice(2).trim() : label(p.start).slice(0, -5);
      return { p, rows, clients, caption };
    });
    const max = Math.max(1, ...trend.flatMap(t => [t.rows.length, t.clients.length]));
    const bar = (value, tone) => `<i class="${tone}${value > 99 ? " br-large" : ""}" style="--size:${100 * value / max}%"><b>${num(value)}</b></i>`;
    const history = panel("Acquisition & demand", "Six periods ending with the selected period. Select a column to see records.",
      `<div class="br-key"><span>New clients</span><span>Requirements</span></div><div class="br-trend">
        ${trend.map(t => drill(range(t.p), [...t.clients, ...t.rows],
          `<span>${bar(t.clients.length, "bd-teal")}${bar(t.rows.length, "bd-blue")}</span><small>${esc(t.caption)}</small>`,
          "br-column", "New clients and activated requirements")).join("")}</div>`);
    const growth = panel("Demand growth", `Requirements through ${label(selected.end)}. Partial periods use the same elapsed days where possible.`,
      `<div class="br-growth">${comparisons.map(c => {
        const delta = c.growth === null ? "No comparison available" :
          (c.growth > 0 ? "+" : "") + Number((c.growth * 100).toFixed(1)) + "%";
        const dates = `${range(c.current)} vs ${range(c.base)}`;
        return drill(c.title + " demand", [...c.now, ...c.then], `<b>${c.title}</b><span>
          ${num(c.now.length)} vs ${num(c.then.length)}<small>${dates}</small></span>
          <strong class="bd-${!c.growth ? "slate" : c.growth > 0 ? "teal" : "red"}">${delta}</strong>`, "br-change", dates);
      }).join("")}</div>`);

    function breakdown(title, subtitle, by, name) {
      const allRows = [...jobs, ...acquired, ...starts];
      if (!allRows.length) return panel(title, subtitle, empty("No clients acquired, requirements or joins in this period."));
      const sets = groups(allRows, r => r[by]).map(([id, rows]) => ({
        id, rows, req: rows.filter(r => r.seats !== undefined)
      })).sort((a, b) => b.req.length - a.req.length);
      return panel(title, subtitle, table(title, [by === "owner" ? "BD owner" : "Account", "New clients", "Reqs", "Share", "Filled / seats", "Joins"],
        sets.map(({ id, rows, req }) => [
          drill(name(id), rows, esc(name(id)), "bd-button bd-link"),
          num(rows.filter(r => r.label === "Client onboarded" && r.type === undefined).length), num(req.length), pct(req.length, jobs.length),
          `${num(count(req, "filled"))} / ${num(count(req, "seats"))}`, num(rows.filter(r => r.detail === "Started").length)
        ])));
    }
    const demand = (list, denominator) => {
      if (!list.length) return empty("No matching records for this period.");
      return `<div class="br-bars">${list.map(([text, rows]) => drill(text, rows, `<span>${esc(text)}</span>
        <span class="br-track"><i style="width:${100 * rows.length / denominator}%"></i></span>
        <b>${num(rows.length)}</b><small>${pct(rows.length, denominator)}</small>`, "br-line")).join("")}</div>`;
    };
    const skills = jobs.flatMap(job => job.skills.map(skill => ({ ...job, skill })));
    const skillsChart = panel("Technology demand", "Share of requirements requesting each skill. A role can list multiple skills.",
      skills.length ? demand(groups(skills, r => r.skill), jobs.length) : empty("No required skills were listed in this selection."));
    const types = panel("Engagement type", "Share of activated requirements by hiring model.", demand(groups(jobs, r => r.type), jobs.length));
    const generation = panel("New & repeat business", "First and subsequent activated requirements per client.",
      demand(groups(jobs, j => j.repeat ? "Repeat demand" : "First requirement"), jobs.length));
    const fulfilment = panel("Requirement fulfilment", "Only roles activated in this period. A role is fulfilled when every seat is filled.",
      demand(groups(jobs, j => complete(j) ? "Fully filled" : j.filled ? "Partially filled" : "No joins"), jobs.length));
    const retention = panel("Client retention", `Demand in both this period and ${range(prior)}, under the same filters.`,
      drill("Returning clients", retained, `<strong>${pct(unique(retained).size, before.size)}</strong>
      <span>${before.size ? `${unique(retained).size} of ${before.size} prior clients returned` : "No prior clients for comparison"}</span>`, "br-retention"));
    const quiet = panel("Inactive clients", `No approved demand for ${limit}+ days by ${label(selected.end)}, grouped by current owner.`,
      drill("Inactive clients", inactive, `<strong>${num(inactive.length)}</strong><span>Review clients for follow-up</span>`, "br-retention", "Last demand or onboarding date"));
    const losses = panel("Lost opportunities", "Losses by date of stage change. Select a reason to see the accounts.",
      lost.length ? demand(groups(lost, r => r.reason), lost.length) : empty("No losses recorded in this period."));
    const pair = (a,b) => `<div class="bd-split">${a}${b}</div>`;
    const patterns = globalThis.AgodlyBDInsights?.analytics(jobs, lost, drill, source.lost.filter(r => inside(r.date, prior)));
    return header + metrics + (patterns || "") + pair(history, growth) + pair(generation, fulfilment) +
      breakdown("Client contribution", "Share of generated requirements. Joins include older roles.", "accountId", company) +
      breakdown("BD performance", "Owner at the time of business generation. Unassigned and previous owners are outside active team targets.", "owner", member) +
      pair(retention, quiet) + pair(skillsChart, types) + losses +
      panel("How to read this report", "India time · Monday to Sunday · Financial year from April to March",
        `<div class="br-notes"><small>New clients count BD onboardings, excluding prior ATS clients. Requirements count on activation or, for older jobs without activation dates, creation. Drafts and unlinked sheet rows are excluded.</small>
        <small>Openings filled counts joins by the end of the period for roles activated in that period, capped at the seats per role. Successful closures counts actual joining dates across all roles.</small>
        <small>MoM, QoQ and YoY compare monthly, quarterly and financial-year demand ending on the report date with the preceding period. A zero baseline has no growth percentage. Earlier trend columns show whole periods.</small>
        <small>Retention counts distinct clients with demand in consecutive periods. Inactivity uses days since the last approved requirement, or onboarding where there was none. Accounts without known onboarding dates are omitted from inactivity.</small></div>`);
  }

  function openDetails(s, drill) {
    const { name, rows, description } = drill;
    const { accounts, owners } = s.source;
    const dialog = document.createElement("dialog");
    dialog.className = "bd-dialog bd-wide";
    dialog.setAttribute("aria-label", name);
    const content = rows.length ? table(name, ["Account", "Date", "BD owner", "Activity", "Details"],
      [...rows].sort((a,b) => b.date.localeCompare(a.date)).map(r => [
        esc(accounts.get(r.accountId)?.name), label(r.date), esc(owners.get(r.owner)),
        esc(r.label), esc(r.seats !== undefined ? `${r.type} · ${r.filled} of ${r.seats} filled` : r.reason || r.detail || "—")
      ])) : empty("No records match this selection.");
    dialog.innerHTML = `<header class="bd-head"><div><h2>${esc(name)}</h2><small>${esc(description)}</small></div>
      <button class="bd-button" type="button">Close</button></header><div class="bd-stack">${content}</div>`;
    dialog.querySelector("button").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    s.shell.append(dialog);
    dialog.showModal();
  }

  let session;
  const defaults = () => ({ unit: "month", owner: "", account: "", anchor: "" });
  const today = () => calendar.format(new Date());
  function draw(s) {
    s.view.innerHTML = report(s, today());
  }

  async function refresh(s, background = false) {
    if (s.pending || s.shell.querySelector("dialog[open]")) return;
    s.pending = true;
    s.shell.setAttribute("aria-busy", "true");
    try {
      const data = await s.request();
      if (s !== session || !s.root.contains(s.shell)) return;
      if (background && s.shell.querySelector("dialog[open], select:focus, input:focus")) return;
      const changed = !background || s.day !== today() || JSON.stringify(data) !== JSON.stringify(s.data);
      s.notice.hidden = true;
      s.day = today();
      s.data = data;
      if (changed) {
        if (!data.accounts.some(a => a.id === s.filters.account)) s.filters.account = "";
        if (!["_former","_none"].includes(s.filters.owner) && !data.users.some(u => u.id === s.filters.owner)) s.filters.owner = "";
        draw(s);
      }
    } catch {
      if (s !== session) return;
      s.notice.hidden = false;
      s.notice.textContent = "Could not refresh business analytics." + (s.data ? " Showing the last available report." : "");
      if (!s.data) s.view.innerHTML = '<button class="bd-button" type="button" data-report="refresh">Try again</button>';
    } finally {
      s.pending = false;
      s.shell.removeAttribute("aria-busy");
    }
  }

  function unmount() {
    if (!session) return;
    clearInterval(session.timer);
    session.shell.querySelector("dialog[open]")?.close();
    session.shell.remove();
    session = null;
  }

  function mount({ root, section, user, request }) {
    if (session?.root === root && session.id === user.id && session.role === user.role &&
        session.section === section && root.contains(session.shell)) {
      session.request = request;
      return;
    }
    unmount();
    const shell = document.createElement("div");
    shell.className = "bd-workspace bd-analytics bd-stack";
    shell.innerHTML = '<div hidden class="bd-error" role="status"></div><div class="bd-stack">Loading business analytics…</div>';
    root.replaceChildren(shell);
    const s = { root, id: user.id, role: user.role, section, request, shell, filters: defaults(),
      view: shell.lastElementChild, notice: shell.firstElementChild };
    session = s;
    shell.addEventListener("click", e => {
      if (session !== s) return;
      const el = e.target.closest("button");
      if (!el) return;
      const { report, reportDrill } = el.dataset;
      if (reportDrill !== undefined) openDetails(s, s.details[reportDrill]);
      if (report === "refresh") refresh(s);
      if (report === "print") window.print();
      if (report === "reset") {
        s.filters = defaults();
        draw(s);
      }
    });
    shell.addEventListener("change", e => {
      const key = e.target.dataset.reportFilter;
      if (session !== s || !key || !Object.hasOwn(s.filters, key)) return;
      if (!e.target.reportValidity()) return;
      s.filters[key] = e.target.value;
      draw(s);
      s.view.querySelector(`[data-report-filter="${key}"]`)?.focus({ preventScroll: true });
    });
    s.timer = setInterval(() => {
      if (session === s && !document.hidden && !shell.querySelector("select:focus, input:focus")) refresh(s, true);
    }, 60000);
    return refresh(s);
  }

  window.AgodlyBDAnalytics = { mount, unmount, reset: unmount };
})();
