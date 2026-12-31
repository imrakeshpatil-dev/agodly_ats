import { handle } from "@/lib/server/http";
import type { AuthenticatedRequest } from "@/lib/server/middleware/auth.middleware";
import { AppError } from "@/lib/server/middleware/error.middleware";
import { existingCVs } from "@/lib/server/services/drive/existing-cvs";
import { wakeBackup } from "@/lib/server/services/drive/cv-backup";

const run=handle(async (req,res)=>{
  if(!["preview","backup"].includes(req.body?.action)) throw new AppError("Choose an action",400);
  const confirm=req.body.action==="backup";
  const plan=await existingCVs((req as AuthenticatedRequest).authUser,confirm ? String(req.body.fingerprint || "") : undefined);
  if(confirm) wakeBackup();
  res.status(confirm ? 202 : 200).json({success:true,plan});
},{auth:true});
export async function POST(request:Request){
  const result=await run(request);
  result.headers.set("Cache-Control","private, no-store");
  return result;
}
