import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import JSZip from "jszip";
import { randomBytes } from "node:crypto";
import { mockInbox, mockFolders } from "../lib/server/services/ingestion/mock-source";
import { offlineDriveSource, fixtureTransport } from "../lib/server/services/ingestion/drive-source";
import { isolatedText } from "../lib/server/services/ingestion/isolated-parser";
import { ReadOnlyDriveClient } from "../lib/server/services/drive/drive-client";
import { previewDriveFolders } from "../lib/server/services/drive/drive-preview";
import { checkDriveLedger } from "../lib/server/services/drive/drive-ledger";

test("Drive handoff rejects permission loss, revision changes, moved files and bad lengths", async () => {
  const files = await mockInbox();
  const source = files[0];
  for (const fault of ["permission","revision","folder","overrun","truncation"]) {
    let reads = 0;
    const fixture = fixtureTransport([source]);
    const transport: typeof fetch = async (input,init) => {
      const url = new URL(String(input));
      const response = await fixture(input,init);
      if (!url.pathname.endsWith("/"+source.id)) return response;
      if (url.searchParams.has("alt")) {
        if (fault === "overrun") return new Response(new Uint8Array(source.bytes.length+1));
        if (fault === "truncation") return new Response(new Uint8Array(3));
        return response;
      }
      if (++reads === 1) return response;
      const meta = await response.json();
      if (fault === "permission") return new Response(null,{status:403});
      if (fault === "revision") meta.version = "2";
      if (fault === "folder") meta.parents = ["mock-inbox-two"];
      return Response.json(meta);
    };
    const fetchInbox = offlineDriveSource(transport, () => ({uploadedByUserId:source.uploadedByUserId,uploadedAt:source.uploadedAt}));
    await assert.rejects(fetchInbox(), /unavailable|403|exceeded|Incomplete/);
  }
  const batch = Array.from({length:51},(_,i)=>({...source,id:"sample-batch-"+i}));
  await assert.rejects(offlineDriveSource(fixtureTransport(batch),()=>source)(),/50 files/);
  await assert.rejects(isolatedText(source.bytes,"docx",1),/within limits/);
  await assert.rejects(isolatedText(Buffer.alloc(10*1024*1024+1),"pdf"),/size outside/);
  const oversized = new JSZip();
  oversized.file("word/document.xml","example");
  for (let i=0; i<512; i++) oversized.file("entry-"+i,"");
  await assert.rejects(isolatedText(await oversized.generateAsync({type:"nodebuffer"}),"docx"),/within limits/);
  assert.match(await isolatedText(source.bytes,"docx"),/Avery Sample/);
});

