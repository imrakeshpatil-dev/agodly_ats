import { OAuth2Client } from "google-auth-library";
import { readGrant } from "../drive/personal-vault";

export function workbookId() {
  const id = process.env.ATS_REQUIREMENTS_SHEET_ID || "";
  if (!/^[a-zA-Z0-9_-]{20,150}$/.test(id)) throw Error("Requirements sheet not configured");
  return id;
}
export function sheetsEnabled() {
  return process.env.ATS_REQUIREMENTS_SHEET_ENABLED === "true" && process.env.AGODLY_MOCK_INGESTION !== "true";
}
export const tabId = 663098811;
export const columns = ["Req ID","Client","Role","Skill family","Hiring type","Priority","Req owner","Opened on","Target fill date","Seats","Status","Exp. min (years)","Shift (IST)","Work mode / location","Bill ceiling (excl. GST)","Rate unit","JD / notes"];
export const tabLink = () => "https://docs.google.com/spreadsheets/d/" + workbookId() + "/edit#gid=" + tabId;

// Pin the requested grid ID, even if another tab is renamed to Requirements.
export async function readRequirements(token: string, send = fetch): Promise<string[][]> {
  const workbook = workbookId();
  const res = await send("https://sheets.googleapis.com/v4/spreadsheets/" + workbook + "/values:batchGetByDataFilter", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      dataFilters: [{ gridRange: { sheetId: tabId, startRowIndex: 5, startColumnIndex: 1, endColumnIndex: 18 } }],
      majorDimension: "ROWS", valueRenderOption: "FORMATTED_VALUE"
    })
  });
  if (!res.ok) throw Error("Google Sheets read failed (" + res.status + ")");
  const data = await res.json();
  const result = data.valueRanges?.[0];
  const rows = result?.valueRange?.values;
  if (data.spreadsheetId !== workbook || data.valueRanges?.length !== 1 ||
      result?.dataFilters?.[0]?.gridRange?.sheetId !== tabId ||
      !/^'?Requirements'?!B6:R\d+$/.test(result?.valueRange?.range || "") ||
      !Array.isArray(rows) || rows.length > 5001 || !rows.every(row => Array.isArray(row) && row.length <= columns.length &&
        row.every(cell => typeof cell === "string")) || JSON.stringify(rows[0]) !== JSON.stringify(columns)) {
    throw Error("Check the Requirements tab and headers in B6:R6");
  }
  return rows.slice(1);
}

export async function loadSheet() {
  const grant = await readGrant();
  const auth = new OAuth2Client({ clientId: grant.clientId, clientSecret: grant.clientSecret,
    transporterOptions: { timeout: 15000, maxRedirects: 0 } });
  auth.setCredentials({ refresh_token: grant.refreshToken });
  const { token } = await auth.getAccessToken();
  if (!token) throw Error("Google access unavailable");
  return readRequirements(token);
}
