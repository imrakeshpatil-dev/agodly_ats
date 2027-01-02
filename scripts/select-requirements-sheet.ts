// One-time local file selection. Reuse the ATS project and its existing per-file grant.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, lstat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { OAuth2Client } from "google-auth-library";

async function main() {
  const id = process.env.ATS_REQUIREMENTS_SHEET_ID || "";
  if (!/^[a-zA-Z0-9_-]{20,150}$/.test(id)) throw Error();
  const dir = path.join(homedir(), ".config", "agodly-ats");
  async function read(name: string) {
    const file = path.join(dir, name);
    const info = await lstat(file);
    if (!info.isFile() || (info.mode & 0o077) || info.size > 32768) throw Error();
    return (await readFile(file, "utf8")).trim();
  }
  const grant = JSON.parse(await read("cv-drive-grant.json"));
  const key = await read("picker-key.txt");
  const appId = grant.clientId.split("-")[0];
  if (!/^\d+$/.test(appId) || !/^[\w-]{20,150}$/.test(key)) throw Error();
  const auth = new OAuth2Client(grant.clientId, grant.clientSecret);
  auth.setCredentials({ refresh_token: grant.refreshToken });
  const { token } = await auth.getAccessToken();
  if (!token) throw Error();
  const route = "/" + randomBytes(24).toString("hex");
  const nonce = randomBytes(20).toString("hex");
  const server = createServer((req,res) => {
    if (req.headers.host !== "127.0.0.1:3418" || req.url !== route || req.method !== "GET") {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","strict-origin");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'nonce-"+nonce+"' https://apis.google.com https://*.gstatic.com; frame-src https://*.google.com https://*.googleusercontent.com; style-src 'unsafe-inline'; connect-src 'self' https://*.googleapis.com https://*.google.com; img-src data: https://*.gstatic.com https://*.google.com; base-uri 'none'; frame-ancestors 'none'");
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
    res.end(`<!doctype html><title>Agodly · Select requirements</title><h2>Select the requirements workbook</h2>
      <p>Choose only the specified workbook. The ATS reads the Requirements tab.</p>
      <button id="pick" disabled>Select workbook</button><p id="info"></p>
      <script src="https://apis.google.com/js/api.js"></script><script nonce="${nonce}">
      const button=document.getElementById("pick");
      gapi.load("picker",()=>{button.disabled=false;button.onclick=()=>{
        const view=new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS);
        new google.picker.PickerBuilder().setDeveloperKey("${key}").setAppId("${appId}").setOAuthToken(${JSON.stringify(token).replaceAll("<","\\u003c")})
        .addView(view).setCallback(data=>{if(data.action==="picked")document.getElementById("info").textContent=data.docs[0].id==="${id}"?"Correct workbook selected. Close this tab.":"Different workbook selected. Check access."})
        .build().setVisible(true);
      }});</script>`);
    server.close();
  });
  server.listen(3418,"127.0.0.1",()=>console.log("http://127.0.0.1:3418"+route));
  setTimeout(()=>server.close(),600000).unref();
}
main().catch(()=>{ console.error("Unable to start private workbook picker."); process.exitCode=1; });
