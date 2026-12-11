# Dashboard metrics and data boundaries

The Dashboard reads existing Grid V2 database records through `GET /api/v1/dashboard/summary`. It does not use sample metrics. Organization scope belongs to Admin, team scope to Manager (self plus active direct reports), and own scope to Member and custom roles with Dashboard permission. Lead and task list drilldowns use the same record scope. Retail margin is Admin-only in the API, UI, and CSV.

## Date windows

The default is the last six complete calendar months in Asia/Kolkata. Other presets are Today, Yesterday, Last week (Monday through Sunday), and the last 3, 6, or 12 complete calendar months. Custom start and end dates are inclusive IST calendar dates; database queries use an exclusive bound at the next local day. Prior-period comparisons use the immediately preceding window of the same duration. Month presets compare to the previous equal number of full calendar months.

## Measures

| Dashboard measure | Source and calculation | Period / caveat |
|---|---|---|
| Leads created | Count non-deleted `Lead` records by `createdAt`. | Selected window; current owner determines team attribution. |
| Proposals sent | Distinct lead IDs with `LeadStageHistory.toStage = PROPOSAL_SENT`. | Transition date within window; repeated entries count once. |
| Won | Distinct lead IDs with a Won transition in the window whose current stage is still `WON`. | Reopened or currently Lost leads do not count as currently Won. |
| Previous-period comparisons | Recalculate created, proposal and Won measures over previous equal-duration window. | Saving pipeline has no historical calculation snapshot and is not compared. |
| Current open pipeline | Non-deleted leads in New, Contacted, Qualified, Site Survey, Proposal Sent, Negotiation, or On Hold; grouped by stage and lead type. | Current state, not restricted to selected dates. Won and Lost are excluded. |
| Priority | Latest `LeadCalculation.priority` for each current open lead; missing values are Unrated. | Current state; one priority per lead. |
| Industrial fuel pipeline | Sum latest calculation `fuelKgPerMonth`. | Current open Industrial leads; kg/month. |
| Industrial customer saving/year | Sum latest `savingPerYear`; when absent, use `savingPerMonth × 12`. | Current open Industrial leads; ₹/year. |
| TEaaS heat load | Sum saved estimate `gcalPerMonth`. | Current open TEaaS leads; Gcal/month. |
| TEaaS customer saving/month | Sum latest calculation `savingPerMonth`; otherwise saved estimate `savingPerMonth`. | Current open TEaaS leads; ₹/month. |
| Saving pipeline/year | Industrial customer saving/year plus TEaaS saving/month × 12. | Current open pipeline; exact Decimal.js aggregation serialized to four decimal places. It is not a realized-savings measure. |
| Retail supplying | Count current Retail leads in stage Won. | Current state. |
| Retail margin/month | Sum latest calculation `retailMarginAmount` across open Retail leads. | Current state; Admin only. |
| Tasks by status | Group non-deleted task entities by current status when at least one scoped Member is assigned. | Current state; multi-assignee task counted once. |
| Overdue tasks | Non-deleted Open/In Progress tasks with `dueAt < now`, assigned to at least one scoped Member. | Current instant. |
| Pending follow-ups | Non-deleted leads' follow-ups with `completedAt IS NULL`. | Current state. |
| Due today / overdue follow-ups | Pending follow-ups whose `dueAt` is within today's IST bounds / before today's IST start. | Current Asia/Kolkata business date. |
| Follow-ups due/completed in period | Pending `dueAt` / non-null `completedAt` within selected window. | Selected dates; follow-ups for soft-deleted leads are excluded. |
| Checked in, late, marked absent, on leave, no record | Active scoped user count and saved `Attendance` rows for today's IST `workDate`. | No record is not automatically classified as absent. On-leave appears only if stored attendance says ON_LEAVE. |
| Field visits | Count saved `FieldVisit` rows by `checkInAt`. | Selected and prior windows; not GPS route or travel data. |
| Member win rate | Current-Won transition lead count divided by leads created for the current owner × 100. | Selected period; when there are no leads, displayed as n.a. |

## Availability boundaries

- The database has no Leave or leave-approval model. The “Who’s out” panel reports Leave data unavailable.
- Office currently has a name and address but no State or job-title field. The team view shows saved role key and office name.
- GPS route, travel-time, unplanned-stop, and visit-duration workflows are not integrated. Visit and Attendance cards use saved rows only.
- Reports & Analytics, People, and Leave are Phase 2 in the signed scope. V101 prototype appearance does not authorize those workflows in Phase 1; see `CLIENT_CLARIFICATIONS.md`.
- An empty local database produces zero lead, task, attendance, and visit counts. No synthetic or V101 sample numbers are substituted.

## Endpoint contract

- `GET /api/v1/dashboard/summary?range=today|yesterday|lastweek|3|6|12|custom&from=YYYY-MM-DD&to=YYYY-MM-DD`
- `GET /api/v1/dashboard/operations`
- Both require an access token and Dashboard permission. Invalid/future/reversed custom dates are rejected. Admin bypasses role mapping; every other role needs Dashboard access level 1 or higher.
