# Business Development

## Getting started

1. In Users, management assigns BD Manager and BD Executive roles and sets each executive’s reporting manager.
2. In Business Development → Client accounts, CEO or MD assigns existing accounts. Unassigned accounts stay with management. Assigning an existing account does not count as a new client.
3. In Targets & performance, select a period and choose Set targets. A BD manager can set goals for direct BD executives. CEO and MD can set goals for any visible BD member. A blank field means no goal.
4. Open a client or prospect to add an agreement or vendor registration. Link a restricted Drive file using its share URL. Google still controls file access. The ATS does not upload files, change permissions or use the CV repository for this feature.
5. Use Overview to find pending signatures, registration submissions and upcoming expiries. The renewal alert window is set in Alerts. Use Follow-up to create an internal task. No outgoing message is generated.

## Reading the figures

- All dates use India time. Weeks start on Monday. The financial year runs from 1 April to 31 March, with January to March in Q4. Monthly, quarterly and annual goals are independent.
- The overview shows how many of the current month’s individual goals have been met. In Targets & performance, select a metric to see the activity behind it. Unplanned activity cannot satisfy another member’s goal.
- New prospects are accounts created in BD. Meetings use their completion date. New clients use the first onboarding date for BD-created accounts. A client moving from Dormant back to Client onboarded or Business generated counts once per reporting period.
- A requirement counts when activated. Older non-shared roles without an opening date use their creation date. Unlinked rows, drafts and never-approved shared requirements do not count. A join counts once per person and requirement, on its qualifying start date.
- Business generation and subsequent joins are credited to the account owner when the requirement was received. Current account access always limits the records shown. Earlier unassigned demand can appear under Unassigned without adding to a member’s goals. Older activities without a recorded owner use available ownership history. Recruiter credit stays separate.
- Business analytics shows operational contribution. Openings filled measures the roles activated within the period, up to its end. Successful closures includes joins during the period even for older roles. Demand growth compares equivalent elapsed periods, with no percentage where the base is zero. Print report follows the selected filters.
- CEO and MD can open a client’s contribution for the current financial year and follow Open Revenue to the same client in the existing ledger. BD team roles do not receive revenue, cost, margin or candidate profiles.

## Agreements

A signed or approved agreement remains valid through its expiry date. Renew extends the same term and retains the original effective date. For a successor with its own start date, add a separate agreement with a distinct title. History preserves revisions and previous document counts. Only current document links are displayed. Keep file sharing restricted in Google Drive.

## Phase F assistance

- **Overview and Delivery** show repeat hiring and delays for the selected accounts. Open a card for the underlying record. A missed first submission or overdue client response uses the limits in Alerts, for open, unfilled requirements. Repeat demand is a reason to ask about future hiring, never a forecast.
- **Client accounts** → open an account for its hiring history, a client brief with a suggested next step, or an editable proposal or follow-up. Review task opens the normal task form. The draft is temporary. There is no send action. Any outgoing communication still requires Rakesh’s explicit written approval.
- **Tasks & meetings** → Meeting notes turns pasted notes into suggested internal tasks. Check each source sentence, owner context, action and date before saving. Today, tomorrow and weekday references use the day of extraction in India. Use explicit dates for older meetings. Only the action and selected date and type are saved for that account. The original meeting remains unchanged.
- **Requirements** → New JD draft → choose a client, paste a JD and select Extract JD details. Check missing terms, review the suggested values and submit for management approval. Edits you made take precedence. The budget stays in the source JD. No placement rates are set.
- **Requirements** or **Delivery** → open a draft or active role and choose Check candidate pool. The estimate uses structured skill tags, role requirements and minimum total experience where available. It excludes previous submissions for that role. The second range covers matching candidates reporting availability within 30 days and confirmed in the last 30 days. The lowest range includes zero. Ask recruitment to check the CV and availability before promising delivery.
- **Business analytics** shows recurring losses and repeat hiring against the chosen period and filters. Similar unambiguous reasons are grouped by wording. Open a card to review the original reasons. Missing reasons are shown separately.

### Data handling

Opening a dashboard makes no model calls. The existing standard ATS model is used on request. Remove personal or confidential details from pasted text before requesting assistance. Basic contact masking cannot detect every name or sensitive detail in prose. Use **Use local checks only** on a JD or meeting to avoid transmitting any text to the model. Account briefs and drafts use a limited set of operational indicators and technology labels. The model does not receive candidate profiles, the account directory, agreement files or the finance ledger. Candidate pool checks, risk alerts and business patterns run locally. If the model is unavailable or returns unusable content, the tool identifies the local fallback.

Access follows current account visibility, including team changes. The server checks access again after model requests. On-demand assistance has a per-user limit of 15 requests per minute and two concurrent requests per running server process. Suggestions alone make no database changes.

## Release and recovery

The release adds no database migrations or automatic assignments. Target and agreement records are saved on explicit actions in separate SQLite RuntimeState entries. The standard release backup covers them. A code rollback can redeploy the previous release without dropping these entries. Do not restore an older database over newer recruitment activity for a frontend rollback.
