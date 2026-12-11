# Role and permission matrix

## Permission source and unresolved levels

The signed contract requires Admin-created custom roles using **six access levels per page**, but supplies no names or definitions. The original V101 Web and Mobile prototypes contain page visibility and isolated Admin-only examples, but no definition of the six-level scale. Until written confirmation arrives, this project will not assign guessed meanings to levels 2–6, persist a guessed role, or present a guessed editor. Existing API authorization treats `accessLevel > 0` as page access and Admin bypasses page mappings; this is not evidence that the contract's six-level behavior is complete.

Undefined permission is denied. Backend services must enforce access independently of the sidebar. Admin setup remains web-only. Retail margin remains Admin-only for every role and endpoint.

## Current page-level behavior

| Page / pageKey | Admin | Manager | Member / custom role | Scope and current status |
|---|---|---|---|---|
| Today / `TODAY` | Own personal data | Own personal data | Own personal data when granted | Token-derived personal scope; page action levels are not individually differentiated. |
| Dashboard / `DASHBOARD` | Organization | Self and active direct reports | Own records if permission is granted | API and drilldowns enforce role scope. Retail margin is Admin-only. |
| Industrial leads / `INDUSTRIAL_LEADS` | Existing Admin behavior | Existing scoped behavior | Own/team based on service rules | CRUD access levels are not mapped to six contract levels. |
| Retail leads / `RETAIL_LEADS` | Admin margin visible | No margin | No margin | Margin filtering exists; full action matrix/custom role semantics unresolved. |
| TEaaS leads / `TEAAS_LEADS` | Existing Admin behavior | Existing scoped behavior | Own/team based on service rules | CRUD levels and custom role semantics unresolved. |
| Tasks / `TASKS` | Existing Admin behavior | Existing scoped behavior | Assigned/created scope where implemented | CRUD action differentiation not established. |
| Field Activity / `FIELD_ACTIVITY` | Admin overview | Direct report route access; organization web overview currently Admin-only | Own records/routes | Contract and implementation brief conflict on Manager team map; see `CLIENT_CLARIFICATIONS.md`. |
| Admin Users, Masters, Offices, Reporting Timings, Settings, System Activity | Admin-only for available APIs | Denied | Denied | Settings and custom-role editor remain unavailable; implemented configuration endpoints are server-side Admin checked. |
| Trash / `TRASH` | Organization Trash; restore and permanently delete | Explicit permission required; list and restore records deleted by self only; permanent deletion denied | Explicit permission required; list and restore records deleted by self only; permanent deletion denied | Standard Manager/Member roles receive level-1 page access from the idempotent seed. Backend applies deleter-only scope and Admin-only permanent deletion. Broader team restoration is not inferred. |

## Existing technical representation

Prisma `RolePermission` stores one integer `accessLevel` per Role/Permission pair. The backend permission guard currently compares that integer with a minimum page threshold. It does not implement separate view/create/edit/delete/export levels. Do not infer a migration from the integer column to six semantics until client supplies the level catalog and resource-scope rules.

## Required confirmation

Ask the client for the exact six labels, numeric ordering, action permissions included at each level, how levels affect record scopes, and whether action grants compose with page grants. Until then custom-role writes must remain unavailable or fail closed; preserve existing Admin, Manager and Member behavior. Tests must verify denied defaults and ensure custom roles can never expose organization-wide data or Retail margin.
