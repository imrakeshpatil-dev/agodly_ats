// Uses the same live account scope and follow-up queue as the BD workspace.
(() => {
  "use strict";
  let current = null;
  const kinds = ["NDA", "MSA", "Vendor registration", "SOW", "Other"];
  const models = ["C2C", "C2H", "FTE", "Mixed", "Project", "Other"];
  const terms = ["On receipt", "Net 7", "Net 15", "Net 30", "Net 45", "Net 60", "Net 90", "Per agreement"];
  const stages = kind => ["Draft", ...(kind === "Vendor registration" ? ["Submitted","Approved"] : ["Awaiting signature","Signed"]), "Terminated", "Declined"];
  const groups = [
    ["","All agreements","blue"],
    ["pending","Pending action","violet"],
    ["Expiring","Renewals due","gold"],
    ["Expired","Expired","red"]
  ];
  const tones = {Active:"teal", Expiring:"gold", Expired:"red", Scheduled:"blue", "Awaiting signature":"violet", Submitted:"violet"};
  const matches = (row, state) => !state || (state === "pending" ?
    ["Awaiting signature","Submitted"].includes(row.state) : row.state === state);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c =>
    ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);
  const day = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata"});
  const dateFmt = new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata"});
  const date = value => value ? dateFmt.format(new Date(value)) : "—";
  const action = (key, label, id = "", style = "") =>
    `<button type="button" class="bd-button ${style}" data-ag="${key}" data-id="${esc(id)}">${esc(label)}</button>`;
  const options = (list, selected) => list.map(entry => {
    const [key,label] = Array.isArray(entry) ? entry : [entry,entry];
    return `<option value="${esc(key)}"${key === selected ? " selected" : ""}>${esc(label)}</option>`;
  }).join("");
  const select = (key,label,list,selected,attrs="") =>
    `<label>${label}<select name="${key}" ${attrs}>${options(list,selected)}</select></label>`;
  const filter = (name,label,items,s) => select(name,label,items,s.filters[name],`data-ag-filter="${name}"`);
  const accounts = s => [...s.companies].sort((a,b) => a[1].localeCompare(b[1]));
  const link = doc => {
    if (!/^https:\/\/(?:drive\.google\.com\/file\/d\/[\w-]+\/view|docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[\w-]+\/preview)$/.test(doc.url)) return "";
    return `<a href="${esc(doc.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(doc.title)} ↗</a>`;
  };
  const stamp = row => `<span class="bd-badge bd-${tones[row.state] || "slate"}">${esc(row.state)}</span>`;
  const footer = label => `<footer class="bd-full bd-actions">${action("close","Cancel")}
    <button class="bd-button bd-primary" type="submit">${label}</button></footer>`;
  const near = row => ["Expiring","Expired"].includes(row.state);
  const canRenew = row => near(row) || (row.state === "Active" && row.expiryDate);
  const expiry = row => {
    if (!row.expiryDate) return row.startDate ? "Open end" : "Not set";
    if (!near(row)) return date(row.expiryDate);
    const days = (Date.parse(row.expiryDate) - Date.parse(day.format(Date.now()))) / 86400000;
    const count = Math.abs(days) + (Math.abs(days) === 1 ? " day" : " days");
    return date(row.expiryDate) + `<small class="ag-when">${days === 0 ? "Expires today" :
      days < 0 ? "Expired " + count + " ago" : count + " left"}</small>`;
  };
  function renderRow(s,row) {
    const docs = row.documents;
    return `<article class="ag-entry bd-${tones[row.state] || "slate"}">
      <div><small>${esc(s.companies.get(row.accountId))} · ${esc(row.kind)}</small>
        <h3>${esc(row.title)}</h3><small>${esc([row.engagementModel,row.paymentTerms].filter(Boolean).join(" · "))}</small></div>
      <div>${stamp(row)}${row.status !== row.state ? `<small>${esc(row.status)}</small>` : ""}</div>
      <div><small>Effective</small>${date(row.startDate)}</div><div><small>Expiry</small>${expiry(row)}</div>
      <div class="ag-docs">${docs.length ? docs.map(link).join("") : "<small>No files linked</small>"}</div>
      <div class="bd-actions">${canRenew(row) ? action("renew","Renew",row.id) : ""}${action("edit","Edit",row.id)}
        ${action("follow","Follow-up",row.id,"bd-link")}${action("history","History",row.id,"bd-link")}</div>
    </article>`;
  }
  function render(s, message="") {
    const {agreements,settings} = s.data;
    const {account,kind,state} = s.filters;
    const subset = agreements.filter(row => (!account || account === row.accountId) && (!kind || row.kind === kind));
    const rows = subset.filter(row => matches(row,state)).sort((a,b) =>
      (a.expiryDate || "9999-12-31").localeCompare(b.expiryDate || "9999-12-31") || a.title.localeCompare(b.title));
    const noRows = !s.companies.size ? "Add a prospect or ask your manager to assign an account to begin." :
      !agreements.length ? "Add a client agreement or vendor registration to start tracking renewals." :
      "No records match these filters.";
    s.shell.innerHTML = `<section class="bd-panel">
      <header class="bd-head"><div><h2>Agreement register</h2>
        <small>Renewals appear ${settings.renewalDays} days before expiry. An agreement stays valid through its expiry date.</small>
      </div><div class="bd-actions">${action("refresh","Refresh")}${s.companies.size ? action("add","Add agreement","","bd-primary") : ""}</div></header>
      <div class="bd-filters ag-filters">
        ${filter("account","Account",[["","All accounts"],...accounts(s)],s)}
        ${filter("kind","Agreement type",[["","All types"],...kinds],s)}
        ${filter("state","Status",[["","All statuses"],["pending","Pending action"],"Draft","Awaiting signature","Submitted","Scheduled","Active","Expiring","Expired","Terminated","Declined"],s)}
        ${action("clear","Reset filters","","bd-link")}
      </div></section>
      <div class="bd-metrics">${groups.map(([value,label,tone]) =>
        `<button class="bd-metric bd-${tone}" type="button" data-ag="group" data-id="${value}" aria-pressed="${value === state}">
          <span>${label}</span><strong>${subset.filter(row => matches(row,value)).length}</strong>
        </button>`).join("")}</div>
      <section class="bd-panel">
        <header class="bd-head"><div><h2>Agreements and registrations</h2>
          <small>Showing ${rows.length} of ${subset.length} · Earliest expiry first · Dates in India time</small></div>
          <small>Drive links open with your existing Google permissions.</small></header>
        ${rows.length ? rows.map(row => renderRow(s,row)).join("") : `<div class="bd-empty">${noRows}</div>`}
      </section>`;
    if (message) announce(s,message,false);
  }
  function announce(s,message,error=true) {
    const target = s.shell.querySelector("dialog [role=status]") || s.notice;
    target.hidden = false;
    target.textContent = message;
    target.className = error ? "bd-error" : "bd-notice";
    if (error) target.scrollIntoView({block:"nearest"});
  }
  function open(s,title,content,submit) {
    const dialog = document.createElement("dialog");
    dialog.className = "bd-dialog";
    dialog.setAttribute("aria-label",title);
    dialog.innerHTML = `<header class="bd-head"><h2>${esc(title)}</h2>${action("close","Close","","bd-link")}</header>
      <div class="bd-stack"><div role="status" hidden></div>${content}</div>`;
    dialog.oncancel = event => { if (s.saving) event.preventDefault(); };
    dialog.onclose = () => dialog.remove();
    dialog.onsubmit = event => {
      event.preventDefault();
      if (!s.saving && current === s) submit(new FormData(event.target),event.target);
    };
    s.shell.append(dialog);
    dialog.showModal();
    return dialog;
  }
  const fileRow = (doc={}) => `<div class="ag-doc-row">
    <label>Document name<input name="docName" maxlength="150" value="${esc(doc.title)}" required placeholder="Signed copy"></label>
    <label>Google Drive URL<input type="url" name="docURL" value="${esc(doc.url)}" maxlength="2048" placeholder="https://drive.google.com/…" required></label>
    ${action("removeDoc","Remove","","bd-link")}</div>`;
  function edit(s,row,renew) {
    const kind = row?.kind || s.filters.kind || kinds[0];
    const stage = row?.status || "Draft";
    const id = row?.accountId || s.filters.account || "";
    const old = row ? {agreementId:row.id,version:row.version} : {};
    const dialog = open(s,renew ? "Renew agreement" : row ? "Edit agreement" : "Add agreement",`
      <form class="bd-form">
        ${row ? `<div class="bd-full"><strong>${esc(s.companies.get(id))}</strong><small>Version ${row.version} · Updated by ${esc(row.updatedBy)} on ${date(row.updatedAt)}</small></div>` :
          `<div class="bd-full">${select("accountId","Account",[["","Choose account"],...accounts(s)],id,"required")}</div>`}
        <label class="bd-full">Agreement title<input name="title" value="${esc(row?.title)}" placeholder="e.g. Staffing services" maxlength="150" required></label>
        ${select("kind","Agreement type",kinds,kind)}
        ${select("status","Status",stages(kind),stage)}
        ${renew ? `<small class="bd-full">Current expiry ${date(row.expiryDate)}. Renew extends the same term with a later expiry. Update the Drive links if needed. For a separate successor, choose Add agreement with a new title.</small>` : ""}
        <label>Effective date<input type="date" name="startDate" ${renew ? "readonly" : ""} value="${esc(row?.startDate)}"></label>
        <label>Expiry date<input type="date" name="expiryDate" ${renew ? "required" : ""} value="${renew ? "" : esc(row?.expiryDate)}"></label>
        ${select("paymentTerms","Payment terms",[["","Not specified"],...terms],row?.paymentTerms)}
        ${select("engagementModel","Engagement model",[["","Not specified"],...models],row?.engagementModel)}
        <div class="bd-full bd-stack">
          <div><h3>Google Drive documents</h3>
            <small>Paste a link to a client file in Drive, Docs, Sheets or Slides. Anyone who can view this account sees the link. Keep files restricted in Drive. Saving a link never uploads a file or changes sharing.</small></div>
          <div class="bd-stack" data-docs>${(row?.documents || []).map(fileRow).join("")}</div>
          <div>${action("addDoc","Add Drive link")}</div>
        </div>
        ${footer(renew ? "Save renewal" : "Save agreement")}
      </form>`,(data,form) => {
        if (renew) {
          data.set("kind",row.kind);
          data.set("status",row.status);
        }
        const documents = data.getAll("docURL").map((url,i) => ({url,title:data.getAll("docName")[i]}));
        data.delete("docURL");
        data.delete("docName");
        if (renew && data.get("expiryDate") <= row.expiryDate) {
          form.elements.expiryDate.focus();
          return announce(s,"Choose an expiry later than " + date(row.expiryDate) + ".");
        }
        save(s,{action:renew ? "agreementRenew" : "agreementSave",accountId:id,...old,...Object.fromEntries(data),documents},
          renew ? "Renewal saved." : "Agreement saved.");
      });
    const fields = dialog.querySelector("form").elements;
    if (renew) fields.kind.disabled = fields.status.disabled = true;
    const dates = () => {
      fields.startDate.required = ["Signed","Approved"].includes(fields.status.value);
      fields.expiryDate.min = fields.startDate.value;
    };
    fields.kind.onchange = () => {
      fields.status.innerHTML = options(stages(fields.kind.value),fields.status.value);
      dates();
    };
    fields.status.onchange = fields.startDate.onchange = dates;
    dates();
    dialog.querySelector('[data-ag="addDoc"]').disabled = row?.documents.length >= 12;
  }
  function history(s,row) {
    open(s,"Agreement history",`<div><strong>${esc(s.companies.get(row.accountId))}</strong><small>Only the current version includes live document links.</small></div>
      <ol class="bd-timeline">${ [row,...row.history.slice().reverse()].map(item => `<li>
        <strong>v${item.version} · ${esc(item.title)}</strong>
        <small>${esc(item.updatedBy)} · ${date(item.updatedAt)} · ${esc(item.kind)}</small>
        <p>${esc(item.status)} · ${date(item.startDate)} to ${date(item.expiryDate)}</p>
        <small>${esc([item.paymentTerms,item.engagementModel].filter(Boolean).join(" · "))}
          · ${item.documentCount ?? item.documents.length} linked files</small>
      </li>`).join("")}</ol>`);
  }
  function follow(s,row) {
    const title = ((near(row) ? "Renew " : "Review ") + row.kind + " · " + row.title).slice(0,160);
    const existing = s.data.tasks.find(t => t.accountId === row.accountId && t.title === title && !t.completedAt);
    if (existing) return announce(s,"An open follow-up for this agreement is already due " + date(existing.dueDate) + ".",false);
    open(s,"Schedule follow-up",`<form class="bd-form">
      <strong class="bd-full">${esc(s.companies.get(row.accountId))} · ${esc(row.title)}</strong>
      <label class="bd-full">Task title<input name="title" value="${esc(title)}" required maxlength="160"></label>
      <label class="bd-full">Due date<input name="dueDate" type="date" required value="${day.format(Date.now())}"></label>
      <small class="bd-full">This adds an internal task to Tasks &amp; meetings. No message will be sent.</small>
      ${footer("Schedule task")}
    </form>`,data => save(s,{action:"task",accountId:row.accountId,kind:"Follow-up",...Object.fromEntries(data)},"Follow-up scheduled."));
  }
  async function save(s,body,notice) {
    if (s.saving) return;
    const dialog = s.shell.querySelector("dialog[open]");
    s.saving = true;
    s.revision++;
    dialog.inert = true;
    s.wrapper.setAttribute("aria-busy","true");
    try {
      const result = await s.request(body);
      if (s !== current) return;
      dialog.close();
      s.data = result;
      if (body.action.startsWith("agreement")) {
        if (body.kind !== s.filters.kind) s.filters.kind = "";
        if (body.accountId !== s.filters.account) s.filters.account = "";
        s.filters.state = "";
      }
      index(s);
      render(s,notice);
    } catch (e) {
      if (s === current) announce(s,e.message || "Could not save. Try again.");
    } finally {
      dialog.inert = false;
      s.saving = false;
      s.wrapper.removeAttribute("aria-busy");
    }
  }
  function index(s) {
    s.lastDay = day.format(Date.now());
    s.companies = new Map(s.data.accounts.map(a => [a.id,a.name]));
    if (!s.companies.has(s.filters.account)) s.filters.account = "";
  }
  async function refresh(s,background=false) {
    if (s.saving || s.loading || s.shell.querySelector("dialog")) return;
    const revision = s.revision;
    s.loading = true;
    if (!background) s.wrapper.setAttribute("aria-busy","true");
    try {
      const data = await s.request();
      if (current !== s || revision !== s.revision || s.shell.querySelector("dialog") || s.saving) return;
      s.notice.hidden = true;
      if (background && s.lastDay === day.format(Date.now()) && JSON.stringify(data.agreements) === JSON.stringify(s.data.agreements)
        && JSON.stringify(data.accounts) === JSON.stringify(s.data.accounts)
        && data.settings.renewalDays === s.data.settings.renewalDays) {
        s.data = data;
        return;
      }
      s.data = data;
      index(s);
      render(s);
    } catch (e) {
      if (current !== s || revision !== s.revision || s.shell.querySelector("dialog")) return;
      if (!s.data) s.shell.innerHTML = action("refresh","Try again");
      announce(s,e.message || "Could not load agreements.");
    } finally {
      s.loading = false;
      s.wrapper.removeAttribute("aria-busy");
    }
  }
  function click(s,event) {
    const node = event.target.closest("[data-ag]");
    if (!node || s.saving || s !== current) return;
    const {ag,id} = node.dataset;
    const row = s.data?.agreements.find(r => r.id === id);
    switch (ag) {
      case "refresh": return refresh(s);
      case "add": return edit(s);
      case "edit": return edit(s,row,false);
      case "renew": return edit(s,row,true);
      case "history": return history(s,row);
      case "follow": return follow(s,row);
      case "group": s.filters.state = id; return render(s);
      case "clear": s.filters = {account:"",kind:"",state:""}; return render(s);
      case "close": return node.closest("dialog").close();
      case "addDoc": {
        const list = s.shell.querySelector("[data-docs]");
        if (list.children.length === 12) return;
        list.insertAdjacentHTML("beforeend",fileRow());
        node.disabled = list.children.length >= 12;
        list.lastElementChild.querySelector("input").focus();
        return;
      }
      case "removeDoc":
        node.closest(".ag-doc-row").remove();
        s.shell.querySelector('[data-ag="addDoc"]').disabled = false;
    }
  }
  function unmount() {
    if (!current) return;
    clearInterval(current.timer);
    current.shell.querySelector("dialog[open]")?.close();
    current.wrapper.remove();
    current = null;
  }
  function mount({root,user,section,request,accountId}) {
    if (current && user.id === current.user.id && user.role === current.user.role &&
      section === current.section && root.contains(current.wrapper)) {
      current.request = request;
      return;
    }
    unmount();
    const wrapper = document.createElement("div");
    wrapper.className = "bd-workspace bd-stack ag-register";
    wrapper.innerHTML = '<div role="status" hidden></div><div class="bd-stack"><div class="bd-empty">Loading agreements…</div></div>';
    root.replaceChildren(wrapper);
    const s = {user,section,request,wrapper,revision:0,notice:wrapper.firstElementChild,shell:wrapper.lastElementChild,
      filters:{account:accountId || "",kind:"",state:""}};
    current = s;
    s.shell.addEventListener("click",event => click(s,event));
    s.shell.addEventListener("change",event => {
      const key = event.target.dataset.agFilter;
      if (key && !s.saving) {
        s.filters[key] = event.target.value;
        render(s);
        s.shell.querySelector(`[data-ag-filter="${key}"]`).focus({preventScroll:true});
      }
    });
    s.timer = setInterval(() => {
      if (!document.hidden && s.data && !s.shell.querySelector("select:focus")) refresh(s,true);
    },60000);
    return refresh(s);
  }
  window.AgodlyBDAgreements = {mount,unmount,reset:unmount};
})();
