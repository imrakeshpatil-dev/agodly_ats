# Titan requirement intake

The ATS polls a dedicated Titan mailbox or requirements folder over TLS. It opens the folder in read-only mode. It does not move messages, mark them read, reply, or send email. The worker only processes permitted senders and only reads from the configured start time.

## Configuration

1. Enable third-party access in Titan and generate an app password for the intake mailbox. Add it to the protected server environment as `TITAN_INTAKE_APP_PASSWORD`. Use the mailbox address for `TITAN_INTAKE_ACCOUNT`. [Titan app password guide](https://support.titan.email/hc/en-us/articles/59899461438233-Application-Password-in-Titan-for-Third-Party-Clients)
2. Set `TITAN_INTAKE_FOLDER` to the dedicated folder, or `INBOX` for a dedicated mailbox. Set `TITAN_INTAKE_START_AT` to the intended cutover in ISO 8601 with an explicit offset. By default the worker connects to `imap.titan.email` on TLS port 993. For the supported EU configuration set `TITAN_INTAKE_HOST=imap0101.titan.email`. [Titan IMAP settings](https://support.titan.email/hc/en-us/articles/900000215446-Configure-Titan-on-other-apps-using-IMAP-POP)
3. Set `TITAN_INTAKE_SENDER_CLIENTS` to a comma-separated list of exact client sender addresses. Use the form `sender@example.test=existing-client-id` to prefill the ATS client. Without a valid mapping, a manager must select the client before approving. Sender matching selects messages for review and does not authenticate the sender's identity.
4. Confirm that use of the ATS's configured AI provider for requirement emails is authorised. The worker sends the subject, bounded body text and readable attachment text to that provider. It does not fetch external links. It never sends mailbox credentials to the model.
5. Apply the migration. Set `TITAN_REQUIREMENT_INTAKE_ENABLED=true`, then run `npm run intake:titan` from the production app directory to verify the connection. Confirm that a known test requirement appears as a draft and that the Titan message remains unread. Run the command again and confirm a duplicate draft is not created.
6. After the connection check, schedule `npm run intake:titan` every five minutes through CloudPanel as the ATS site user. Use the same Node.js environment and app directory as the existing ATS maintenance jobs. An overlapping poll exits without processing another batch.

## Management review

The worker reads the email body and up to four readable PDF, DOCX or text attachments. Scanned or unreadable attachments may require manual review. Recognised new requirements become shared ATS drafts. In Jobs, open **View history** to see the source mailbox, folder, sender, subject, received date and message ID. Only active management accounts can open the source. Approve through the existing shared requirements queue after checking the extracted JD, skills, experience, location, shift and rates against the email. Client selection remains mandatory before approval.

Repeated messages are suppressed by message ID or mailbox UID. The same subject and requirement text or the same explicit requisition ID for a client links to the existing draft and preserves managerial edits. Similar wording alone does not automatically merge openings. Ambiguous messages, emails describing multiple roles and empty documents are recorded for review without publishing a job. In Jobs, use **Review Titan intake** to see the latest messages that require manual review. Invalid extraction results go to manual review. A temporary outage leaves the message eligible for retry. Poll logs contain counts and generic failures.

Set `TITAN_REQUIREMENT_INTAKE_ENABLED=false` or pause the CloudPanel job to stop polling. Existing drafts, source links and approval history remain in ATS. Revoke the Titan app password if the mailbox should be disconnected.
