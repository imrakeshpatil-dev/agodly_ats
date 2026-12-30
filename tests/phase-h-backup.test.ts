import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

test("offline rotation keeps the latest two verified snapshots and leaves unrelated files and live sessions alone", async t => {
  const root = await mkdtemp(path.join(tmpdir(),"ats-rotation-"));
  t.after(() => rm(root,{recursive:true,force:true}));
  const source = path.join(root,"fixture.sqlite");
  const db = new Database(source);
  t.after(() => db.close());
  db.exec("CREATE TABLE RuntimeState (key TEXT PRIMARY KEY, value TEXT)");
  db.prepare("INSERT INTO RuntimeState VALUES (?, ?)").run("auth-session:v2:fixture","dummy");
  db.prepare("INSERT INTO RuntimeState VALUES (?, ?)").run("candidate-store","0");
  const backup = path.join(root,"backups");
  const env: NodeJS.ProcessEnv = { NODE_ENV:"test",
    PATH:process.env.PATH, HOME:root, AGODLY_DATA_DIR:root, DATABASE_URL:"file:"+source,
    AGODLY_BACKUP_DIR:backup, AGODLY_BACKUP_RETENTION:"2"
  };
  for (const version of ["1","2","3"]) {
    db.prepare("UPDATE RuntimeState SET value=? WHERE key='candidate-store'").run(version);
    execFileSync(process.execPath,[path.resolve("scripts/backup-sqlite.mjs"),"--require-existing"],
      {cwd:root, env, timeout:15000});
    if (version === "1") await writeFile(path.join(backup,"unrelated.sqlite"),"untouched");
  }
  assert.equal(db.prepare("SELECT * FROM RuntimeState").all().length,2);
  const names = (await readdir(backup)).sort();
  assert.equal(names.pop(),"unrelated.sqlite");
  assert.equal(names.length,2);
  for (const [i,name] of names.entries()) {
    const file = path.join(backup,name);
    assert.equal((await stat(file)).mode & 0o777,0o600);
    const copy = new Database(file,{readonly:true,fileMustExist:true});
    try {
      assert.equal(copy.pragma("integrity_check",{simple:true}),"ok");
      assert.deepEqual(copy.prepare("SELECT * FROM RuntimeState").all(),[{key:"candidate-store",value:String(i+2)}]);
    } finally {copy.close();}
  }
});
