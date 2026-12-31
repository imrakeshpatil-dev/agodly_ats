import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";

test("Private ATS repository with synthetic files only", async t => {
  const root=await mkdtemp(path.join(tmpdir(),"cv-backup-"));
  const folder="private_folder";
  Object.assign(process.env,{
    AGODLY_DATA_DIR:root, DATABASE_URL:"file:"+path.join(root,"backup-test.sqlite"),
    AGODLY_MOCK_INGESTION:"false",AGODLY_CV_DRIVE_ENABLED:"true",AGODLY_CV_DRIVE_FOLDER_ID:folder,
    AGODLY_CV_DRIVE_GRANT_PATH:"",AI_PROVIDER:"disabled",AUTH_TOKEN_SECRET:"test-only-synthetic-signing-secret-12345"
  });
  const network=t.mock.method(globalThis,"fetch",async()=>{throw Error("Network blocked");});
  const {prisma}=await import("../lib/server/services/prisma.service");
  t.after(async()=>{await prisma.$disconnect();await rm(root,{recursive:true,force:true});});
  const ddl=(await readFile("prisma/migrations/0_init/migration.sql","utf8")).match(/CREATE TABLE "RuntimeState" [^;]*;/)?.[0];
  assert.ok(ddl);
  await prisma.$executeRawUnsafe(ddl);
  const {stageOriginals,copyNext,backupSummary,restoreOriginal,bindOriginal}=await import("../lib/server/services/drive/cv-backup");
  const {verifyPrivateFolder,readGrant}=await import("../lib/server/services/drive/personal-vault");
  const {existingCVs}=await import("../lib/server/services/drive/existing-cvs");
  const staff={id:"one",name:"Demo",email:"one@example.invalid",role:"Recruiter" as const,status:"Active"};
  const peer={...staff,id:"two",email:"two@example.invalid"};
  const boss={...staff,id:"boss",email:"boss@example.invalid",role:"CEO" as const};
  const state=prisma.runtimeState;
  await state.create({data:{key:"app-state",value:{users:[staff,peer,boss]}}});
  const cv={originalname:"test.pdf",buffer:Buffer.from("%PDF-sample")};
  const count=(key:string)=>state.count({where:{key:{startsWith:key}}});
  await t.test("Only a private writable folder and active accounts qualify",async()=>{
    const item={id:folder,mimeType:"application/vnd.google-apps.folder",trashed:false,shared:false,ownedByMe:true,capabilities:{canAddChildren:true}};
    const verify=(changes:object)=>verifyPrivateFolder(folder,"test",async()=>Response.json({...item,...changes}));
    await verify({});
    for(const bad of [{shared:true},{trashed:true},{ownedByMe:false},{capabilities:{}},{id:"other"}]) await assert.rejects(verify(bad));
    await assert.rejects(readGrant());
    await assert.rejects(stageOriginals({...staff,id:"disabled"},[cv],"single"));
    await assert.rejects(stageOriginals(staff,[cv],"ats"));
    await assert.rejects(existingCVs(staff));
    assert.deepEqual(await stageOriginals(staff,[{...cv,originalname:"sheet.csv"}],"bulk"),[]);
    await state.create({data:{key:"mock-ingestion:sandbox",value:true}});
    await assert.rejects(stageOriginals(staff,[cv],"single"));
    await state.delete({where:{key:"mock-ingestion:sandbox"}});
    assert.equal(await count("cv-"),0);
  });
  await t.test("One original per digest, one receipt per recruiter, retry and recovery",async()=>{
    const [hash]=await stageOriginals(staff,[cv],"historical","batch-000");
    await stageOriginals(staff,[cv],"historical","batch-000");
    await stageOriginals(peer,[cv],"historical","batch-000");
    await assert.rejects(stageOriginals(staff,[{...cv,buffer:Buffer.from("changed")}],"historical","batch-000"),/changed/);
    assert.equal(await count("cv-source:"),2);
    assert.equal(await count("cv-outbox:"),1);
    await bindOriginal("a","demo.pdf",cv.buffer);
    assert.deepEqual(await restoreOriginal("a","demo.pdf"),cv.buffer);
    assert.equal(await restoreOriginal("b","demo.pdf"),undefined);
    let allocated=0;
    const ids:string[]=[];
    const connect=async()=>({
      allocate:async()=>{allocated++;return "stored_object";},
      preserve:async(id:string,_file:string,bytes:Buffer)=>{
        ids.push(id);assert.deepEqual(bytes,cv.buffer);
        if(ids.length===1) throw Error("Dropped response");
      },read:async()=>cv.buffer
    });
    assert.equal(await copyNext(connect),false);
    assert.equal(await count("cv-outbox:"),1);
    assert.deepEqual(await backupSummary(),{verified:0,pending:0,attention:1});
    const where={key:"cv-backup:v1:"+hash};
    const {value}=await state.findUniqueOrThrow({where});
    await state.update({where,data:{value:{...value as object,due:0}}});
    assert.equal(await copyNext(connect),true);
    assert.equal(await copyNext(connect),false);
    assert.equal(allocated,1);
    assert.deepEqual(ids,["stored_object","stored_object"]);
    assert.equal(await count("cv-outbox:"),0);
    assert.deepEqual(await backupSummary(),{verified:1,pending:0,attention:0});
  });
  await t.test("Preview checks active ATS versions and refuses changed files before staging",async()=>{
    const dir=path.join(root,"resumes");
    await mkdir(dir);
    await writeFile(path.join(dir,"one.pdf"),"%PDF-one");
    await writeFile(path.join(dir,"two.docx"),"demo");
    await symlink(path.join(dir,"one.pdf"),path.join(dir,"link.pdf"));
    const current={id:"candidate-a",status:"ACTIVE",resumeUrl:path.join(dir,"one.pdf")};
    const records={candidates:[
      {...current,parsedData:{resumeVersions:[{storedFileName:"two.docx"},{storedFileName:"one.pdf"}]}},
      {...current,id:"deleted",status:"DELETED"},{...current,id:"merged",mergedInto:"candidate-a"},
      {...current,id:"absent",resumeUrl:""},{...current,id:"link",resumeUrl:path.join(dir,"link.pdf")},
      {...current,id:"external",resumeUrl:"https://example.invalid/one.pdf"},
      {...current,id:"missing",resumeUrl:path.join(dir,"missing.pdf")}
    ]};
    await state.create({data:{key:"candidate-store",value:records}});
    const plan=await existingCVs(boss);
    assert.deepEqual(plan,{fingerprint:plan.fingerprint,versions:2,distinct:2,missing:1,unreadable:3,queued:false});
    await writeFile(path.join(dir,"one.pdf"),"%PDF-updated");
    await assert.rejects(existingCVs(boss,plan.fingerprint),/Preview again/);
    assert.equal(await count("cv-outbox:"),0);
    const fresh=await existingCVs(boss);
    await existingCVs(boss,fresh.fingerprint);
    await existingCVs(boss,fresh.fingerprint);
    assert.equal(await count("cv-outbox:"),2);
    assert.equal(await count("cv-source:"),4);
    assert.deepEqual((await state.findUniqueOrThrow({where:{key:"candidate-store"}})).value,records);
  });
  await t.test("Historical imports keep the first recruiter and hold incomplete CVs",async()=>{
    const {bulkUploadService}=await import("../lib/server/services/bulk-upload.service");
    const {mockInbox}=await import("../lib/server/services/ingestion/mock-source");
    const inbox=await mockInbox();
    const file=(index:number)=>({originalname:inbox[index].name,buffer:inbox[index].bytes} as Express.Multer.File);
    await state.update({where:{key:"candidate-store"},data:{value:{candidates:[]}}});
    const run=async(actor:typeof staff,index:number)=>{
      const files=[file(index)];
      await stageOriginals(actor,files,"historical");
      return bulkUploadService.processFiles(files,actor,{historical:true});
    };
    const first=await run(staff,0);
    assert.equal(first.summary.addedCandidates,1,JSON.stringify(first.results));
    assert.equal(first.addedCandidates[0].ownerUserId,staff.id);
    assert.equal(first.addedCandidates[0].parsedData?.availabilityVerified,false);
    assert.equal((await run(peer,2)).summary.duplicateCandidates,1);
    assert.equal((await run(peer,5)).summary.failed,1);
    const store=(await state.findUniqueOrThrow({where:{key:"candidate-store"}})).value as {candidates:{ownerUserId:string}[]};
    assert.equal(store.candidates.length,1);
    assert.equal(store.candidates[0].ownerUserId,staff.id);
    assert.equal(await count("cv-outbox:"),4);
  });
  assert.equal(network.mock.callCount(),0);
});
