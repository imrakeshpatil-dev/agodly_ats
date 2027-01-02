// On-demand tools live in the existing BD dialogs. Nothing is stored in browser state.
(() => {
  "use strict";
  const years = value => {
    const m = String(value || "").match(/^(\d{1,2}(?:\.\d)?)(?:\s*(?:-|–|to)\s*(\d{1,2}(?:\.\d)?))?\+?\s*(?:years?|yrs?)?$/i);
    return m && +m[1] <= 80 && (!m[2] || (+m[2] >= +m[1] && +m[2] <= 80)) ? [m[1], m[2] || ""] : ["",""];
  };
  function create({s, button, field, dialog, badge, muted, esc, accountField, taskForm, kinds, facts, reportError, update, refreshAccount, active}) {
    const tool = (kind, title, key) => button("assist-" + kind, title, "assist", key, "bf-action");
    const notesButton = id => tool("notes", "Meeting notes", id);
    const accountButtons = a => `<div class="bf-tools"><div class="bd-actions">${tool("brief", "Client brief", a.id)}
      ${notesButton(a.id)}${tool("followup", "Draft follow-up", a.id)}${tool("proposal", "Draft proposal", a.id)}</div>
      ${muted("Drafts stay here. Outgoing messages require Rakesh’s written approval.")}</div>`;
    const poolButton = j => ["DRAFT","ACTIVE"].includes(j.status) && !j.closedAt ?
      `<div class="bf-tools">${tool("pool", "Check candidate pool", j.id)}<div role="status" data-bf-output>
      ${muted("See matching and recently confirmed availability ranges. Candidate details stay with recruitment.")}</div></div>` : "";
    const localChoice = `<label class="bd-check"><input type="checkbox" data-bf-local>Use local checks only</label>
      ${muted("AI uses the text you enter. Remove names, contact information and confidential details first.")}`;
    const jobButton = () => `<div class="bd-full bf-tools"><div class="bd-actions">${tool("jd", "Extract JD details")}</div>
      ${localChoice}<div data-bf-output role="status" hidden></div></div>`;
    const label = (result, local) => result.assisted ? badge("AI assisted", "violet") :
      badge(local ? "Local checks" : "Local fallback", "gold") + (local ? "" : muted("No usable AI suggestion. Showing the local result."));
    const clean = title => title.trim().toLowerCase().replace(/\s+/g," ");
    const existing = (accountId, title, dueDate) => s.data.tasks.some(t => !t.completedAt &&
      t.accountId === accountId && clean(t.title) === clean(title) && t.dueDate === dueDate);

    async function preview(modal, trigger, input, render) {
      const target = modal.querySelector("[data-bf-output]");
      if (trigger.disabled || !active(modal)) return;
      const local = !!modal.querySelector("[data-bf-local]")?.checked;
      const controls = [...modal.querySelectorAll('[data-bf-local], [name=accountId], [name=jdText], [name=meetingText], [type=submit]'), trigger]
        .filter(el => !el.disabled);
      controls.forEach(el => { el.disabled = true; });
      modal.querySelector("[data-message]").hidden = true;
      target.hidden = false;
      target.textContent = input.kind === "pool" ? "Checking eligible profiles…" : "Preparing suggestions…";
      try {
        const result = await s.request({action:"assist", ...input, ...(input.kind === "pool" ? {} : {local})});
        if (!active(modal)) return;
        target.innerHTML = "";
        render(target, result, label(result,local));
        target.scrollIntoView({block:"nearest"});
      } catch (error) {
        if (!active(modal)) return;
        target.textContent = error.message || "Unable to get suggestions. Please try again.";
      } finally {
        if (active(modal)) controls.forEach(el => { el.disabled = false; });
      }
    }

    function bindJob(modal) {
      const form = modal.querySelector("form");
      // A second JD clears only values supplied by extraction. Never clobber an edit.
      const reset = () => {
        const output = modal.querySelector("[data-bf-output]");
        output.hidden = true;
        output.replaceChildren();
        for (const node of form.querySelectorAll("[data-bf-filled]")) {
          node.value = "";
          delete node.dataset.bfFilled;
        }
      };
      form.addEventListener("input", e => {
        const node = e.target;
        if (["jdText","accountId"].includes(node.name)) return reset();
        if (!node.name) return;
        delete node.dataset.bfFilled;
        node.dataset.bfEdited = "true";
      });
    }

    function job(modal, node) {
      const form = modal.querySelector("form").elements;
      const accountId = form.accountId.value, text = form.jdText.value.trim();
      if (!accountId || !text) return reportError("Choose a client and paste the job description first.");
      return preview(modal, node, { kind:"jd", accountId, text }, (target, result, mode) => {
        const f = result.fields;
        const [minExperience, maxExperience] = years(f.experience);
        const values = { title:f.title, jobType:f.jobType, openings:f.openings, workMode:f.workMode,
          location:f.location, requiredSkills:f.requiredSkills.join(", "), minExperience, maxExperience, workingHours:f.shift };
        const conflicts = [];
        for (const [key, value] of Object.entries(values)) {
          const input = form.namedItem(key);
          if (input.dataset.bfEdited || (input.value && key !== "openings" && !input.dataset.bfFilled)) {
            if (value && input.value !== String(value)) conflicts.push([input.labels[0].innerText.replace("*","").trim(),value]);
            continue;
          }
          input.value = String(value ?? "").slice(0, input.maxLength > 0 ? input.maxLength : undefined);
          input.dataset.bfFilled = "true";
        }
        target.innerHTML = `<div class="bd-stack">${mode}
          ${f.missing.length ? `<strong>Confirm with the client</strong><div class="bd-actions">${f.missing.map(name=>badge(name, "gold")).join("")}</div>` : "<strong>Review the extracted details</strong>"}
          ${facts([["Experience",f.experience],["Budget in JD",f.budget],["Shift",f.shift]])}
          ${conflicts.length ? "<strong>Kept your edits. The JD suggests</strong>" + facts(conflicts) : ""}
          ${muted("Check all fields before submitting. Budget stays in the original JD for management review.")}</div>`;
      });
    }

    function notes(id) {
      const modal = dialog("Meeting notes", `<div class="bd-form">${accountField(s.data.accounts,id)}
        ${field("meetingText","Notes","",{rows:6,max:8000,full:true,hint:"Confirm the hiring timeline tomorrow. Request interview feedback by Friday."})}
        <div class="bf-tools bd-full">${localChoice}${tool("meeting", "Find follow-ups")}</div></div>
        <small>Review each suggestion and its due date in India time. Only saved tasks become internal reminders.</small>
        <div data-bf-output role="status" class="bd-stack" hidden></div>`);
      const output = modal.querySelector("[data-bf-output]");
      modal.addEventListener("input", e => {
        if (["accountId","meetingText"].includes(e.target.name)) {
          output.replaceChildren();
          output.hidden = true;
        }
      });
      const saved = new Set();
      modal.addEventListener("close", () => saved.forEach(refreshAccount), {once:true});
      modal.addEventListener("submit", async event => {
        event.preventDefault();
        const form = event.target;
        if (s.saving || !active(modal)) return;
        const accountId = form.dataset.bfTask;
        const title = form.elements.title.value.trim(), dueDate = form.elements.dueDate.value;
        if (!title || !dueDate) return reportError("Enter a task and due date.");
        if (existing(accountId,title,dueDate)) return reportError("This follow-up is already open for this date.");
        const data = { action:"task", accountId, title, dueDate, kind:form.elements.kind.value };
        const controls = [...modal.querySelectorAll("button,input,select,textarea")].filter(el => !el.disabled);
        controls.forEach(el => { el.disabled = true; });
        s.saving = true;
        modal.querySelector("[data-message]").hidden = true;
        try {
          const fresh = await s.request(data);
          if (!active(modal)) return;
          update(fresh);
          saved.add(accountId);
          form.replaceWith(Object.assign(document.createElement("strong"), {textContent:"Saved · " + title}));
        } catch (error) {
          if (active(modal)) reportError(error.message || "Could not save this follow-up.");
        } finally {
          s.saving = false;
          controls.forEach(el => { el.disabled = false; });
        }
      });
    }

    function meeting(modal, node) {
      const accountId = modal.querySelector("[name=accountId]").value;
      const text = modal.querySelector("[name=meetingText]").value.trim();
      if (!accountId || !text) return reportError("Choose an account and paste your notes first.");
      return preview(modal, node, {kind:"meeting",accountId,text}, (target, result, mode) => {
        const rows = result.suggestions.map(t => {
          if (existing(accountId,t.title,t.dueDate)) return muted("Already open · " + t.title);
          return `<form class="bd-form bf-tools" data-bf-task="${esc(accountId)}">
            <div class="bd-full">${muted("From your notes · “" + t.source + "”")}</div>
            ${field("title","Task",t.title,{required:true,full:true})}
            ${field("kind","Type",t.kind,{list:kinds,required:true})}
            ${field("dueDate","Due date (IST)",t.dueDate,{type:"date",required:true})}
            <div class="bd-actions bd-full"><button class="bd-button bd-primary" type="submit" data-bf-save>Save task</button>
            ${button("assist-dismiss","Dismiss")}</div></form>`;
        });
        target.innerHTML = mode + (rows.join("") || muted("No clear actions found. Try one action per line, or add a task manually."));
      });
    }

    function compose(kind, id) {
      const brief = kind === "brief";
      const title = {brief:"Client brief", followup:"Draft follow-up", proposal:"Draft proposal"}[kind];
      const modal = dialog(title, `<strong>${esc(s.accounts.get(id).name)}</strong>
        ${muted(brief ? "Based on this account’s hiring history and stage." : "Review and edit before sharing. Rakesh’s written approval is required. Nothing is sent or saved here.")}
        <div data-bf-output class="bd-stack" role="status"></div>
        <div class="bd-actions">${button("assist-retry","Try again","refresh",kind)}</div>`);
      const retry = modal.querySelector("[data-bd=assist-retry]");
      function load() {
        return preview(modal, retry, {kind,accountId:id}, (target, result, mode) => {
          retry.hidden = true;
          if (brief) {
            target.innerHTML = mode + "<h3>Account history</h3><p>" + esc(result.summary) +
              "</p><h3>Suggested next step</h3><p>" + esc(result.next) + "</p>" + button("assist-next","Review task","plus",id);
            target.querySelector("[data-bd=assist-next]").addEventListener("click", () => taskForm(id, "Follow-up", result.next));
          } else {
            target.innerHTML = mode + field("subject","Subject",result.subject,{full:true,max:240}) +
              field("body","Draft",result.body,{rows:10,full:true,max:4000}) +
              '<div class="bd-actions">' + button("assist-copy","Copy draft","note") + '<small data-bf-copied></small></div>';
          }
        });
      }
      retry.addEventListener("click", load);
      return load();
    }

    function open(kind, id, modal, trigger) {
      if (kind === "notes") return notes(id);
      if (kind === "meeting") return meeting(modal, trigger);
      if (kind === "dismiss") return trigger.closest("form").remove();
      if (kind === "jd") return job(modal, trigger);
      if (kind === "pool") {
        const j = s.jobs.get(id);
        return preview(modal, trigger, {kind,accountId:j.accountId,jobId:id}, (target, result) => {
          target.innerHTML = facts([["Matching profiles",result.band],["Recently confirmed",result.confirmedBand],["Skills checked",result.skillCount]]) +
            muted(result.basis + " The 0–4 range includes zero.") + "<strong>" + esc(result.nextStep) + "</strong>";
        });
      }
      if (["brief","followup","proposal"].includes(kind)) return compose(kind,id);
      if (kind === "copy") {
        const body = modal.querySelector("[name=body]");
        const value = modal.querySelector("[name=subject]").value + "\n\n" + body.value;
        const status = modal.querySelector("[data-bf-copied]");
        if (!navigator.clipboard?.writeText) { body.select(); status.textContent = "Select and copy the text manually."; return; }
        navigator.clipboard.writeText(value).then(() => { status.textContent = "Copied"; }, () => {
          if (active(modal)) { body.select(); status.textContent = "Select and copy the text manually."; }
        });
      }
    }

    return { open, accountButtons, notesButton, poolButton, jobButton, bindJob };
  }
  globalThis.AgodlyBDAssist = { create };
})();