test("recorded versions survive interrupted approval and a race between two Node processes", {timeout:60000}, async t => {
  const root = await mkdtemp(path.join(tmpdir(),"ats-h-test-"));
  await writeFile(path.join(root,"fixture-only"),"synthetic");
  const env = {AGODLY_DATA_DIR:root, AGODLY_TMP_DIR:root, AGODLY_MOCK_INGESTION:"true", AI_PROVIDER:"disabled",
    DATABASE_URL:"file:"+path.join(root,"mock-ingestion.sqlite"), AUTH_TOKEN_SECRET:randomBytes(40).toString("hex"),
    GOOGLE_DRIVE_DISCOVERY_ENABLED:"false", GOOGLE_DRIVE_INGESTION_ENABLED:"false", AI_EMAIL_SENDING_ENABLED:"false"};
  Object.assign(process.env,env);
  const {prisma} = await import("../lib/server/services/prisma.service");
  const {MockIngestionWorker} = await import("../lib/server/services/ingestion/worker");
  const {recoverInterruptedImports} = await import("../lib/server/services/ingestion/recovery");
  t.after(async () => {await prisma.$disconnect(); await rm(root,{recursive:true,force:true});});
  const ddl = (await readFile("prisma/migrations/0_init/migration.sql","utf8")).match(/CREATE TABLE "RuntimeState" [^;]*;/)?.[0];
  assert.ok(ddl);
  await prisma.$executeRawUnsafe(ddl);
  const executive = {id:"mock-exec",email:"mock-exec@agodly.com",name:"Demo",role:"Managing Director" as const,status:"Active"};
  const users = [executive,...mockFolders.map(f=>({id:f.ownerUserId,email:f.ownerUserId+"@agodly.com",role:"Recruiter",status:"Active"}))];
  await prisma.runtimeState.createMany({data:[
    {key:"mock-ingestion:sandbox",value:"synthetic-only-v1"}, {key:"app-state",value:{users}},
    {key:"candidate-store",value:{candidates:[]}}
  ]});
  const files = await mockInbox();
  const transport = fixtureTransport(files);
  const client = new ReadOnlyDriveClient(async () => "synthetic-only",transport);
  const preview = await previewDriveFolders(mockFolders,folder=>client.listFolder(folder));
  assert.equal((await checkDriveLedger(prisma,preview,executive.id,true)).added,8);
  const worker = new MockIngestionWorker();
  assert.equal((await worker.queue(executive)).length,0);
  const metadata = await prisma.runtimeState.findFirstOrThrow({where:{key:{startsWith:"drive-ingestion:v1:"}}});
  const where = {key:metadata.key};
  const original = metadata.value as {ownerUserId:string; status:string};
  for (const patch of [{status:"CLAIMED"}, {status:"UNKNOWN"}, {ownerUserId:"wrong-owner"}]) {
    await prisma.runtimeState.update({where,data:{value:{...original,...patch}}});
    await assert.rejects(worker.scan(executive),/Discovery and review disagree/);
    assert.equal((await worker.queue(executive)).length,0);
  }
  await prisma.runtimeState.update({where,data:{value:original}});
  const plan = await worker.preview(executive);
  assert.equal(plan.added,8);
  await worker.scan(executive,plan.previewId);
  const reviews = await worker.queue(executive);
  assert.equal(reviews.length,8);
  const row = reviews.find(r=>r.fileName==="fusion.docx")!;
  assert.equal(row.classification,"NEW");
  assert.equal(row.uploaderId,"mock-recruiter-a");
  const candidates = async () => (await prisma.runtimeState.findUniqueOrThrow({where:{key:"candidate-store"}})).value as {candidates:unknown[]};
  const run = async (count:number, crash=false) => {
    const workers = Array.from({length:count},()=>fork(path.resolve("scripts/phase-h-worker.ts"),crash?["--interrupt"]:[],{
      execArgv:["--import","tsx"], env:{...env,NODE_ENV:"test",PATH:process.env.PATH,TMPDIR:tmpdir(),HOME:root},
      stdio:["ignore","ignore","inherit","ipc"],timeout:20000
    }));
    try {
      const exits = workers.map(child=>once(child,"exit"));
      await Promise.all(workers.map((child,i)=>Promise.race([once(child,"message"),exits[i]]).then(([msg])=>assert.equal(msg,"ready"))));
      workers.forEach(child=>child.send("go"));
      return (await Promise.all(exits)).map(([code])=>code).sort();
    } finally { for (const child of workers) if (child.exitCode===null) child.kill(); }
  };
  assert.deepEqual(await run(1,true),[78]);
  assert.equal((await candidates()).candidates.length,0);
  assert.equal((await readdir(path.join(root,"resumes"))).length,1);
  assert.equal(await recoverInterruptedImports(),1);
  assert.equal(await recoverInterruptedImports(),0);
  assert.deepEqual(await run(2),[0,9]);
  assert.equal((await candidates()).candidates.length,1);
  assert.equal((await readdir(path.join(root,"resumes"))).length,1);
  assert.equal((await worker.scan(executive)).added,0);
  assert.equal((await checkDriveLedger(prisma,preview,executive.id,true)).added,0);
  assert.equal((await worker.queue(executive)).filter(r=>r.status==="IMPORTED").length,1);
  assert.equal(await prisma.runtimeState.count({where:{key:{startsWith:"mock-import:writing:"}}}),0);
});
