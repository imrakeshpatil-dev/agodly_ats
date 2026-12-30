import { readFile } from "node:fs/promises";
import path from "node:path";

// Use the reviewed lockfile version for browser extraction as well as server parsing.
export async function GET() {
  const script = await readFile(path.join(process.cwd(), "node_modules/mammoth/mammoth.browser.min.js"), "utf8");
  return new Response(script, { headers: {
    "content-type": "application/javascript; charset=utf-8",
    "cache-control": "no-cache"
  } });
}
