# Connect the Agodly CV repository

The ATS keeps candidate records, recruiter ownership and assignments. Google Drive holds private copies of original CVs. Use the [existing repository](https://drive.google.com/drive/folders/14lGmJb986hqrJ3zqKYFEZoL18qPH_PFJ) and select [01 - Upload CVs Here](https://drive.google.com/drive/folders/10OZ3YJD6E4gP2vDY6lKmg5WvONnhT0OD) as the destination. Keep access restricted to the owner. Review the company’s retention, access and account recovery arrangements before storing candidate data in a personal Gmail account.

## One-time setup for the folder owner

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) and use one dedicated project. Enable [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) and [Google Picker API](https://console.cloud.google.com/apis/library/picker.googleapis.com).
2. Configure Google Auth Platform for an external account. During testing add the repository owner as a test user. Use only the scope `https://www.googleapis.com/auth/drive.file`. This lets the app work with items created by the app or selected for it. Selecting a folder does not import every pre-existing document. External apps in Testing can receive short-lived refresh tokens. Check the [OAuth token rules](https://developers.google.com/identity/protocols/oauth2#expiration) before relying on unattended backups.
3. In [Clients](https://console.cloud.google.com/auth/clients), create a **Web application**. Register the JavaScript origin `http://127.0.0.1:3418` and the exact redirect URI `http://127.0.0.1:3418/callback`. Download the client JSON.
4. In [Credentials](https://console.cloud.google.com/apis/credentials), create a browser API key in the same project. Restrict it to Google Picker API and the website `http://127.0.0.1:3418/*`.
5. Save the JSON as `~/.config/agodly-ats/google-web-client.json` and the key alone in `~/.config/agodly-ats/picker-key.txt`. The file `repository-folder.txt` in that directory accepts the destination folder URL or the ID `10OZ3YJD6E4gP2vDY6lKmg5WvONnhT0OD`. Keep secrets outside source control, shared folders and chat. Run the following from the ATS project on the setup computer.

```sh
chmod 700 ~/.config/agodly-ats
chmod 600 ~/.config/agodly-ats/{google-web-client.json,picker-key.txt,repository-folder.txt}
npm run drive:connect
```

6. Open the temporary link on the same computer. Sign in as the folder owner and choose **01 - Upload CVs Here**. The helper checks that the folder is owned, private and writable and writes `cv-drive-grant.json` with owner-only permissions. It refuses to overwrite an existing grant. No CV is uploaded during setup. Google sign-in for this chat is separate from ATS authorisation.

## Controlled activation

Complete Google Auth Platform branding with the public ATS homepage and approved privacy-policy URL, then publish from **Audience**. Once Google shows **In production**, run `npm run drive:connect -- --production` from the setup computer and reselect the destination as its owner. This replaces the Testing grant only after the new credential refreshes and confirms the folder is private and writable. If Google reports a lifetime of seven days or less, the helper retains the saved grant.

Keep the feature disabled until rollout is approved. Use a separate test folder, grant and empty database for the first synthetic round trip. On the persistent ATS server, mount the matching grant read-only outside the application directory, readable only by the service user. Configure the following values for the approved repository. Keep mock ingestion, Drive discovery, Drive ingestion and email sending disabled.

```ini
AGODLY_CV_DRIVE_ENABLED=true
AGODLY_CV_DRIVE_FOLDER_ID=10OZ3YJD6E4gP2vDY6lKmg5WvONnhT0OD
AGODLY_CV_DRIVE_GRANT_PATH=/run/agodly-private/cv-drive-grant.json
```

Use named, active ATS accounts. The emergency administrator cannot stage CVs. The worker runs in the Node server on upload and once a minute. It requires continuous server availability and durable SQLite storage. Check storage capacity for queued files before migration. If access fails, inspect the retry count and resolve the owner, permissions or grant issue. The original remains staged until Drive confirms the destination, private access, size and SHA-256 checksum. Turning the switch off pauses the worker and disables new staging and recovery. Preview missed ATS originals after re-enabling.

Before production approval, verify a synthetic upload, download, missing-local-file recovery, duplicate retry, revoked access, and restored access with the tested grant. Verify that unrelated recruiters cannot access it. Keep backups of the ATS database and originals. Confirm historical ownership and retention decisions separately. The system does not delete Drive copies when an ATS profile is removed.

## Recruiter workflow after activation

- For older files, each recruiter signs in on their own computer and opens **Bulk Upload → Import older CVs → Choose a folder**. Select only authorised CVs and exclude unrelated files and other recruiters’ collections. Check the list, then select **Upload selected CVs**. Keep the tab open. Resume interrupted batches in that tab. Folder paths stay on the device.
- PDF, DOCX and DOC files up to 10 MB each are eligible. Legacy DOC extraction requires macOS support. Scans and incomplete profiles can need review. Check upload results for failures and duplicates. A received original can still be waiting for Drive verification or profile correction. Existing candidate ownership is preserved. New profiles are attributed to the signed-in uploader, so mixed-owner collections need reconciliation first.
- For CVs already in ATS, a CEO or MD can choose **Preview existing ATS CVs**, check unavailable files and missing profiles, then choose **Back up these originals**. This queues readable current and older versions linked to active profiles. Deleted and merged records are skipped. Changed selections require a new preview. No candidate profile is rewritten.
- Excel and CSV files stay separate for reconciliation by verified historical owner and candidate details. There is no live spreadsheet sync or automatic import of existing Drive contents. Recruiters can keep using normal single, bulk and replacement uploads after activation.

For implementation references see [Google’s web server OAuth flow](https://developers.google.com/identity/protocols/oauth2/web-server) and [Google Picker sample](https://developers.google.com/workspace/drive/picker/guides/web-picker-sample).
