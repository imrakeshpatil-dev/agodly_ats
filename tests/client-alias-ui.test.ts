import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

const source = readFileSync("app.js", "utf8");
const handlers = ["resolveClientName", "jobClientSelection", "selectJobClient", "findById",
  "onSectionChange", "onSectionClick", "onSubmitRecord", "splitComma", "splitMultiDelimiter",
  "uniqueStringsLocal", "normalizeJobStatus"].map(name => {
  const start = source.search(new RegExp("^(?:async )?function " + name + "\\(", "m"));
  assert.notEqual(start, -1, name);
  return source.slice(start, source.indexOf("\n}", start) + 2);
}).join("\n");

const client = { id: "canonical", name: "Alpha Beta Company", owner: "Original", industry: "Services" };
const alias = { id: "duplicate", name: "ABC" };
const link = { alias: "abc", clientId: client.id };
function forms(initial: { id: string; name: string }[], clientAliases = [link]) {
  const clients = structuredClone(initial);
  const jobs: { clientId: string }[] = [];
  const draft = { clientId: "previous", saveError: "" };
  const alerts: string[] = [];
  const writes: string[] = [];
  const dataset = { entity: "" };
  let input = "";
  const context = createContext({
    state: { clients, jobs }, ui: { clientAliases, jobs: { draft, createStep: 3 } }, el: { recordDialog: { dataset } },
    FORM_SCHEMAS: { clients: [], jobs: [] }, getCurrentUser: () => ({ role: "TA Manager" }),
    canCurrentUserAccessFounderWorkspace: () => false, normalizeUserRole: String,
    prompt: () => input, alert: (text: string) => alerts.push(text), renderSection: () => {},
    FormData: class { entries() { return Object.entries({ name: input, clientId: input, owner: "New" }); } },
    uid: () => "new", todayISO: () => "2026-01-01", closeRecordDialog: () => {},
    recordActivity: (type: string) => writes.push(type), saveAndRender: () => writes.push("save"),
    saveAndRenderSyncNow: () => writes.push("sync")
  });
  runInContext(handlers, context);
  return {
    clients, jobs, alerts, writes, draft,
    inline(name: string) {
      input = name;
      context.onSectionClick({ target: { closest: () => ({ dataset: { action: "create-client-inline" } }) } });
    },
    select(value: string) {
      context.onSectionChange({ target: { value, matches: (s: string) => s === "[data-action='job-client']" } });
    },
    submit(entity: string, value: string) {
      input = value;
      dataset.entity = entity;
      return context.onSubmitRecord({ preventDefault() {} });
    }
  };
}

test("client forms reuse an approved alias or exact name without changing metadata or syncing a duplicate", async () => {
  for (const name of ["  aBc  ", " ALPHA   BETA  COMPANY ", "ＡＢＣ"]) {
    const view = forms([client]);
    await view.submit("clients", name);
    assert.match(view.alerts[0], /already exists/);
    view.inline(name);
    assert.equal(view.draft.clientId, client.id);
    assert.deepEqual(view.clients, [client]);
    assert.deepEqual(view.writes, []);
  }
});

test("job selections and legacy job forms map the alias to the existing client", async () => {
  const view = forms([alias, client]);
  view.select(alias.id);
  assert.equal(view.draft.clientId, client.id);
  for (const value of [alias.id, "ABC", client.name]) {
    await view.submit("jobs", value);
    assert.equal(view.jobs.at(-1)?.clientId, client.id);
  }
  assert.deepEqual(view.clients, [alias, client]);
});

test("stale or conflicting aliases and ambiguous names leave the selection and directory intact", async () => {
  for (const [initial, rules, name] of [
    [[], [link], alias.name],
    [[alias], [link], alias.name],
    [[client, alias], [link, { ...link, clientId: alias.id }], alias.name],
    [[client, { ...client, id: "other" }], [link], client.name]
  ] as const) {
    const view = forms([...initial], [...rules]);
    view.inline(name);
    await view.submit("clients", name);
    await view.submit("jobs", name);
    assert.equal(view.draft.clientId, "previous");
    assert.match(view.draft.saveError, /single client/);
    assert.deepEqual(view.clients, initial);
    assert.deepEqual(view.writes, []);
  }
});

test("unrelated names and unregistered abbreviations can still be created", async () => {
  const view = forms([client]);
  view.inline("ABC North");
  assert.deepEqual(view.clients.map(row => row.name), [client.name, "ABC North"]);
  const unlinked = forms([client], []);
  await unlinked.submit("clients", alias.name);
  assert.deepEqual(unlinked.clients.map(row => row.name), [client.name, alias.name]);
});
