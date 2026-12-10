# Development progress

| Module | Status | Backend | Web | Mobile | Database | Tests, blockers, next step |
|---|---|---|---|---|---|---|
| Contract and references | EXTRACTED | Contract scope and prototype field inventories recorded | Prototype inventory only | Prototype inventory only | — | Phase 1 / Phase 2 conflicts documented; exact six access-level labels and unresolved business rules remain clarification items |
| Project foundation | IMPLEMENTED | NestJS app, validation, security headers, Swagger, Prisma service with startup DB confirmation | Next.js App Router shell and login placeholder | Expo shell | MySQL `grid_v2` migrated; 53 application tables | Startup logs connected database name; startup fails with safe guidance if DB connection/target check fails |
| Authentication | IN_PROGRESS | Email/password login, bcrypt verification, JWT access and hashed rotating refresh token, session revocation, /me, web HttpOnly refresh-cookie endpoints | Login form and refresh-backed workspace session | Native sign-in and SecureStore token persistence/rotation | Session/token models applied | API login, cookie refresh, profile, logout, stale-token rejection and cookie clearing passed. Browser UI interaction, forgot/reset and OTP provider remain |
| Users and permissions | IN_PROGRESS | Role/page permission guard with Admin bypass | Workspace session loads current profile; no role-aware navigation yet | Sign-in only; no role-aware navigation yet | Role, permission, assignment tables | Contract defines six levels but labels/permissions remain unresolved; unit tests cover the guard only |
| Admin Masters | IN_PROGRESS | Insert-only idempotent seed script; supports first Admin from private env values | Not integrated | Not integrated | 3 roles, 59 plant types, 256 equipment names, 304 plant-equipment mappings, 32 fuels, 5 scoring rules and 7 follow-up rules seeded | DB-backed Admin Masters screens and remaining reference masters are not implemented |
| Leads and calculations | IN_PROGRESS | V101 industrial estimate and priority scoring in shared Decimal.js module | Not integrated | Not integrated | Industrial, retail, TEaaS extension models drafted | Calculation tests pass; fuel density ambiguity and retail/TEaaS formulas documented as unresolved |
| Tasks and follow-ups | SCHEMA DRAFT | Task, assignment, comments, reminders and follow-up records | Not integrated | Not integrated | Schema drafted | CRUD, cadence execution and workflow tests remain |
| Field activity | SCHEMA DRAFT | Attendance, field session, visit, GPS, stop, attachment and offline-sync records | Not integrated | Not integrated | Schema drafted | API, consent/permission UX, device location, upload storage and offline sync remain unverified |
| Reporting timings, settings, activity and trash | SCHEMA DRAFT | Supporting schema records | Not integrated | Not integrated | Schema drafted | Workflows and authorization still need implementation |
| Phase 2 modules | DOCUMENTED ONLY | — | — | — | — | Proposal Builder, vendor/item/inventory, analytics, People/leave, announcements and push remain out of scope |

## Database boundary

`backend/.env` is present with local DB settings. The connection is verified at `127.0.0.1:3306` against `grid_v2`; migration `20261209180000_phase1_foundation` is applied and Prisma reports the schema up to date. The initial apply failed because the SQL file had a UTF-8 BOM; only the failed migration metadata row existed, so it was marked rolled back, the BOM removed, and the migration applied. No existing application tables or records were present before apply.

The backend dev server is running locally. Health check returned 200; web-login and logout API smoke checks returned 201 and revoked the test session. The active Admin account and stored password hash are verified. Browser UI and mobile client flows remain unverified.
