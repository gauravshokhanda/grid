# Development progress

| Module | Status | Backend | Web | Mobile | Database | Tests, blockers, next step |
|---|---|---|---|---|---|---|
| Contract and references | EXTRACTED | Contract scope and prototype field inventories recorded | Prototype inventory only | Prototype inventory only | — | Phase 1 / Phase 2 conflicts documented; exact six access-level labels and unresolved business rules remain clarification items |
| Project foundation | IMPLEMENTED | NestJS app, validation, security headers, Swagger, Prisma service | Next.js App Router shell and login placeholder | Expo shell | MySQL Prisma schema and reviewed-from-empty migration draft | npm install and backend/frontend builds pass; mobile TypeScript check passes |
| Authentication | IN_PROGRESS | Email/password login, bcrypt verification, JWT access and hashed rotating refresh token, session revocation, /me, web HttpOnly refresh-cookie endpoints | Login form and refresh-backed workspace session | Native sign-in and SecureStore token persistence/rotation | Session/token models drafted | No DB-backed runtime acceptance; forgot/reset, OTP provider, activation admin workflows and API tests remain |
| Users and permissions | IN_PROGRESS | Role/page permission guard with Admin bypass | Workspace session loads current profile; no role-aware navigation yet | Sign-in only; no role-aware navigation yet | Role, permission, assignment tables | Contract defines six levels but labels/permissions remain unresolved; unit tests cover the guard only |
| Admin Masters | IN_PROGRESS | Insert-only idempotent seed script; supports first Admin from private env values | Not integrated | Not integrated | Master models drafted | Seed not run; needs privately configured backend/.env and verified local grid_v2 target |
| Leads and calculations | IN_PROGRESS | V101 industrial estimate and priority scoring in shared Decimal.js module | Not integrated | Not integrated | Industrial, retail, TEaaS extension models drafted | Calculation tests pass; fuel density ambiguity and retail/TEaaS formulas documented as unresolved |
| Tasks and follow-ups | SCHEMA DRAFT | Task, assignment, comments, reminders and follow-up records | Not integrated | Not integrated | Schema drafted | CRUD, cadence execution and workflow tests remain |
| Field activity | SCHEMA DRAFT | Attendance, field session, visit, GPS, stop, attachment and offline-sync records | Not integrated | Not integrated | Schema drafted | API, consent/permission UX, device location, upload storage and offline sync remain unverified |
| Reporting timings, settings, activity and trash | SCHEMA DRAFT | Supporting schema records | Not integrated | Not integrated | Schema drafted | Workflows and authorization still need implementation |
| Phase 2 modules | DOCUMENTED ONLY | — | — | — | — | Proposal Builder, vendor/item/inventory, analytics, People/leave, announcements and push remain out of scope |

## Database boundary

Local MySQL80 is running, but `backend/.env` is absent. Credentials and the intended `grid_v2` database have not been verified. No database was queried, created, migrated, seeded, or modified. The migration SQL was generated from the Prisma schema for review only and must not be applied until the connection target is verified and the SQL is reviewed.

The web and native sign-in clients and web-cookie endpoints compile, but cannot be exercised against the API until database configuration, migration, and an active Admin account are available. They are not yet end-to-end accepted.
