import { execFile } from "node:child_process";
import path from "node:path";

let active = 0;
const waiting: Array<() => void> = [];
async function acquire() {
  if (active < 2) { active++; return; }
  if (waiting.length >= 48) throw Error("Document queue full");
  await new Promise<void>(resolve => waiting.push(resolve));
}

export async function isolatedText(bytes: Buffer, type: "docx" | "pdf", timeout = 8000) {
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw Error("Document size outside limits");
  await acquire();
  try {
    const script = path.resolve("scripts/agent-document.cjs");
    return await new Promise<string>((resolve, reject) => {
      const parser = execFile(process.execPath, [
        "--permission", "--allow-fs-read=" + path.resolve("node_modules"),
        "--allow-fs-read=" + script, "--max-old-space-size=128", script, type
      ], { env: { NODE_ENV: "production" }, timeout, killSignal: "SIGKILL", maxBuffer: 256 * 1024,
        encoding: "utf8" }, (error, text) => {
        if (error) reject(Error("Document could not be processed within limits"));
        else resolve(text);
      });
      // Early rejection or timeout may close stdin before the buffer is drained.
      parser.stdin?.on("error", () => undefined);
      parser.stdin?.end(bytes);
    });
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}
