# Dynamic roles and permissions manual testing

Web: http://localhost:3000/admin/roles

User assignments: http://localhost:3000/admin/users

API: http://127.0.0.1:5000/api/v1

Use synthetic records in verified local grid_v2. Never reset the database or disable client accounts. Run the automated API check with node docs/testing/run-roles-api-checks.cjs. Its synthetic users and roles are disabled after completion; test records are retained.

62 authenticated API assertions passed on 2026-12-12. Evidence: roles-api-results.json. Browser/manual cases remain Pending. The signed contract does not define its six access-level meanings, so they remain unmapped. Action grants and own/team/all visibility remain separately configurable. No mobile, AWS or Phase 2 work was done.

## ROLE-UI-01: Role editor controls

Steps: Create a role. Enter its name and description. Navigate modules. Toggle actions, Select module, Deselect module, Check All and Uncheck All. Change visibility. Save and reload.

Expected: Counts match. Grants and scope persist. View dependencies are respected.

Status: Pending

## ROLE-UI-02: Cancel preserves saved grants

Steps: Edit a custom role. Change its name, scope and permissions. Cancel and reopen.

Expected: Saved values remain unchanged. No mutation is saved.

Status: Pending

## ROLE-UI-03: Duplicate and activation

Steps: Duplicate a custom role. Rename and edit the copy. Disable it, attempt assignment, then reactivate.

Expected: Original is unchanged. Inactive assignment is rejected. Reactivated role can be assigned.

Status: Pending

## ROLE-UI-04: Navigation, controls and direct URLs

Steps: Sign in as a view-only custom role. Inspect navigation and buttons. Open /admin/roles, /tasks/new and a lead edit URL directly.

Expected: Denied navigation and controls are absent. Direct URL shows Access restricted. API rejects mutations.

Status: Pending

## ROLE-UI-05: Live permission refresh

Steps: Keep a custom-role tab open. Change grants as Admin elsewhere. Refocus or wait 15 seconds; keep the tab open past token expiry.

Expected: Permissions refresh without sign-in. Valid refresh renews the access token. Revoked sessions are denied.

Status: Pending

## ROLE-UI-06: Scoped assignment forms

Steps: Grant Edit without Assign. Open Task and Retail editors. Then grant Assign with Team visibility and try reassignment.

Expected: Editors load without Assign. Selectors only show scoped active names. Out-of-scope updates are denied.

Status: Pending

## ROLE-UI-07: Private attachment download

Steps: Open a task with a synthetic attachment under a role with Download, then revoke Download.

Expected: Download uses authenticated API request. The control disappears and direct request is denied after revocation.

Status: Pending

## ROLE-UI-08: Retail privacy across surfaces

Steps: Give a custom role all allowed Retail actions and All visibility. Inspect Retail, calculation, activity, Today, Dashboard and Trash.

Expected: Retail margin remains absent. Configuration and permanent deletion stay Admin-only.

Status: Pending

## ROLE-UI-09: Built-in roles and last Admin

Steps: Use synthetic Admin, Manager and Member sessions. In an isolated synthetic fixture with one active Admin, attempt concurrent demotions.

Expected: Built-in behavior is preserved. At least one active Admin remains. Do not deactivate client accounts.

Status: Pending

## ROLE-UI-10: Six client access-level definitions

Steps: Obtain written client definitions before mapping the six legacy levels.

Expected: No unconfirmed meaning is assigned. Action and visibility options stay independent.

Status: Pending
