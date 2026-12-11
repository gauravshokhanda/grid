# Business rules

Confirmed in the user brief, pending reconciliation with contract and prototypes:

- Roles include Admin, Manager, Member and custom roles.
- Use “Member” in user-facing text.
- Retail profit margin is Admin-only on every surface, including APIs, exports, events and caches.
- Mobile cache synchronizes with backend; it is not an independent source of truth.
- Do not infer formulas, follow-up cadence, score thresholds or approval rules. Extract evidence before implementation.
- The signed contract places the general Reports & Analytics module and every mockup report in Phase 2; do not expose or implement it before Phase 1 acceptance and Phase 2 authorization. The Field Activity day report is a separate Phase 1 Field Activity deliverable.
- Retail margin is Admin-only across report metadata, queries, summaries, charts, detail rows and exports. Future reports must reuse authoritative lead calculations and historical price basis; do not invent savings, volume, conversion or price-spread formulas. See `REPORT_SCOPE_MATRIX.md`.

## Today

- Today is personal for Admin, Manager and Member. The authenticated user ID is the only source for task assignments, lead ownership, recipient reminders, attendance and saved visits.
- Today calendar boundaries use the Asia/Kolkata business date and the half-open interval `[start, next day start)`. API timestamps remain ISO UTC values.
- Active task counts exclude completed/cancelled and soft-deleted tasks. Overdue tasks have `dueAt` earlier than the request time; tasks due today use the full current IST calendar date.
- Follow-ups are pending rows on non-deleted leads owned by the caller. A follow-up is overdue when its due date is before the current IST day; due-today rows use the current IST calendar window.
- Today displays saved `Attendance` and `FieldVisit` data only. Planned visits, location, GPS route, or an unsaved check-in state are not inferred.
- Task and follow-up completion actions validate the caller’s access to the task or lead before mutating records.

## Field Activity and attendance

- Office Attendance and a field working session are separate records and independent actions.
- Only an active field-based Member can start a tracked working session. A unique nullable session key prevents simultaneous active sessions for one Member; repeated start returns that session.
- GPS capture starts only after explicit Start my day and granted foreground/background permission. It stops at End my day and logout. Offline records are device-timestamped and remain queued until the API acknowledges their IDs.
- Office check-in uses the assigned active Office's saved coordinates and the signed contract's fixed 200 m radius. The original V101 120 m annotation is superseded. Checkout can occur outside that radius.
- Late attendance uses a Member's saved reportDue plus saved graceMinutes (30 minutes prototype default), in Asia/Kolkata time.
- Site check-in requires an active field session, accessible non-deleted lead with saved coordinates, a recorded location and a reason outside the 200 m prototype radius. Site checkout has no radius check.
- GPS batch points must belong to the caller's session and have device timestamps between session start and end. Event IDs make replay idempotent; out-of-order timestamps are stored and routes sort by captured timestamp.
- Recorded distance is Haversine distance between GPS samples, not road-network distance. No missing path is synthesized.
- A no-signal alert means no received point for at least 15 minutes during an active session. An unplanned stop is a stationary GPS cluster of at least 10 minutes with no customer pin within 200 m. The stationary radius is a configurable 50 m development default (`FIELD_STOP_RADIUS_METERS`) pending client confirmation; a GPS gap longer than 15 minutes breaks the cluster.
- GPS collection defaults to 60 seconds in development (`EXPO_PUBLIC_GPS_INTERVAL_MS`) and is configurable. This is not a client-approved battery or cadence policy.
- Web Field Activity monitor and organization overview API are Admin-only per the current implementation brief. Manager route reads are restricted to direct reports, consistent with signed contract access.
- GPS retention/purge duration and approved map-provider credentials remain client clarification items.
# Admin scoring and configuration rules confirmed from current source material

- Industrial score categories and point bands are listed in `LEAD_RESCORING_RULES.md`; total priority bands are High ≥70, Medium ≥45, otherwise Low.
- TEaaS uses the Industrial rubric on heat load, with heat-load bands 3,000,000/1,500,000/750,000/300,000 kcal/month for 30/25/18/10 points, positive heat load 4, and zero/missing 0. Current engine has other category formulas matching Industrial.
- Retail monthly margin is quantity/month × (configured margin per cylinder − offered discount). V101 score scale is 0 at ₹10,000/month and 100 at ₹500,000/month, linearly rounded between; priority bands match Industrial. Retail margin is Admin-only.
- V101 price dates are inclusive; latest start date wins an overlap; open end is allowed; a gap falls back to the latest earlier record. Runtime implementation has not been verified against this full rule.
- Follow-up seed/example cadence is in days: New 2, Contacted 3, Qualified 7, Site Survey 7, Proposal Sent 3, Negotiation 2, On Hold 30. Won/Lost and edits to already scheduled rows remain unspecified.
- V101 sample Retail prices/margins are demonstrations and are not approved defaults.
