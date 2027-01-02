import assert from "node:assert/strict";
import { test } from "node:test";
import type { Prisma } from "@prisma/client";
import { agreementState, bdAgreements } from "../lib/server/services/bd-agreements";

const actor = {id:"a",name:"Executive A",role:"BD Executive"};
const access = {accounts:[{id:"acme"}],settings:{renewalDays:30}};
const url = "https://drive.google.com/file/d/ABC-1234_k567/view";
const create = {
  action:"agreementSave",title:"Example",kind:"NDA",status:"Signed",startDate:"2024-01-01",expiryDate:"",
  paymentTerms:"Net 30",engagementModel:"C2C",accountId:"acme",
  documents:[{title:"Signed copy",url:url+"?usp=drive_link&resourcekey=not-kept#x"}]
};
function store() {
  let result: {value:unknown} | null = null;
  const tx = {runtimeState:{
    async findUnique() { return structuredClone(result); },
    async upsert({create}:{create:{value:unknown}}) { result=structuredClone(create); }
  }} as unknown as Prisma.TransactionClient;
  return { tx, value:()=>result };
}

test("Agreement boundaries include the expiry day and the configured renewal window",()=>{
  const item = {status:"Signed" as const,startDate:"2024-02-01",expiryDate:"2024-02-29"};
  assert.equal(agreementState(item,"2024-01-31",30),"Scheduled");
  assert.equal(agreementState(item,"2024-02-01",27),"Active");
  assert.equal(agreementState(item,"2024-02-01",28),"Expiring");
  assert.equal(agreementState(item,"2024-02-29",1),"Expiring");
  assert.equal(agreementState(item,"2024-03-01",30),"Expired");
  assert.equal(agreementState({...item,status:"Approved",expiryDate:""},"2024-03-01",30),"Active");
  for(const status of ["Draft","Awaiting signature","Terminated","Declined","Submitted"] as const)
    assert.equal(agreementState({...item,status},"2024-03-01",30),status);
});

test("Visible accounts only, strict versions and previous documents stay private after renewal",async t=>{
  const network=t.mock.method(globalThis,"fetch",()=>{throw Error("Unexpected network access");});
  const {tx,value}=store();
  const team={...access,accounts:[{id:"acme"},{id:"beta"}]};
  const other={...access,accounts:[{id:"beta"}]};
  const lead={...actor,id:"lead",role:"BD Manager",name:"Manager"};
  const post=(body?:object)=>bdAgreements(tx,actor,access,body);
  assert.deepEqual((await post()).agreements,[]);
  assert.equal(value(),null);
  for(const role of ["Admin","Recruiter","Viewer","TA Manager"])
    await assert.rejects(bdAgreements(tx,{...actor,role},team),{statusCode:403});
  const first=(await post(create)).agreements[0];
  assert.equal(first.documents[0].url,url);
  assert.equal(first.state,"Active");
  assert.equal(first.version,1);
  assert.deepEqual(first.history,[]);
  const update={...create,agreementId:first.id,version:1,documents:[],expiryDate:"2035-06-30"};
  await assert.rejects(post({...create,title:" EXAMPLE "}),{statusCode:409});
  await assert.rejects(post({...create,accountId:"beta"}),{statusCode:404});
  await assert.rejects(bdAgreements(tx,lead,other,update),{statusCode:404});
  await assert.rejects(bdAgreements(tx,lead,team,{...update,accountId:"beta"}),{statusCode:404});
  await assert.rejects(post({...update,version:undefined}),{statusCode:400});
  const next=(await bdAgreements(tx,lead,team,update)).agreements[0];
  assert.equal(next.history[0].documentCount,1);
  assert.equal(next.history[0].updatedBy,actor.name);
  assert.equal(next.history[0].expiryDate,"");
  assert.equal(next.updatedBy,lead.name);
  assert.equal(next.version,2);
  assert.equal(JSON.stringify(next).includes(url),false);
  await assert.rejects(post(update),{statusCode:409});
  const vendor = {...create,kind:"Vendor registration",status:"Submitted",accountId:"beta"};
  const all = (await bdAgreements(tx,lead,team,vendor)).agreements;
  assert.equal(all.length,2);
  assert.equal(all[1].state,"Submitted");
  assert.deepEqual((await bdAgreements(tx,actor,other)).agreements,[all[1]]);
  assert.deepEqual((await post()).agreements,[next]);
  assert.equal(network.mock.callCount(),0);
});

test("Strict agreement fields, dates, Drive-only view links and duplicate detection",async()=>{
  const {tx,value}=store();
  const post=(fields:object)=>bdAgreements(tx,actor,access,{...create,...fields});
  for(const fields of [
    {status:"Approved"},{kind:"Vendor registration"},{startDate:""},{expiryDate:"2025-02-29"},
    {expiryDate:"2023-11-30"},{actorId:"lead"},{paymentTerms:"$5,000"},{version:1},
    {action:"agreementDelete"},{documents:Array(13).fill({title:"File",url})}
  ]) await assert.rejects(post(fields),{statusCode:400});
  for(const bad of ["javascript:alert(1)",url.replace("https:","http:"),url.replace(".com/",".com.example/"),
    url.replace(".com/",".com@elsewhere.test/"),"https://drive.google.com/drive/folders/ABC123456789",
    "https://drive.google.com/file/d/ABC123456789/../other","https://drive.google.com/redirect?q=x",
    "https://docs.google.com/document/d/abc/edit","https://docs.google.com/document/d/ABC123456789/export"])
    await assert.rejects(post({documents:[{url:bad,title:"File"}]}),{statusCode:400});
  await assert.rejects(post({documents:[...create.documents,{title:"Duplicate",url:"https://drive.google.com/open?id=ABC-1234_k567"}]}),{statusCode:409});
  assert.equal(value(),null);
  const docs = ["document","spreadsheets","presentation"].map((title,index)=>({
    title,url:"https://docs.google.com/"+title+"/u/0/d/ABC123456789"+index+"/edit?usp=sharing"
  }));
  const item = (await post({documents:docs})).agreements[0];
  for (const file of item.documents) assert.match(file.url,/\/preview$/);
});

test("Renewals extend existing coverage, successors keep separate terms",async()=>{
  const {tx}=store();
  const post=(fields:object)=>bdAgreements(tx,actor,access,{...create,...fields});
  const first=(await post({expiryDate:"2030-09-30"})).agreements[0];
  const renew={action:"agreementRenew",agreementId:first.id,version:1,expiryDate:"2031-09-30"};
  for (const changes of [{startDate:"2030-10-01"},{status:"Draft"},{kind:"MSA"},{expiryDate:"2030-09-30"},{expiryDate:""}])
    await assert.rejects(post({...renew,...changes}),{statusCode:400});
  const next=(await post(renew)).agreements[0];
  assert.equal(next.startDate,create.startDate);
  assert.equal(next.expiryDate,"2031-09-30");
  assert.equal(next.history[0].expiryDate,"2030-09-30");
  const result=await post({title:"Successor",startDate:"2031-10-01"});
  assert.equal(result.agreements.length,2);
  assert.deepEqual(result.agreements[0],next);
});
