// Node-only startup logic, kept in a separate module so it is never pulled into
// the Edge instrumentation bundle (which has no `fs`). Imported dynamically from
// instrumentation.ts only when NEXT_RUNTIME === "nodejs".
import { getFatalConfigErrors } from "./lib/server/config/env";
import { logger } from "./lib/server/utils/logger";

export async function init(): Promise<void> {
  const fatalErrors = getFatalConfigErrors();
  if (fatalErrors.length > 0) {
    for (const error of fatalErrors) {
      logger.error(`Fatal configuration error: ${error}`);
    }
    logger.error("Refusing to start with an insecure production configuration.");
    process.exit(1);
  }

  if (process.env.AGODLY_CV_DRIVE_ENABLED === "true" && process.env.AGODLY_MOCK_INGESTION !== "true") {
    const { wakeBackup } = await import("./lib/server/services/drive/cv-backup");
    wakeBackup();
    setInterval(wakeBackup,60000).unref();
  }
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build" &&
      process.env.ATS_REQUIREMENTS_SHEET_ENABLED === "true" && process.env.AGODLY_MOCK_INGESTION !== "true") {
    const { syncSheet } = await import("./lib/server/services/requirement-intake/sheet-sync");
    const poll = () => void syncSheet().catch(() => logger.error("Requirements sync failed. Check Google Sheets access and headers."));
    setTimeout(poll, 10000).unref();
    setInterval(poll, 5 * 60_000).unref();
  }
  logger.info("Agodly ATS instrumentation initialized", {
    environment: process.env.NODE_ENV ?? "development"
  });
}
