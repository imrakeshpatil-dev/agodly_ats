import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { AppError } from "../../middleware/error.middleware";
import type { AuthUser } from "../auth.service";
import { prisma } from "../prisma.service";
import { connectDrive, mirrorEnabled, targetFolder } from "./personal-vault";
import type { Vault } from "../intake/vault";

type DB = Prisma.TransactionClient;
type Item = { hash:string; folder:string; extension:string; state:"waiting"|"copying"|"verified"|"attention";
  attempts:number; due:number; object?:string; lease?:string; verifiedAt?:string };
type Source = "bulk"|"profile"|"single"|"historical"|"ats";
type FileInput = { originalname:string; buffer:Buffer };
const digest = (data:Buffer|string) => createHash("sha256").update(data).digest("hex");
const prefix = "cv-backup:v1:";
const objectKey = (hash:string) => prefix + hash;
const bytesKey = (hash:string) => "cv-outbox:v1:" + hash;
const json = (value:unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const load = async (db:DB,hash:string) => (await db.runtimeState.findUnique({where:{key:objectKey(hash)}}))?.value as unknown as Item|undefined;
const save = async (db:DB,row:Item) => db.runtimeState.update({where:{key:objectKey(row.hash)},data:{value:json(row)}});

// Durably stage originals before any parser, duplicate check or candidate mutation.
// Content is shared by hash. Sourcing events are separate and never assign ownership.
export async function stageOriginals(user:AuthUser, files:FileInput[], source:Source, batch = "", candidateId?:string, transaction?: DB) {
  const cvs = files.filter(f=>/\.(pdf|docx?)$/i.test(f.originalname));
  if (!mirrorEnabled() || !cvs.length) return [];
  if (!["Recruiter","TA Manager","CEO","Managing Director","Admin"].includes(user.role) ||
      (source==="ats" && !["CEO","Managing Director"].includes(user.role))) throw new AppError("CV access denied",403);
  if (cvs.length>100 || cvs.some(f=>!f.buffer.length || f.buffer.length>10485760)) throw new AppError("Check CV sizes",400);
  const folder = targetFolder();
  const request = batch && /^[\w-]{8,100}$/.test(batch) ? batch : randomUUID();
  const stage = async (db: DB) => {
    if (await db.runtimeState.findUnique({where:{key:"mock-ingestion:sandbox"}})) throw new AppError("Live backup is disabled for sample data",403);
    const directory = (await db.runtimeState.findUnique({where:{key:"app-state"}}))?.value as {users?:Record<string,unknown>[]};
    const actors = (directory?.users || []).filter(u=>u.id===user.id);
    const actor = actors[0];
    if (user.id==="usr-admin" || actors.length!==1 || actor.status!=="Active" ||
        (actor.role==="MD"?"Managing Director":actor.role)!==user.role ||
        String(actor.email).toLowerCase()!==user.email.toLowerCase()) throw new AppError("Active ATS account required",403);
    const receipts:string[]=[];
    for(const [i,file] of cvs.entries()) {
      const hash=digest(file.buffer);
      const event="cv-source:v1:"+digest(JSON.stringify([user.id,source,candidateId,request,i]));
      const found=await db.runtimeState.findUnique({where:{key:event}});
      if(found && (found.value as {hash:string}).hash!==hash) throw new AppError("Upload changed. Start a new batch.",409);
      const row=await load(db,hash);
      if(row && row.folder!==folder) throw new AppError("Check the configured CV repository",409);
      if(!row){
        const entry:Item={hash,folder,extension:path.extname(file.originalname).toLowerCase(),state:"waiting",attempts:0,due:0};
        await db.runtimeState.create({data:{key:bytesKey(hash),value:file.buffer.toString("base64")}});
        await db.runtimeState.create({data:{key:objectKey(hash),value:json(entry)}});
      }
      if(!found) await db.runtimeState.create({data:{key:event,value:json({
        hash,source,actorId:user.id,candidateId,fileName:path.basename(file.originalname).slice(-180),at:new Date().toISOString()
      })}});
      receipts.push(hash);
    }
    return receipts;
  };
  return transaction ? stage(transaction) : prisma.$transaction(stage, { timeout: 30000 });
}

export async function backupSummary() {
  const counts=await prisma.$queryRaw<{state:string; total:bigint}[]>`
    SELECT json_extract(value,'$.state') AS state, COUNT(*) AS total
    FROM RuntimeState WHERE key GLOB 'cv-backup:v1:*' GROUP BY 1`;
  const count=(state:string)=>Number(counts.find(c=>c.state===state)?.total || 0);
  return {verified:count("verified"),attention:count("attention"),pending:count("waiting")+count("copying")};
}

export async function copyNext(connect:()=>Promise<Vault>=connectDrive) {
  if(!mirrorEnabled()) return false;
  const job=await prisma.$transaction(async db=>{
    if(await db.runtimeState.findUnique({where:{key:"mock-ingestion:sandbox"}})) return;
    const [next]=await db.$queryRaw<{key:string}[]>`
      SELECT key FROM RuntimeState WHERE key GLOB 'cv-backup:v1:*'
        AND json_extract(value,'$.state') IN ('waiting','copying','attention')
        AND json_extract(value,'$.due') <= ${Date.now()}
        AND json_extract(value,'$.folder') = ${targetFolder()}
      ORDER BY updatedAt ASC LIMIT 1`;
    const item=next && await load(db,next.key.slice(prefix.length));
    if(!item) return;
    item.state="copying";
    item.lease=randomUUID();
    item.due=Date.now()+180000;
    await save(db,item);
    return item;
  });
  if(!job) return false;
  try {
    const row=await prisma.runtimeState.findUnique({where:{key:bytesKey(job.hash)}});
    const bytes=Buffer.from(String(row?.value || ""),"base64");
    if(!bytes.length || digest(bytes)!==job.hash) throw Error("Original requires recovery");
    const vault=await connect();
    if(!job.object){
      job.object=await vault.allocate();
      await prisma.$transaction(async db=>{
        if((await load(db,job.hash))?.lease!==job.lease) throw Error("Lease expired");
        await save(db,job);
      });
    }
    await vault.preserve(job.object,"cv"+job.extension,bytes);
    await prisma.$transaction(async db=>{
      if((await load(db,job.hash))?.lease!==job.lease) return;
      job.state="verified";
      job.verifiedAt=new Date().toISOString();
      delete job.lease;
      await save(db,job);
      // Only the temporary staging copy is released after remote verification.
      await db.runtimeState.delete({where:{key:bytesKey(job.hash)}});
    });
  } catch {
    await prisma.$transaction(async db=>{
      const current=await load(db,job.hash);
      if(!current || current.lease!==job.lease) return;
      current.state="attention";
      current.attempts++;
      current.due=Date.now()+Math.min(3600000,30000*2**Math.min(7,current.attempts-1));
      delete current.lease;
      await save(db,current);
    });
    return false;
  }
  return true;
}

let running=false;
export function wakeBackup() {
  if(running || !mirrorEnabled()) return;
  running=true;
  void (async()=>{
    try { while(await copyNext()) { /* one immutable Drive object at a time */ } }
    catch { console.warn("CV backup paused. Saved uploads will retry."); }
    finally { running=false; }
  })();
}

export async function backupUploads(user:AuthUser,files:FileInput[],source:Source,batch?:string,candidateId?:string) {
  const hashes=await stageOriginals(user,files,source,batch,candidateId);
  if(hashes.length) wakeBackup();
  return hashes.length;
}

// Only server-derived file names are accepted for restoration. A user-supplied
// digest must never act as a download capability.
export async function restoreOriginal(candidateId:string, storedName:string) {
  if(!mirrorEnabled()) return;
  const binding=await prisma.runtimeState.findUnique({where:{key:bindingKey(candidateId,storedName)}});
  const hash=(binding?.value as {hash?:string})?.hash;
  if(!hash) return;
  const item=await load(prisma,hash);
  if(!item || item.folder!==targetFolder()) return;
  const bytes=item.state==="verified" && item.object ? await (await connectDrive()).read(item.object) :
    Buffer.from(String((await prisma.runtimeState.findUnique({where:{key:bytesKey(hash)}}))?.value || ""),"base64");
  if(bytes.length && digest(bytes)===hash) return bytes;
}
const bindingKey=(candidate:string,stored:string)=>"cv-binding:v1:"+digest(JSON.stringify([candidate,stored]));
export async function bindOriginal(candidateId:string,storedName:string,bytes:Buffer,db:DB=prisma) {
  if(!mirrorEnabled()) return;
  const key=bindingKey(candidateId,storedName), hash=digest(bytes);
  if(!(await load(db,hash))) return;
  await db.runtimeState.upsert({where:{key},create:{key,value:{hash}},update:{}});
}
