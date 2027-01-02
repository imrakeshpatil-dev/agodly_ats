import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

test("BD account lifecycle, access controls and management handoff", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "bd-workflow-"));
  const file = path.join(dir,"test.sqlite");
  Object.assign(process.env, { DATABASE_URL: "file:" + file, AGODLY_DATA_DIR: dir, ADMIN_PASSWORD: "",
    AI_PROVIDER: "disabled", AUTH_TOKEN_SECRET: randomBytes(40).toString("hex") });
  const db = new Database(file);
  const root = "prisma/migrations";
  for (const entry of (await readdir(root,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) db.exec(await readFile(path.join(root,entry.name,"migration.sql"),"utf8"));
  }
  db.close();
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("No external requests"); });
  const { prisma } = await import("../lib/server/services/prisma.service");
  const { hashPassword } = await import("../lib/server/utils/password");
  const { authService } = await import("../lib/server/services/auth.service");
  const { appStateStoreService } = await import("../lib/server/services/app-state-store.service");
  const bd = await import("../app/api/bd/route");
  const jobs = await import("../app/api/jobs/route");
  const status = await import("../app/api/jobs/[id]/status/route");
  const submissions = await import("../app/api/jobs/[id]/submissions/route");
  t.after(async () => { await prisma.$disconnect(); await rm(dir,{ recursive: true, force:true }); });
  const password = randomBytes(16).toString("hex");
  const passwordHash = hashPassword(password);
  const users = Object.entries({ md: "Managing Director", ceo:"CEO", admin:"Admin", lead:"BD Manager",
    a:"BD Executive", b:"BD Executive", outsider:"BD Executive", rec:"Recruiter", ta:"TA Manager", read:"Viewer" })
    .map(([id,role])=>({id,role,name:id,status:"Active",email:id+"@agodly.com",passwordHash,
      managerId:["a","b"].includes(id)?"lead":"md"}));
  const client = { id:"old", name:"Example Technology", industry:"Tech", owner:"Legacy contact", createdAt:"2025-01-01" };
  const candidate = { id:"person",name:"Private person",ownerUserId:"rec",assignedRecruiterId:"rec",uploadedByUserId:"rec",
    recruiter:"rec",stage:"Qualified",status:"ACTIVE",email:"private@example.test",parsedData:{resumeText:"Private CV"} };
  await prisma.client.create({data:{id:client.id,name:client.name}});
  await prisma.runtimeState.createMany({data:[
    {key:"app-state",value:{users,clients:[client],placements:[{revenue:12345678,cost:12341234}],activities:[]}},
    {key:"candidate-store",value:{candidates:[candidate]}},
    {key:"sheet-intake:client-links",value:[{alias:"ext",clientId:"old",draftIds:[]}]}
  ]});
  const original = ["MOCK-001","EXT","Integration Lead","","C2C","","","","","2","Open","","","India","#ERROR!"];
  await prisma.requirementSheetSource.create({data:{reqId:"MOCK-001",latest:original,original,rowNumber:2,issue:"Check rate"}});
  const tokens = new Map(await Promise.all(users.map(async u=>[u.id,(await authService.login(u.email,password))!.token] as const)));
  function request(who: string, data?: object) {
    return new Request("http://localhost/api/bd",{method:data?"POST":"GET",headers:{
      Authorization:"Bearer "+(tokens.get(who)||"invalid"),"Content-Type":"application/json"
    },body:data?JSON.stringify(data):undefined});
  }
  async function call(who:string,data?:object,expected=200) {
    const res = await (data?bd.POST:bd.GET)(request(who,data));
    assert.equal(res.headers.get("cache-control"),"private, no-store");
    const body=await res.json();
    assert.equal(res.status,expected,JSON.stringify(body.error));
    return body.data as Awaited<ReturnType<typeof import("../lib/server/services/business-development").businessDevelopment>>;
  }
  const create = {action:"createAccount",name:"North Example",website:"https://www.north.example.test",industry:"Retail"};
  const settings = {action:"settings",submissionHours:10,feedbackHours:36,dormantDays:60,renewalDays:21};
  const draft = {action:"draft",title:"Cloud Specialist",jobType:"C2C",workMode:"REMOTE",location:"India",
    openings:2,jdText:"Deploy cloud infrastructure",requiredSkills:["Cloud"]};
  const accountId = "client:old";
  const assign = { action:"updateAccount",accountId,ownerId:"a" };
  await t.test("read-only rollout, visible direct reports and exclusive management controls", async () => {
    await call("invalid",undefined,401);
    for (const id of ["admin","read","ta","rec"]) {
      await call(id,undefined,403);
      await call(id,create,403);
    }
    assert.equal((await call("md")).accounts[0].ownerId,"");
    assert.equal((await call("ceo")).requirements[0].status,"UNLINKED");
    assert.deepEqual((await call("lead")).users.map(u=>u.id).sort(),["a","b","lead"]);
    assert.deepEqual((await call("lead")).accounts,[]);
    assert.equal(await prisma.runtimeState.count({where:{key:"business-development:v1"}}),0);
    await call("lead",assign,404);
    await call("lead",settings,403);
    await call("md",{...settings,submissionHours:0},400);
    assert.equal((await call("ceo",settings)).settings.feedbackHours,36);
    await call("md",{...assign,ownerId:"rec"},403);
    await call("md",assign);
    assert.equal((await call("lead")).accounts.length,1);
    await call("lead",{...assign,ownerId:"outsider"},403);
    await call("a",{...assign,ownerId:"b"},403);
    await call("b",{action:"note",accountId,text:"Outside my scope"},404);
    await call("a",{...draft,accountId,title:"Integration Lead"},409);
    assert.equal(await prisma.job.count(),0);
    assert.deepEqual((await call("outsider")).events,[]);
  });

  await t.test("aliases, company websites, invalid stages and simultaneous requests",async()=>{
    for (const name of ["eXt","Example    TECHNOLOGY","Example-Technology"]) await call("b",{...create,name},409);
    await call("a",{...create,website:"javascript:alert(1)"},400);
    await call("a",{...create,stage:"Lost"},400);
    await call("a",{...create,expectedClose:"2026-02-30"},400);
    await call("a",{...create,stage:"ACTIVE"},400);
    const results=await Promise.all([bd.POST(request("a",create)),bd.POST(request("a",create))]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    await call("b",{...create,name:"New company",website:"north.example.test/info"},409);
    assert.equal((await call("a")).accounts.length,2);
    assert.deepEqual((await call("b")).accounts,[]);
  });

  const prospect = (await call("a")).accounts.find(row=>!row.clientId)!;
  const id = prospect.id;
  await t.test("contacts, task ownership, loss reason and cross-team isolation after reassignment",async()=>{
    const contact = {action:"contact",accountId:id,name:"Test contact",email:"example@example.test",phone:"",title:"CTO",decisionMaker:true};
    await call("a",contact);
    await call("a",contact,409);
    await call("a",{...contact,email:"invalid"},400);
    await call("a",{...contact,contactId:"missing"},404);
    await call("a",{action:"note",accountId:id,text:"Discuss new business"});
    const result=await call("a",{action:"task",accountId:id,kind:"Meeting",dueDate:"2026-01-01",title:"Discovery"});
    const task = {action:"completeTask",accountId:id,taskId:result.tasks[0].id};
    await call("a",{...task,accountId},404);
    await call("b",task,404);
    assert.ok((await call("lead",task)).tasks[0].completedAt);
    await call("a",task);
    const move = {action:"updateAccount",accountId:id,stage:"Lost"};
    await call("a",move,400);
    await call("a",{...move,lostReason:"Project deferred"});
    await call("lead",{...assign,accountId:id,ownerId:"b"});
    const old = await call("a");
    assert.ok(!JSON.stringify(old).includes("Test contact"));
    assert.equal(old.tasks.length,0);
    assert.ok(!old.events.some(e=>e.accountId===id));
    const current=await call("b");
    assert.equal(current.events.filter(e=>e.kind==="Completed").length,1);
    assert.equal(current.events.find(e=>e.kind==="Stage")?.actorId,"a");
    assert.equal(current.accounts[0].lostReason,"Project deferred");
    assert.equal(current.accounts[0].contacts.length,1);
  });

  await t.test("a stale browser or an unrelated ATS save cannot remove BD reporting access", async () => {
    const changed = users.map(user => user.id === "b" ? { ...user, managerId:"md", updatedAt:"2026-04-01T00:00:00Z" } : user);
    await appStateStoreService.updateState({users:changed});
    assert.equal((await call("lead")).accounts.some(a=>a.id===id),false);
    await appStateStoreService.updateState({users:users.map(u=>u.id==="b"?{...u,role:"Recruiter"}:u)});
    await appStateStoreService.updateState({activities:[]});
    assert.equal((await call("b")).accounts[0].id,id);
    assert.equal((await call("lead")).accounts.some(a=>a.id===id),false);
    assert.equal((await appStateStoreService.getUsers()).find(user=>user.id==="b")?.managerId,"md");
  });

  const payload = {...draft,accountId:id,minExperience:4,maxExperience:8,workingHours:"UK shift"};
  await t.test("onboarding creates a single canonical client and survives a stale ATS sync",async()=>{
    const stale = await appStateStoreService.getClients();
    await call("b",payload,409);
    const move={action:"updateAccount",accountId:id,stage:"Client onboarded"};
    await call("b",move);
    await call("b",{...move,stage:"Business generated"});
    assert.equal(await prisma.client.count(),2);
    await appStateStoreService.updateState({clients:stale});
    const clients=await appStateStoreService.getClients();
    assert.equal(clients.length,2);
    assert.equal(clients[1].industry,create.industry);
    assert.deepEqual(clients[0],client);
    assert.equal(clients[1].id,(await call("b")).accounts[0].clientId);
    await assert.rejects(appStateStoreService.updateState({clients:[{id:"duplicate",name:create.name}]}),/already onboarded/);
    assert.deepEqual((await prisma.requirementSheetSource.findFirst())?.latest,original);
  });

  await t.test("shared JD requires approval, prevents duplicate drafts and preserves recruiter credit",async()=>{
    await call("b",{...payload,status:"ACTIVE"},400);
    await call("b",{...payload,assignedRecruiterId:"rec"},400);
    const created=await call("b",payload);
    await call("b",{...payload,title:" cloud   SPECIALIST "},409);
    const job=await prisma.job.findFirstOrThrow();
    assert.equal(created.requirements[0].id,job.id);
    assert.equal(job.status,"DRAFT");
    assert.equal(job.visibilityScope,"RECRUITMENT_TEAM");
    assert.deepEqual([job.minExperience,job.maxExperience,job.workingHours],[4,8,"UK shift"]);
    assert.equal(job.createdByUserId,"b");
    assert.equal(job.assignedRecruiterId,null);
    assert.equal(job.ownerUserId,null);
    const visible = async (who:string) => (await (await jobs.GET(request(who))).json()).data.jobs.length;
    assert.equal(await visible("rec"),0);
    assert.equal(await visible("ta"),1);
    const params = {params:{id:job.id}};
    const approve = {status:"ACTIVE",reviewedRevision:job.updatedAt.toISOString()};
    assert.equal((await status.POST(request("b",approve),params)).status,403);
    const approved=await status.POST(request("ta",approve),params);
    assert.equal(approved.status,200,JSON.stringify(await approved.json()));
    assert.equal(await visible("rec"),1);
    const submit = () => submissions.POST(request("rec",{candidateId:candidate.id}),params);
    assert.equal((await submit()).status,201);
    assert.equal((await submit()).status,409);
    const expected=await prisma.requirementSubmission.findFirstOrThrow();
    assert.equal(expected.candidateOwnerUserId,"rec");
    assert.equal(expected.submittedByUserId,"rec");
    const sent=(await call("b")).requirements[0];
    assert.equal(sent.submissions,1);
    assert.ok(sent.pendingSince);
    const feedback={action:"feedback",accountId:id,jobId:job.id,outcome:"Rejected",text:"Additional experience needed"};
    await call("a",{...feedback,accountId},404);
    const after=await call("b",feedback);
    assert.equal(after.requirements[0].pendingSince,null);
    assert.equal(after.requirements[0].status,"ACTIVE");
    assert.equal(after.events.at(-1)?.outcome,"Rejected");
    assert.doesNotMatch(JSON.stringify(after),/Private person|Private CV|private@example|12345678|12341234|passwordHash|Legacy contact/);
    const pool = await prisma.runtimeState.findUniqueOrThrow({where:{key:"candidate-store"}});
    assert.equal((pool.value as {candidates: {ownerUserId: string}[]}).candidates[0].ownerUserId,"rec");
    assert.deepEqual(await prisma.requirementSubmission.findFirstOrThrow(),expected);
    assert.equal(network.mock.callCount(),0);
  });

  await t.test("targets, approved demand and Drive references respect live membership without changing recruitment", async () => {
    const snapshot = () => prisma.runtimeState.findMany({
      where: { key: { in: ["app-state","candidate-store","sheet-intake:client-links"] } }, orderBy: {key:"asc"}
    });
    const before = await snapshot();
    const job = await prisma.job.findFirstOrThrow();
    const submission = await prisma.requirementSubmission.findFirstOrThrow();
    const target = {
      action: "setTargets", ownerId:"a", period:"month", start:"2027-01-01", revision:0,
      goals:{ prospects:10, meetings:4, clients:2, requirements:3, closures:1, reactivations:null }
    };
    const agreement = {
      action:"agreementSave", accountId, title:"Sample terms", kind:"MSA", status:"Signed",
      startDate:"2026-04-01",expiryDate:"2027-03-31", paymentTerms:"Net 30",engagementModel:"Mixed",
      documents:[{title:"Signed copy",url:"https://drive.google.com/file/d/examplefile000123/view?usp=sharing"}]
    };
    for (const role of ["admin","rec","read","ta"]) {
      await call(role,target,403);
      await call(role,agreement,403);
    }
    await call("a",target,403);
    await call("lead",{...target,ownerId:"b"},403);
    await call("lead",{...target,ownerId:"lead"},403);
    await call("lead",{...target,ownerId:"outsider"},403);
    await call("lead",{...target,period:"year"},400);
    assert.equal((await call("lead",target)).targets.length,1);
    await call("ceo",target,409);
    const monthly=await call("a");
    assert.equal(monthly.targets[0].revision,1);
    assert.equal((await call("b")).targets.length,0);
    await call("ceo",{...target,start:"2026-04-01",period:"year"});
    assert.equal((await call("a")).targets.length,2);
    await call("b",agreement,404);
    await call("outsider",agreement,404);
    await call("a",{...agreement,ownerId:"b"},400);
    await call("a",{...agreement,action:"agreementRemove"},400);
    await call("a",{...agreement,documents:[{title:"External",url:"https://example.test/document"}]},400);
    const saved = (await call("a",agreement)).agreements[0];
    assert.equal(saved.documents[0].url,"https://drive.google.com/file/d/examplefile000123/view");
    assert.equal((await call("lead")).agreements[0].id,saved.id);
    await call("a",agreement,409);
    const renewal = {...agreement,agreementId:saved.id,version:1,action:"agreementRenew",expiryDate:"2028-03-31",documents:[]};
    await call("b",{...renewal,accountId:id},404);
    await call("outsider",renewal,404);
    const next=(await call("md",renewal)).agreements[0];
    await call("a",renewal,409);
    assert.equal(next.history.length,1);
    assert.equal(next.history[0].expiryDate,"2027-03-31");
    assert.equal(next.version,2);
    assert.doesNotMatch(JSON.stringify(next),/examplefile000123/);
    assert.deepEqual(await snapshot(),before);
    const achievements=(await call("ceo")).achievements;
    assert.deepEqual(achievements.filter(a=>a.accountId===id).map(a=>[a.ownerId,a.metric]).sort(), [
      ["a","meetings"],["a","prospects"],["b","clients"],["b","requirements"]
    ]);
    assert.equal(achievements.filter(a=>a.accountId===accountId).length,0);
    await call("md",{...assign,ownerId:"outsider"});
    for (const who of ["lead","a","b"]) {
      assert.doesNotMatch(JSON.stringify(await call(who)),/Sample terms|examplefile000123/);
    }
    assert.equal((await call("outsider")).agreements[0].version,2);
    await call("md",{...assign,accountId:id,ownerId:"a"});
    const reassigned=await call("md");
    assert.equal(reassigned.requirements.find(r=>r.id===job.id)?.ownerId,"b");
    assert.deepEqual(reassigned.achievements,achievements);
    assert.deepEqual(await prisma.job.findFirstOrThrow(),job);
    assert.deepEqual(await prisma.requirementSubmission.findFirstOrThrow(),submission);
    assert.deepEqual(await snapshot(),before);
    assert.equal(network.mock.callCount(),0);
  });
});
