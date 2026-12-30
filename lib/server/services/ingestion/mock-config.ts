import path from "node:path";
import { env } from "../../config/env";

export function mockIngestionEnabled() {
  return !env.isProduction && process.env.AGODLY_MOCK_INGESTION === "true" &&
    env.aiProvider === "disabled" && Boolean(env.dataDir) &&
    env.databaseUrl === "file:" + path.resolve(env.dataDir, "mock-ingestion.sqlite") &&
    (process.env.GOOGLE_DRIVE_DISCOVERY_ENABLED ?? "false") === "false" &&
    (process.env.GOOGLE_DRIVE_INGESTION_ENABLED ?? "false") === "false" &&
    (process.env.AI_EMAIL_SENDING_ENABLED ?? "false") === "false";
}
