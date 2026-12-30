import { handle, type Controller } from "@/lib/server/http";
import { previewDriveIngestion, syncDriveDiscovery } from "@/lib/server/controllers/drive-preview.controller";

export const dynamic = "force-dynamic";

function privateHandler(controller: Controller) {
  const run = handle(controller, { auth: true });
  return async (request: Request) => {
    const response = await run(request);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
}

export const GET = privateHandler(previewDriveIngestion);
export const POST = privateHandler(syncDriveDiscovery);
