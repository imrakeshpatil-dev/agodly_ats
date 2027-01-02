import { NextResponse } from "next/server";
import { authenticateRequest, errorResponse } from "@/lib/server/http";
import { AppError } from "@/lib/server/middleware/error.middleware";
import { assistBD } from "@/lib/server/services/bd-assist";
import { businessDevelopment } from "@/lib/server/services/business-development";

async function serve(request: Request, write: boolean) {
  try {
    const session = await authenticateRequest(request, { allowBD: true });
    if (!session) throw new AppError("Sign in to continue.", 401);
    let body: unknown;
    if (write) {
      if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AppError("Expected JSON.", 415);
      if (Number(request.headers.get("content-length")) > 200000) throw new AppError("Request too large.", 413);
      body = await request.json().catch(() => null);
      if (!body) throw new AppError("Invalid request.", 400);
    }
    const data = (body as {action?: unknown} | undefined)?.action === "assist"
      ? await assistBD(session.user, body)
      : await businessDevelopment(session.user, body);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const response = errorResponse(error);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
}

export const GET = (request: Request) => serve(request, false);
export const POST = (request: Request) => serve(request, true);
