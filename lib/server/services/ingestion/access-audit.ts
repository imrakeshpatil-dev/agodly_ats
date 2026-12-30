import { randomUUID } from "node:crypto";
import { prisma } from "../prisma.service";
import { mockIngestionEnabled } from "./mock-config";

export const accessPrefix = "mock-access:v1:";

// Store only fixed operation names, never a URL, CV, JD, token or error body.
export function auditMockAccess(operation: string) {
  return async (actorId: string | undefined, status: number, action: unknown) => {
    if (!mockIngestionEnabled()) return;
    const marker = await prisma.runtimeState.findUnique({where:{key:"mock-ingestion:sandbox"}});
    if (marker?.value !== "synthetic-only-v1") return;
    const verb = operation === "Inbox change" && typeof action === "string" &&
      ["preview","sync","scan","approve","dismiss"].includes(action) ? "Inbox " + action : operation;
    await prisma.runtimeState.create({data:{
      key:accessPrefix + randomUUID(),
      value:{actorId:actorId || "", status, action:verb, at:new Date().toISOString()}
    }});
  };
}
