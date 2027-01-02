import { createJob, listJobs } from "@/lib/server/controllers/job.controller";
import { handle } from "@/lib/server/http";

const list = handle(listJobs, { auth: true });
export async function GET(request: Request) {
  const response = await list(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const POST = handle(createJob, { auth: true });
