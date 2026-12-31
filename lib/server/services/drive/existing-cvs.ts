import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { AppError } from "../../middleware/error.middleware";
import { resolveRuntimeDataPath } from "../../utils/runtime-data";
import type { AuthUser } from "../auth.service";
import { prisma } from "../prisma.service";
import { bindOriginal, stageOriginals } from "./cv-backup";
import { mirrorEnabled, targetFolder } from "./personal-vault";

type Entry={ candidateId:string; storedName:string; hash:string };
const sha=(b:Buffer|string)=>createHash("sha256").update(b).digest("hex");
async function readOriginal(name:string) {
  const dir=resolveRuntimeDataPath("resumes");
  if(!name || path.basename(name)!==name || !/\.(pdf|docx?)$/i.test(name)) throw Error();
  const file=path.join(dir,name);
  const info=await lstat(file);
  if(!info.isFile() || !info.size || info.size>10485760 || path.dirname(await realpath(file))!==await realpath(dir)) throw Error();
  return readFile(file);
}

// No disk crawling. Only current and historical originals already referenced
// by active ATS profiles qualify. Keep the approval bound to the observed bytes.
export async function existingCVs(user:AuthUser, confirmation?:string) {
  if(!mirrorEnabled()) throw new AppError("Repository integration disabled",404);
  const users=(await prisma.runtimeState.findUnique({where:{key:"app-state"}}))?.value as {users?:Record<string,unknown>[]};
  const actors=users?.users?.filter(r=>r.id===user.id) || [];
  const actor=actors[0];
  if(user.id==="usr-admin" || !["Managing Director","CEO"].includes(user.role) || actors.length!==1 ||
    (actor.role==="MD"?"Managing Director":actor.role)!==user.role || actor.status!=="Active" ||
    String(actor.email).toLowerCase()!==user.email.toLowerCase()) throw new AppError("Executive account required",403);
  if(await prisma.runtimeState.findUnique({where:{key:"mock-ingestion:sandbox"}})) throw new AppError("Pilot database",403);
  const row=await prisma.runtimeState.findUnique({where:{key:"candidate-store"}});
  const pool=(row?.value as unknown as {candidates?:{id:string;status:string;deletedAt?:string;mergedInto?:string;
    resumeUrl?:string;parsedData?:{resumeVersions?:{storedFileName?:string;resumeUrl?:string}[]}}[]})?.candidates;
  if(!Array.isArray(pool)) throw new AppError("Check candidate storage",409);
  const entries:Entry[]=[];
  let missing=0,unreadable=0;
  for(const c of pool) {
    if(c.status!=="ACTIVE" || c.deletedAt || c.mergedInto) continue;
    const versions=Array.isArray(c.parsedData?.resumeVersions) ? c.parsedData.resumeVersions : [];
    const names=new Set<string>();
    const references=[c.resumeUrl,...versions.map(v=>v?.resumeUrl || v?.storedFileName)]
      .filter((v):v is string=>typeof v==="string" && !!v);
    if(!references.length) missing++;
    for(const reference of new Set(references)){
      const name=path.basename(reference);
      // Never reinterpret an external URL or an unrelated path as a local CV.
      if(reference!==name && path.dirname(path.resolve(reference))!==resolveRuntimeDataPath("resumes")) {
        unreadable++;
        continue;
      }
      names.add(name);
    }
    for(const storedName of names){
      try{entries.push({candidateId:c.id,storedName,hash:sha(await readOriginal(storedName))});}
      catch{unreadable++;}
    }
  }
  const fingerprint=sha(JSON.stringify([user.id,targetFolder(),entries,missing,unreadable]));
  if(confirmation!==undefined) {
    if(!confirmation || fingerprint!==confirmation) throw new AppError("Files changed. Preview again.",409);
    for(const e of entries){
      const buffer=await readOriginal(e.storedName);
      if(sha(buffer)!==e.hash) throw new AppError("A CV changed. Preview again.",409);
      await stageOriginals(user,[{originalname:e.storedName,buffer}],"ats",sha(JSON.stringify(e)),e.candidateId);
      await bindOriginal(e.candidateId,e.storedName,buffer);
    }
  }
  return {fingerprint,versions:entries.length,distinct:new Set(entries.map(e=>e.hash)).size,missing,unreadable,queued:confirmation!==undefined};
}
