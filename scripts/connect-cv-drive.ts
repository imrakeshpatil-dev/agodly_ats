// One-time setup on the repository owner's computer. No ATS or Google passwords.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { driveScope, verifyPrivateFolder } from "../lib/server/services/drive/personal-vault";
import { validDriveId } from "../lib/server/services/drive/drive-config";

const origin="http://127.0.0.1:3418";
const redirect=origin+"/callback";
const dir=path.join(homedir(),".config","agodly-ats");
const clientFile=path.join(dir,"google-web-client.json");
const keyFile=path.join(dir,"picker-key.txt");
const destination=path.join(dir,"repository-folder.txt");
const output=path.join(dir,"cv-drive-grant.json");
const nonce=()=>randomBytes(32).toString("base64url");
const productionGrant = process.argv.includes("--production");

async function saveGrant(data: string) {
  if (!productionGrant) {
    await writeFile(output, data, { flag: "wx", mode: 0o600 });
    return;
  }
  const temporary = path.join(dir, ".cv-drive-grant-" + nonce());
  try {
    await writeFile(temporary, data, { flag: "wx", mode: 0o600 });
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function main(){
  await mkdir(dir,{recursive:true,mode:0o700});
  const privateRead=async(file:string)=>{
    const info=await lstat(file);
    if(!info.isFile() || (info.mode & 0o077) || info.size>32768) throw Error();
    return (await readFile(file,"utf8")).trim();
  };
  const client=JSON.parse(await privateRead(clientFile)).web;
  const key=await privateRead(keyFile);
  let previousRefreshToken: string | undefined;
  if (productionGrant) {
    try {
      previousRefreshToken = JSON.parse(await privateRead(output)).refreshToken;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const folder=(await privateRead(destination)).split("/folders/").pop()!.split(/[?#]/)[0];
  if(!validDriveId(folder) || !/^[\w-]{20,150}$/.test(key) || !client?.client_secret ||
    !/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(client.client_id) ||
    !client.redirect_uris.includes(redirect)) throw Error();
  const appId=client.client_id.split("-")[0];
  const oauth=new OAuth2Client(client.client_id,client.client_secret,redirect);
  const {codeVerifier,codeChallenge}=await oauth.generateCodeVerifierAsync();
  const state=nonce(), secret=nonce();
  const url=oauth.generateAuthUrl({access_type:"offline",prompt:"consent select_account",scope:[driveScope],
    state,code_challenge:codeChallenge,code_challenge_method:CodeChallengeMethod.S256});
  let access="",refresh="",redeemed=false;
  const server=createServer(async(req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","strict-origin");
    res.setHeader("X-Frame-Options","DENY");
    res.setHeader("X-Content-Type-Options","nosniff");
    const send=(status:number,msg:string)=>{res.writeHead(status,{"Content-Type":"text/plain; charset=utf-8"});res.end(msg);};
    if(req.headers.host!=="127.0.0.1:3418") return send(403,"Invalid host");
    const u=new URL(req.url!,origin);
    const cookie=req.headers.cookie?.split("; ").includes("ats-connect="+secret);
    try{
      if(req.method==="GET" && u.pathname==="/start/"+secret && !redeemed){
        res.writeHead(302,{Location:url,"Set-Cookie":"ats-connect="+secret+"; HttpOnly; SameSite=Lax; Max-Age=600; Path=/"});
        return res.end();
      }
      if(!cookie) return send(403,"Start from the local setup command.");
      if(u.pathname==="/callback" && req.method==="GET" && !redeemed && u.searchParams.get("state")===state && u.searchParams.get("code")){
        redeemed=true;
        const {tokens}=await oauth.getToken({code:u.searchParams.get("code")!,codeVerifier,redirect_uri:redirect});
        if(!tokens.access_token || !tokens.refresh_token || tokens.scope!==driveScope) throw Error();
        if (productionGrant) {
          const reportedLifetime = "refresh_token_expires_in" in tokens ? Number(tokens.refresh_token_expires_in) : undefined;
          if (reportedLifetime !== undefined && reportedLifetime <= 7 * 24 * 60 * 60) {
            return send(409, "Google issued a grant for seven days or less. Check that the app is In production and try again.");
          }
          if (tokens.refresh_token === previousRefreshToken) {
            return send(409, "Google returned the existing refresh token. The saved grant has been retained.");
          }
        }
        access=tokens.access_token;refresh=tokens.refresh_token;
        res.writeHead(303,{Location:"/choose"});
        return res.end();
      }
      if(!access || !refresh) return send(403,"Restart setup to authorise Google.");
      if(u.pathname==="/choose" && req.method==="GET"){
        const scriptNonce=nonce();
        res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'nonce-"+scriptNonce+"' https://apis.google.com https://*.gstatic.com; frame-src https://*.google.com https://*.googleusercontent.com; style-src 'unsafe-inline'; connect-src 'self' https://*.googleapis.com https://*.google.com; img-src data: https://*.gstatic.com https://*.google.com; base-uri 'none'; frame-ancestors 'none'");
        res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
        const token=JSON.stringify(access).replaceAll("<","\\u003c");
        return res.end('<!doctype html><meta charset="utf-8"><title>Agodly · Connect CV repository</title>'+
          '<h2>Connect the private CV folder</h2><p>Choose 01 - Upload CVs Here inside Agodly | Central CV Repository.</p>'+
          '<button id="pick" disabled>Select folder</button><p role="status" id="result"></p>'+
          '<script src="https://apis.google.com/js/api.js"></script><script nonce="'+scriptNonce+'">'+
          'const button=document.getElementById("pick"), result=document.getElementById("result");'+
          'gapi.load("picker",()=>{button.disabled=false;button.onclick=()=>{'+
          'const view=new google.picker.DocsView(google.picker.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true);'+
          'new google.picker.PickerBuilder().setDeveloperKey("'+key+'").setAppId("'+appId+'").setOAuthToken('+token+').addView(view).setCallback(async data=>{'+
          'if(data.action!=="picked")return;if(data.docs[0].id!=="'+folder+'"){result.textContent="Different folder selected. Choose the configured destination.";return;}'+
          'button.disabled=true;const r=await fetch("/confirm",{method:"POST",headers:{"X-Setup":"'+state+'"}});result.textContent=await r.text();if(r.ok)button.remove();else button.disabled=false;'+
          '}).build().setVisible(true);};});</script>');
      }
      if(u.pathname==="/confirm" && req.method==="POST" && req.headers.origin===origin && req.headers["x-setup"]===state){
        let verificationToken = access;
        if (productionGrant) {
          const verifier = new OAuth2Client(client.client_id, client.client_secret);
          verifier.setCredentials({ refresh_token: refresh });
          const { token } = await verifier.getAccessToken();
          if (!token) throw Error();
          verificationToken = token;
        }
        await verifyPrivateFolder(folder,verificationToken,fetch);
        await saveGrant(JSON.stringify({folderId:folder,clientId:client.client_id,clientSecret:client.client_secret,refreshToken:refresh}));
        access="";refresh="";
        send(200,"Folder verified. Private grant saved locally. No CVs have been transferred. Close this tab.");
        console.log("Private grant ready in the Agodly configuration directory. The server is still disabled.");
        server.close();
        return;
      }
      send(400,"Authorisation cancelled or expired. Restart setup.");
    }catch {send(400,"Connection failed. Check the owner, folder privacy, OAuth setup and whether a grant already exists.");}
  });
  server.on("error",()=>{console.error("Local setup port unavailable.");process.exitCode=1;});
  server.listen(3418,"127.0.0.1",()=>console.log("Open this one-time link on this computer only\n"+origin+"/start/"+secret));
  setTimeout(()=>server.close(),600000).unref();
}
main().catch(()=>{console.error("Setup incomplete. Check ~/.config/agodly-ats/ and the instructions in docs/cv-drive.md. No credentials were printed.");process.exitCode=1;});
