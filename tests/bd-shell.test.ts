import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

test("BD navigation initializes before the first signed-out render and is role scoped on login", () => {
  const source = readFileSync("app.js", "utf8");
  const html = readFileSync("index.html", "utf8");
  const links = Array.from(html.matchAll(/data-section="(bd(?:-[a-z]+)?)"/g), match => match[1]);
  assert.equal(links.length, 9);
  // Run the real initialization order up to the first render, without a DOM or network.
  const run = source.replace("\ninitialize();", `
    leaveBDWorkspace();
    globalThis.sections = role => {
      auth = { token: "mock", user: { role }, isChecking: false };
      return [...getAllowedSectionsForCurrentUser()];
    };
  `);
  const ctx = { document: { getElementById: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: () => null }, sections: (_role: string): string[] => [] };
  runInNewContext(run, ctx);
  for (const role of ["BD Manager","BD Executive"]) {
    assert.deepEqual(Array.from(ctx.sections(role)),links);
  }
  for (const role of ["CEO","Managing Director"]) {
    const allowed = ctx.sections(role);
    assert.ok(links.every(tab => allowed.includes(tab)) && allowed.includes("revenue"));
  }
  for (const role of ["Admin","TA Manager","Recruiter","Viewer"]) {
    assert.equal(ctx.sections(role).some(tab => links.includes(tab) || tab === "revenue"),false);
  }
});
