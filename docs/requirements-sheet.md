# Google Sheets requirement intake

## Using the queue

In **Jobs → Requirements intake → Review rows**, active managers can open each source row, inspect the ATS status and review drafts. Check the client, job description, internal notes, skills, rate unit and location before approving in **Shared requirements**. Approval makes the job available to the entire active recruitment team. The sheet's owner column does not assign a recruiter or transfer candidates. The importer sends no email.

The ATS checks the selected workbook every five minutes. It reads only the pinned Requirements grid from B6 through R, including headers. The Google file picker grant may allow edits at Google. The importer uses only the read operation. A changed tab name, layout, missing access or more than 5,000 data rows stops the import. Use **Sync now** after restoring access or correcting the layout. Sheet-linked activations require a successful sync within ten minutes.

Keep each Req ID unique and stable across sorting, corrections and status changes. New Open or Active rows create management drafts. An unmatched client stays blank until a manager chooses the right ATS client. Missing IDs, conflicting rows, unsupported rates, possible existing roles and removed source rows need review. A similar title for the same client can represent a legitimate repeat opening. Check the existing job before creating a separate requirement manually. Never reuse a deleted requirement's ID.

In **Dashboard → Shared requirements** or **Jobs**, managers can select **Approve and activate** once for a ready draft. To edit first, choose **Review draft → Review requirement → Save and approve**. **Save draft** keeps a requirement pending. Only an explicit manager approval activates it for recruiters.

When only JD / notes changed, compare the texts and choose **Approve with ATS JD** or **Approve with sheet JD**. Check for internal notes before choosing the sheet wording. The ATS records the choice, saves any draft edits and activates the requirement together. To review without activating, use **Jobs → Requirements intake → Review rows**.

For other changes, review the differences in Requirements intake. Edit the draft as needed and choose **Mark reviewed** to keep the ATS values. If the source is missing, duplicated, on hold or closed, correct it at the source as appropriate and use **Sync now**. A newer draft with conflicting edits is shown inline so the manager can resolve it before approval.

## Operation and recovery

Use the existing private ATS Drive grant and enable the Google Sheets API for that project. For initial selection, set ATS_REQUIREMENTS_SHEET_ID privately and run `node_modules/.bin/tsx scripts/select-requirements-sheet.ts` on the trusted workstation with the local picker key and grant. Choose the approved workbook and check the confirmation. Keep the workbook ID in the Actions secret of the same name. A different workbook or grid requires an explicit migration because the stored Req IDs belong to one source.

Deployment verifies the backup first, applies the additive source-table migration, tests Google access and starts the poller. The verify-sheet-intake workflow checks the persisted result without starting a poll. The Jobs screen shows the last successful check and row details.

To pause, set ATS_REQUIREMENTS_SHEET_ENABLED=false in the protected server environment and restart the ATS process. Deployments respect this explicit pause. Re-enable it only after checking access. An application rollback can use the prior commit and protected configuration with the additive table left in place. Imported drafts remain in the shared queue. Review them before any rollback to an older version that lacks the sheet checks. Avoid restoring the entire database over subsequent recruiting activity.

## Approved client aliases

The intake panel shows the sheet label and the linked ATS client together. A whole-label alias ignores case and surrounding whitespace. It points to one existing client ID. Future imports use that ID for both draft assignment and duplicate checks. If that ID disappears, a new client with the same name cannot inherit the link. No import creates a client or changes a previously assigned job.

For an approved mapping, supply the alias, existing client name and selected source Req IDs in the protected deployment secret `ATS_SHEET_CLIENT_LINK_ONCE` as base64-encoded JSON with keys `alias`, `clientName` and `draftIds`. Keep the value out of source control and remove the secret after verification. The deployment step checks the directory, matching IDs, latest successful poll and draft status, then saves the alias and records each client change in a single transaction. Any conflicting assignment stops the whole operation. Repeating the same request never reapplies edits. The stored alias remains active after the temporary secret is removed.
