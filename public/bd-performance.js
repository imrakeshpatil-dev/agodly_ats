// BD goals are independent for each month, quarter and financial year.
// The server returns only events and goals inside the signed-in user's scope.
(() => {
  "use strict";

  const metrics = {
    prospects: ["New prospects", "Accounts created in the BD pipeline."],
    meetings: ["Client meetings", "Meetings marked complete, by completion date."],
    clients: ["New clients", "BD accounts onboarded for the first time. Existing ATS clients are excluded."],
    requirements: ["Requirements generated", "Activated requirements by opening date. Older roles without an opening date use their creation date."],
    closures: ["Successful closures", "Confirmed joins on linked requirements, by join date. Each person counts once per requirement."],
    reactivations: ["Client reactivations", "Dormant clients returned to Client onboarded or Business generated, once per account in the period."]
  };
  const keys = Object.keys(metrics);
  const kinds = { month: "Monthly", quarter: "Quarterly", year: "Financial year" };
  const length = { month: 1, quarter: 3, year: 12 };
  const ist = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
  const monthName = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", year: "numeric", month: "short" });
  const dateName = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
  const number = n => n.toLocaleString("en-IN");
  const percent = (value, total) => Math.floor(100 * value / total);
  const today = () => ist.format(new Date());
  const iso = d => new Date(d).toISOString().slice(0, 10);
  const shift = (day, count) => iso(Date.UTC(Number(day.slice(0,4)), Number(day.slice(5,7)) - 1 + count, 1));
  function range(period, day) {
    const year = Number(day.slice(0, 4));
    const month = Number(day.slice(5, 7));
    const fy = year - Number(month < 4);
    const quarter = Math.floor(((month + 8) % 12) / 3) + 1;
    const offset = period === "year" ? (month + 8) % 12 : (month - 1) % length[period];
    const start = shift(day, -offset);
    const next = shift(start, length[period]);
    const end = iso(Date.parse(next) - 86400000);
    const label = period === "month" ? monthName.format(Date.parse(start)) :
      (period === "quarter" ? "Q" + quarter + " · " : "") + "FY " + fy + "–" + String(fy + 1).slice(2);
    return { period, start, next, end, label };
  }

  // Keep unplanned activity visible without giving another team member
  // credit towards a goal. Above-target effort cannot mask a missed KPI.
  function report(data, dates, owner = "") {
    const people = data.users.filter(u => !owner || u.id === owner);
    const members = new Map(people.map(user => [user.id, {
      user, actuals: Object.fromEntries(keys.map(key => [key, 0])), met: 0, total: 0
    }]));
    for (const t of data.targets) {
      if (dates.start === t.start && dates.period === t.period && members.has(t.ownerId)) {
        members.get(t.ownerId).target = t;
      }
    }
    const byMetric = Object.fromEntries(keys.map(key => [key, { rows: [], goal: 0, planned: 0, owners: 0 }]));
    const seen = new Set();
    for (const row of data.achievements.filter(r => r.day >= dates.start && r.day < dates.next)
      .sort((a, b) => a.day.localeCompare(b.day))) {
      if (row.metric === "reactivations") {
        if (seen.has(row.accountId)) continue;
        seen.add(row.accountId);
      }
      if (!members.has(row.ownerId)) continue;
      members.get(row.ownerId).actuals[row.metric]++;
      byMetric[row.metric].rows.push(row);
    }
    let met = 0, total = 0;
    for (const member of members.values()) {
      for (const key of keys) {
        const goal = member.target?.goals[key];
        if (!goal) continue;
        const actual = member.actuals[key];
        byMetric[key].goal += goal;
        byMetric[key].planned += actual;
        byMetric[key].owners++;
        member.total++;
        member.met += Number(actual >= goal);
      }
      total += member.total;
      met += member.met;
    }
    return { byMetric, members, met, total, value: total ? percent(met, total) + "%" : "—" };
  }

  function overview(snapshot) {
    const dates = range("month", today());
    const { met, total, value } = report(snapshot, dates);
    const detail = total ? `${met} of ${total} targets met` : "No targets set";
    return { value, detail: detail + " · " + dates.label };
  }
  const option = (key, label, selected) =>
    `<option value="${esc(key)}"${key === selected ? " selected" : ""}>${esc(label)}</option>`;
  const action = (key, label, value = "", style = "") =>
    `<button type="button" class="bd-button ${style}" data-perf="${key}" data-value="${esc(value)}">${esc(label)}</button>`;
  const editorAccess = (data, user) => data.canConfigure || (data.canAssign && user.role === "BD Executive");
  const datesLabel = dates => dateName.format(Date.parse(dates.start)) + " – " + dateName.format(Date.parse(dates.end));
  let session;

  function render(s) {
    const { data, dates, owner } = s;
    const score = report(data, dates, owner);
    const editable = data.users.filter(u => editorAccess(data, u));
    const personal = !data.canAssign;
    const title = owner ? score.members.get(owner).user.name : "All members";
    const pct = score.total ? percent(score.met, score.total) : 0;
    const current = today() >= dates.start && today() < dates.next;
    const edit = editable.length && (!owner || editable.some(u => owner === u.id));
    s.view.innerHTML = `
      <section class="bd-panel bd-perf-controls">
        <div class="bd-perf-window">
          <label>Period<select data-pick="period">${Object.entries(kinds).map(([id,label]) => option(id,label,dates.period)).join("")}</select></label>
          <label>Account owner<select data-pick="owner"${personal ? " disabled" : ""}>
            ${personal ? "" : option("", "All members", owner)}
            ${data.users.map(u => option(u.id, u.name, owner)).join("")}</select></label>
          <div class="bd-perf-step">
            <button type="button" data-perf="back" aria-label="Previous period">‹</button>
            <div><strong>${esc(dates.label)}</strong><small>${esc(datesLabel(dates))}</small></div>
            <button type="button" data-perf="next" aria-label="Next period">›</button>
          </div>
        </div>
        <div class="bd-actions">${current ? "" : action("today", "Current period")}
          ${action("refresh", "Refresh")}
          ${edit ? action("edit", "Set targets", owner, "bd-primary") : ""}</div>
      </section>
      <section class="bd-panel bd-perf-summary">
        <div class="bd-perf-ring" style="--percent:${pct}%"><strong>${score.value}</strong></div>
        <div><small>${esc(title)} · ${esc(dates.label)}</small>
          <h2>${score.total ? score.met + " of " + score.total + " targets met" : "No targets set for this period"}</h2>
          <small>${score.total ? "Each member’s targets count equally. Select a metric to see the activity behind it." :
            "Activity is still tracked. Monthly, quarterly and annual targets are set separately."}</small></div>
      </section>
      <section aria-label="Performance by metric" class="bd-perf-cards">
        ${keys.map(key => card(key, score.byMetric[key])).join("")}
      </section>
      ${personal ? "" : team(s, score.members)}
      <small class="bd-perf-caption">India time · Only accounts within your current access are included.
      Activities count towards the owner at the time. Requirements and joins credit the owner when the requirement was received.
      Recruitment credit stays with the recruiter.</small>`;
  }

  function card(key, item) {
    const { rows, goal, planned, owners } = item;
    const pct = goal ? percent(planned, goal) : 0;
    const colour = !goal ? "slate" : planned >= goal ? "teal" : "blue";
    const progress = goal ? number(planned) + " of " + number(goal) : "No target";
    return `<button type="button" class="bd-perf-card bd-${colour}" data-perf="metric" data-value="${key}">
      <span>${metrics[key][0]} <span aria-hidden="true">↗</span></span>
      <strong>${number(rows.length)}</strong>
      <span class="bd-track"><i style="width:${Math.min(100, pct)}%"></i></span>
      <span><small>${progress}${goal && rows.length > planned ? " · " + number(rows.length - planned) + " without targets" : ""}</small>
      ${goal ? `<b>${number(pct)}%</b>` : ""}</span>
      ${owners > 1 ? `<small>Combined goal for ${owners} members</small>` : ""}</button>`;
  }

  function team(s, members) {
    const rows = Array.from(members.values(), ({user, actuals, met, total, target}) => `
      <tr><td>${action("person", user.name, user.id, "bd-link")}<small>${esc(user.role)}</small></td>
      ${keys.map(key => `<td>${number(actuals[key])} <span>/ ${target?.goals[key] ? number(target.goals[key]) : "–"}</span></td>`).join("")}
      <td><strong>${total ? met + " / " + total : "—"}</strong></td>
      <td>${editorAccess(s.data, user) ? action("edit", total ? "Edit" : "Set", user.id) : ""}</td></tr>`);
    return `<section class="bd-panel"><header class="bd-head"><div><h2>Member performance</h2>
      <small>Actual / target · A dash means there is no target for this metric.</small></div>
      ${s.owner ? action("person", "All members") : ""}</header>
      <div class="bd-scroll" tabindex="0" role="region" aria-label="Member performance">
      <table><thead><tr>${["Member","Prospects","Meetings","Clients","Requirements","Closures","Reactivations","Met","Targets"]
        .map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead>
      <tbody>${rows.join("")}</tbody></table></div></section>`;
  }

  function dialog(s, title, body) {
    const panel = document.createElement("dialog");
    panel.className = "bd-dialog";
    panel.setAttribute("aria-label", title);
    panel.innerHTML = `<header class="bd-head"><h2>${esc(title)}</h2>${action("close","Close")}</header>
      <div class="bd-stack">${body}</div>`;
    panel.addEventListener("close", () => panel.remove());
    panel.addEventListener("cancel", event => { if (s.saving) event.preventDefault(); });
    s.shell.append(panel);
    panel.showModal();
    return panel;
  }

  function drill(s, key) {
    const records = report(s.data, s.dates, s.owner).byMetric[key].rows;
    const names = new Map(s.data.users.map(u => [u.id, u.name]));
    const companies = new Map(s.data.accounts.map(a => [a.id, a.name]));
    const detail = records.reverse().map(row => `<li>
      <div><strong>${esc(companies.get(row.accountId))}</strong><small>${esc(row.label)}</small></div>
      <div>${esc(names.get(row.ownerId))}<small>${dateName.format(Date.parse(row.day))}</small></div>
    </li>`).join("");
    dialog(s, metrics[key][0], `<div><h3>${esc(s.dates.label)} · ${number(records.length)}</h3>
      <small>${metrics[key][1]}</small></div>
      ${detail ? `<ol class="bd-perf-records">${detail}</ol>` : '<div class="bd-empty">No activity in this period.</div>'}`);
  }

  function edit(s, id) {
    const users = s.data.users.filter(u => editorAccess(s.data, u));
    const { period, start, label } = s.dates;
    const panel = dialog(s, "Set targets", `<div>
       <h3>${esc(label)}</h3><small>${datesLabel(s.dates)} · Changes apply to this period only.</small></div>
       <form class="bd-form">
         <label class="bd-full">Team member<select name="ownerId">
           ${users.map(u => option(u.id, u.name, id)).join("")}</select></label>
         ${keys.map(key => `<label>${metrics[key][0]}<input type="number" name="${key}" inputmode="numeric" placeholder="No target" min="1" max="1000000" step="1"></label>`).join("")}
         <small class="bd-full">Leave a field blank to remove that target. Completed activity will remain in the report.</small>
         <div class="bd-full bd-error" role="alert" hidden></div>
         <footer class="bd-full bd-actions">${action("close","Cancel")}
           <button type="submit" class="bd-button bd-primary">Save targets</button>
         </footer>
       </form>`);
    const form = panel.querySelector("form");
    const select = form.elements.namedItem("ownerId");
    const alert = panel.querySelector('[role="alert"]');
    let revision;
    function loadMember() {
      const target = s.data.targets.find(t => t.ownerId === select.value && t.period === period && t.start === start);
      revision = target?.revision || 0;
      for (const key of keys) form.elements.namedItem(key).value = target?.goals[key] ?? "";
      alert.hidden = true;
    }
    select.addEventListener("change", loadMember);
    loadMember();
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (s.saving) return;
      const fields = new FormData(form);
      const goals = Object.fromEntries(keys.map(k => [k, fields.get(k) ? Number(fields.get(k)) : null]));
      const controls = panel.querySelectorAll("button, input, select");
      s.saving = true;
      controls.forEach(control => { control.disabled = true; });
      try {
        const data = await s.request({ action: "setTargets", ownerId: select.value, period, start, revision, goals });
        if (session !== s) return;
        panel.close();
        update(s, data);
        s.notice.hidden = false;
        s.notice.className = "bd-notice";
        s.notice.textContent = "Targets saved for " + select.selectedOptions[0].textContent + " · " + label + ".";
      } catch (error) {
        if (session !== s) return;
        alert.hidden = false;
        alert.textContent = error.message || "Could not save targets.";
      } finally {
        s.saving = false;
        controls.forEach(control => { control.disabled = false; });
      }
    });
  }

  function update(s, data) {
    s.data = data;
    if (!data.canAssign) s.owner = s.user.id;
    if (!data.users.some(u => u.id === s.owner)) s.owner = "";
    render(s);
  }

  async function refresh(s, background = false) {
    if (s.loading || s.saving || s.shell.querySelector("dialog[open]")) return;
    s.loading = true;
    const previous = s.data;
    try {
      const data = await s.request();
      if (session !== s || s.data !== previous || s.shell.querySelector("dialog[open]")) return;
      s.notice.hidden = true;
      if (!background || JSON.stringify(data) !== JSON.stringify(s.data)) update(s, data);
    } catch (error) {
      if (session !== s || s.data !== previous) return;
      if (!s.data) s.view.innerHTML = `<div class="bd-empty">${action("refresh","Try again")}</div>`;
      s.notice.hidden = false;
      s.notice.className = "bd-error";
      s.notice.textContent = (s.data ? "Showing previous data. " : "") + error.message;
    } finally {
      s.loading = false;
    }
  }

  function unmount() {
    if (!session) return;
    clearInterval(session.timer);
    session.shell.querySelector("dialog[open]")?.close();
    session.shell.remove();
    session = null;
  }

  function mount({ root, user, request }) {
    if (session?.root === root && session.user.id === user.id && session.user.role === user.role && root.contains(session.shell)) {
      session.request = request;
      return;
    }
    unmount();
    const shell = document.createElement("div");
    shell.className = "bd-workspace bd-stack bd-perf";
    shell.innerHTML = '<div role="status" hidden></div><div class="bd-stack"><div class="bd-empty">Loading targets…</div></div>';
    root.replaceChildren(shell);
    const s = { shell, root, user, request, dates: range("month", today()), owner: "",
      notice: shell.firstElementChild, view: shell.lastElementChild };
    session = s;
    shell.addEventListener("click", event => {
      const button = event.target.closest("[data-perf]");
      if (!button || s.saving) return;
      const { perf, value } = button.dataset;
      switch (perf) {
        case "refresh": return refresh(s);
        case "edit": return edit(s, value);
        case "metric": return drill(s, value);
        case "close": return button.closest("dialog").close();
        case "person": s.owner = value; break;
        case "back": case "next":
          s.dates = range(s.dates.period, shift(s.dates.start, length[s.dates.period] * (perf === "back" ? -1 : 1)));
          break;
        case "today": s.dates = range(s.dates.period, today()); break;
        default: return;
      }
      s.notice.hidden = true;
      render(s);
      if (perf === "person") s.shell.scrollIntoView({ block: "start" });
      else s.shell.querySelector(`[data-perf="${perf}"]`)?.focus({ preventScroll: true });
    });
    shell.addEventListener("change", event => {
      const key = event.target.dataset.pick;
      if (!key || s.saving) return;
      if (key === "owner") s.owner = event.target.value;
      if (key === "period") s.dates = range(event.target.value, today() >= s.dates.start && today() < s.dates.next ? today() : s.dates.start);
      s.notice.hidden = true;
      render(s);
      s.view.querySelector(`[data-pick="${key}"]`).focus({ preventScroll: true });
    });
    s.timer = setInterval(() => {
      if (session === s && !document.hidden && !shell.querySelector("select:focus")) refresh(s, true);
    }, 60000);
    return refresh(s);
  }

  window.AgodlyBDPerformance = { mount, unmount, reset: unmount, overview };
})();
