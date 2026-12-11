# Dynamic roles and permissions manual testing

Web: http://localhost:3000/admin/roles

User assignments: http://localhost:3000/admin/users

API: http://127.0.0.1:5000/api/v1

Use only synthetic local records in verified grid_v2. Never reset the database or deactivate client accounts. The automated runner reads credentials privately from backend/.env and never writes tokens or passwords to results. Run it from the repository root with node docs/testing/run-roles-api-checks.cjs. It retains synthetic records and disables its users/roles afterward.

49 authenticated API assertions passed on 2026-12-12. Automated evidence is in roles-api-results.json. Browser cases below are Pending. The six client levels are unresolved and are not mapped to action permissions. Field Activity retains existing Member-only capture and Admin-only reporting restrictions. Import and general Reports/Analytics are not implemented in this Phase 1 slice.

## ROLE-UI-01: Role editor controls

Steps: Create a role. Enter its name and description. Navigate module links. Toggle individual actions, Select module, Deselect module, Check All and Uncheck All. Change visibility independently. Save and reload.

Expected: Counts match checked actions. View dependencies are respected. Saved actions and scope persist.

Status: Pending

## ROLE-UI-02: Cancel preserves saved grants

Steps: Edit an existing custom role. Change its name, scope and permissions. Cancel and reopen.

Expected: Saved values remain unchanged. No role mutation audit event is added.

Status: Pending

## ROLE-UI-03: Duplicate and activation

Steps: Duplicate a custom role. Rename the copy and edit its permissions. Disable it. Assign it using Users, then reactivate it.

Expected: Original stays unchanged. Inactive assignment is rejected. Reactivated role is selectable.

Status: Pending

## ROLE-UI-04: Navigation, buttons and direct URLs

Steps: Sign in as a view-only custom role. Inspect sidebar and Tasks/Leads controls. Open /admin/roles, /tasks/new and a lead edit URL directly.

Expected: Unauthorized navigation and actions are absent. Direct URL shows Access restricted. API rejects attempted mutations.

Status: Pending

## ROLE-UI-05: Live permission refresh and token renewal

Steps: Keep a custom-role browser tab open. Change its grants as Admin in another session. Refocus or wait 15 seconds. Keep the tab open past access-token expiry.

Expected: Sidebar, pages and buttons refresh without login. Valid refresh cookie renews access. Revoked or inactive sessions are denied.

Status: Pending

## ROLE-UI-06: Scoped assignment forms

Steps: Grant Edit without Assign and open Retail and Task edit pages. Then grant Assign with Team visibility and reopen selectors. Change task assignees and save.

Expected: Forms load without Assign. Selectors show only allowed active names. Changes persist and denied operations show errors.

Status: Pending

## ROLE-UI-07: Private attachment download

Steps: Open a task with a synthetic attachment under a role with Download, then revoke Download.

Expected: Authorized button downloads with Bearer authentication. Revoked Download button disappears and direct API request is denied.

Status: Pending

## ROLE-UI-08: Retail privacy across surfaces

Steps: Give a custom role all allowed Retail actions and All visibility. Inspect list, details, calculation, activities, Today, Dashboard and Trash.

Expected: No Retail margin field or value is exposed. Configuration and permanent deletion stay Admin-only.

Status: Pending

## ROLE-UI-09: Built-in roles and last Admin

Steps: Use synthetic Admin, Manager and Member sessions to inspect existing workflows. In a dedicated isolated fixture with one active Admin, attempt demotion/deactivation and concurrent demotions.

Expected: Built-in role behavior is preserved. At least one active Admin remains. Do not deactivate existing client accounts.

Status: Pending

## ROLE-UI-10: Six client access-level definitions

Steps: Obtain written definitions before mapping the six legacy levels. Review action and visibility rules against them.

Expected: No guessed level definitions. Current actions and visibility stay separately configurable.

Status: Pending
