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

## Release and recovery

The release adds no database migrations or automatic assignments. Target and agreement records are saved on explicit actions in separate SQLite RuntimeState entries. The standard release backup covers them. A code rollback can redeploy the previous release without dropping these entries. Do not restore an older database over newer recruitment activity for a frontend rollback.
