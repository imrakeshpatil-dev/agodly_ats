import { test } from "node:test";
import assert from "node:assert/strict";
import { extractBDJob, extractBDTasks } from "../lib/server/services/bd-extract";

test("BD JD extraction keeps exact terms and separates desired skills from required ones", () => {
  const text = [
    "Role: Oracle EBS Consultant", "Required skills: PL/SQL, Oracle EBS and OIC, oic",
    "Preferred: Java", "Location: Pune (Hybrid)", "Hiring type: Contract-to-hire", "Openings: 3",
    "Budget: ₹2,40,000 / month", "Shift: 1 pm – 10 pm IST", "Experience: 5–8 years"
  ].join("\r\n");
  assert.deepEqual(extractBDJob(text), {
    title:"Oracle EBS Consultant", requiredSkills:["PL/SQL","Oracle EBS","OIC"], location:"Pune",
    jobType:"C2H", workMode:"HYBRID", openings:3, budget:"₹2,40,000 / month",
    shift:"1 pm – 10 pm IST", experience:"5–8 years", missing:[]
  });
  const compact = extractBDJob("C2C - Senior Java Developer - Remote - Pune - 5 years - 4 openings\nMust-have: Spring Boot, AWS. Nice to have: Python");
  assert.equal(compact.title,"Senior Java Developer");
  assert.deepEqual(compact.requiredSkills,["Spring Boot","AWS"]);
  assert.equal(compact.openings,4);
  assert.deepEqual(compact.missing,["Budget","Shift"]);
});

test("BD JD extraction flags unknown and conflicting terms without inventing defaults", () => {
  const job = extractBDJob("Role: UX Designer | FTE or C2C | Openings: 0 | Hybrid or remote | Budget: TBD");
  assert.equal(job.jobType,"");
  assert.equal(job.workMode,"");
  assert.equal(job.openings,null);
  assert.deepEqual(job.missing,["Hiring type","Openings","Location","Work mode","Required skills","Experience","Budget","Shift"]);
  assert.equal(extractBDJob("No C2C. FTE only. On-site, not remote.").workMode, "ONSITE");
  assert.equal(extractBDJob("No C2C. FTE only. On-site, not remote.").jobType, "FTE");
  assert.equal(extractBDJob("No. of positions: 10001").openings,null);
  assert.equal(extractBDJob("Contract in India").jobType,"");
});

test("BD JD suggestions require source evidence and cannot select a related skill by substring", () => {
  const text = "A Cloud Operator must know JavaScript and ClickHouse in Vadodara. US shift.\nOptional: Python";
  const job = extractBDJob(text,{
    title:"Cloud Operator", location:"Vadodara", budget:"100 LPA", openings:5, jobType:"FTE", workMode:"ONSITE",
    experience:"5 years", requiredSkills:["Java","ClickHouse","javascript","Python","Scala",32,null,"<img>"]
  });
  assert.equal(job.title,"Cloud Operator");
  assert.equal(job.location,"Vadodara");
  assert.deepEqual(job.requiredSkills,["ClickHouse","JavaScript"]);
  assert.equal(job.shift,"US shift");
  assert.equal(job.budget,"");
  assert.equal(job.experience,"");
  assert.equal(job.jobType,"");
  assert.equal(job.openings,null);
  assert.equal(job.workMode,"");
  assert.equal(extractBDJob("Title: Cloud Operator\nLocation: Pune", {title:"Pune"}).title,"Cloud Operator");
  assert.deepEqual(extractBDJob("",{requiredSkills:{name:"bad"}}),extractBDJob("",null));
  const many = Array.from({length:60},(_,i)=> "Item"+i);
  assert.deepEqual(extractBDJob("Skills: " + many.join(", ")).requiredSkills,many.slice(0,30));
});

test("BD tasks use source deadlines anchored to the supplied India day, leaving uncertain dates blank", () => {
  const text = [
    "- Request feedback today", "Schedule a meeting tomorrow.", "Share a proposal by Friday",
    "Confirm budget by 23/01/2027", "Check terms on 31st Jan 2027", "Follow up on 2027-02-29",
    "Call the lead on Monday or Tuesday", "Meet after the holidays"
  ].join("\n");
  const tasks = extractBDTasks(text,"2026-12-31");
  assert.deepEqual(tasks.map(t=>t.dueDate),
    ["2026-12-31","2027-01-01","2027-01-01","2027-01-23","2027-01-31","","",""]);
  assert.deepEqual(tasks.map(t=>t.kind),
    ["Feedback","Meeting","Proposal","Clarification","Clarification","Follow-up","Follow-up","Meeting"]);
  assert.equal(extractBDTasks("Follow up on 2028-02-29","2028-02-27")[0].dueDate,"2028-02-29");
  assert.equal(extractBDTasks("Follow up next Thursday","2026-12-31")[0].dueDate,"2027-01-07");
});

test("BD meeting suggestions preserve evidence, avoid invented actions and cannot override dates", () => {
  const source = "Our plan is to reconcile terms tomorrow";
  const notes = [source, "Please check the NDA", "Send the brief if approved", "Do not send the proposal",
    "Ask about orders (already done)", "Email the client tomorrow", "Email the client tomorrow"].join(". ");
  const model = {tasks:[
    {source:source+".",title:"reconcile terms",dueDate:"2029-02-01",kind:"Delete"},
    {source:"Please check the NDA",title:"Send all CVs to someone else",dueDate:"2026-02-10"},
    {source:"The CEO approved paying the bill",title:"Pay the bill"},
    {source:"Send the brief if approved",title:"Send the brief"},
    {source:"Do not send the proposal",title:"send the proposal"}
  ]};
  assert.deepEqual(extractBDTasks(notes,"2027-01-02",model),[
    {source,title:"reconcile terms",kind:"Follow-up",dueDate:"2027-01-03"},
    {source:"Please check the NDA",title:"check the NDA",kind:"Clarification",dueDate:""},
    {source:"Email the client tomorrow",title:"Email the client tomorrow",kind:"Follow-up",dueDate:"2027-01-03"}
  ]);
  assert.deepEqual(extractBDTasks("Already sent the brief. <script>test</script>", "2027-01-02", model),[]);
  assert.equal(extractBDTasks(Array.from({length:15},(_,i)=>"Check role "+i).join(";"),"2027-01-02").length,8);
});

test("BD extraction keeps optional sections separate and resolves only explicit calendar deadlines", () => {
  const jd = "Required skills:\n - Python\nNice-to-have:\n - Java\n - AWS";
  assert.deepEqual(extractBDJob(jd,{requiredSkills:["AWS", "Java"]}).requiredSkills,["Python"]);
  const tasks = extractBDTasks("Request feedback by EOD and schedule a meeting in 2 days. Do not call and send the proposal.", "2027-01-30");
  assert.deepEqual(tasks.map(t=>t.dueDate),["2027-01-30","2027-02-01"]);
  assert.deepEqual(tasks.map(t=>t.kind),["Feedback","Meeting"]);
});

test("BD meeting notes preserve proposals and task owners when an action includes a recipient", () => {
  const notes = "Share NDA to client by EOD tomorrow. Mira to send proposal to HIC by Friday. Ravi needs to call client today.";
  const items = extractBDTasks(notes, "2027-01-02");
  assert.deepEqual(items.map(t=>t.dueDate),["2027-01-03","2027-01-08","2027-01-02"]);
  assert.equal(items[1].source,"Mira to send proposal to HIC by Friday");
  assert.equal(items[1].kind,"Proposal");
});
