# Testing report

Updated 2026-12-10 (Asia/Kolkata).

## Passed

- Node.js `v22.17.0`, npm `10.9.2`; npm registry was `https://registry.npmjs.org/` and `npm ping` succeeded.
- Workspace dependencies installed successfully using an E: drive-local npm cache/log directory after the C: drive ran out of space. The user's existing npm cache was left untouched.
- Added a repository-local `.npmrc` so future installs use `E:\upwork\gridv2\.npm-cache`. At the latest check, C: had 0.28 GiB free and E: had 27.86 GiB free; no dependencies were installed during this continuation.
- Backend NestJS production build passed after adding web refresh-cookie endpoints.
- Backend build passed with Prisma startup verification. Health endpoint returned 200; login using the local Admin seed credentials and immediate logout each returned HTTP 201. The temporary test session was revoked; no password or token was printed.
- After aligning the browser API host with `localhost` and adding refresh single-flight/cookie cleanup, API cookie round-trip passed: web login 201, HttpOnly/SameSite=Lax refresh cookie set, refresh 201, profile 200, logout 201; replaying the old refresh cookie returned 401 and cleared it.
- Backend dev server startup confirmed MySQL connection to `grid_v2`; `GET /api/v1/health` returned 200.
- Frontend TypeScript check and Next.js production build passed; routes `/`, `/login`, `/workspace`, and `/_not-found` were generated.
- Mobile TypeScript check passed after adding sign-in, refresh rotation, and SecureStore token persistence.
- Expo dependency compatibility check reported dependencies up to date; its router doctor was skipped because `expo-router/doctor.js` was unavailable.
- Backend Jest: 3 suites, 12 tests passed (industrial estimate arithmetic and scoring, auth token-duration parsing, permission guard behavior).
- Prisma schema validation passed with a process-only placeholder `DATABASE_URL`; Prisma Client generation passed.
- Contract/master/prototype extraction scripts and seed script passed Node syntax checks; contract and prototype inventories were extracted.
- MySQL migration SQL was reviewed: 53 `CREATE TABLE` statements, 54 foreign-key constraints, no `DROP`/`DELETE`/`TRUNCATE`, and no database-selection statements. It was applied only after verifying the intended local `grid_v2` target.
- Local DB connection verified as `grid_v2` on `127.0.0.1:3306`. Migration initially failed because the SQL file contained a UTF-8 BOM; inspection found only `_prisma_migrations` and no application tables. The failed attempt was marked rolled back, BOM removed, migration applied, 53 application tables confirmed, and `prisma migrate status` reported the schema up to date.
- Idempotent master seed completed: 3 roles, 59 plant types, 256 equipment names, 304 plant-equipment mappings, 32 fuels, 5 industrial scoring parameters, and 7 industrial follow-up parameters. Admin account is active with Admin role, and bcrypt comparison against the locally configured seed password passed. Retail prices, dated price history, industry mappings, and Phase 2 catalog were not seeded.
- Missing JWT secrets were generated in the ignored local `.env`. Nest now loads that file using an explicit backend-relative path, independent of the terminal working directory.

## Not verified

- `backend/.env` is present. Its values were not printed. DB connectivity, migration, and seeded master persistence were verified for local `grid_v2`.
- Browser UI interaction, mobile device, provider, upload, offline sync, or deployment was not tested. Web/mobile sign-in screens and clients compile; web auth API behavior passed but browser/device acceptance remains unverified.
- Forgot/reset, OTP provider, complete role administration, lead/task/field activity APIs, role-aware navigation, and end-to-end lead persistence are not complete.

## Boundary

Only the authorized local `grid_v2` database was queried, migrated, and seeded. No production/deployment actions were taken. Source builds and unit tests do not establish browser, provider, or device acceptance.

## 2026-12-10 continuation verification

- **Database:** `npx.cmd prisma migrate status` reported `grid_v2` at `127.0.0.1:3306` up to date. A read-only query confirmed 1 user, 3 roles, 59 plant types, 256 equipment records and 32 fuels. No schema migration or data mutation was performed in this continuation.
- **Backend:** Nest build passed. Jest passed 6 suites and 16 tests, including Today query-scope checks; user creation password hashing, safe response, audit and last-Admin checks; and exact decimal persistence/audit checks for fuel masters.
- **Frontend:** TypeScript check and Next production build passed. Implemented routes include `/today`, `/admin/users`, and `/admin/masters`; other navigation targets render explicit Phase 1 placeholders instead of sample data.
- **Mobile:** TypeScript check passed; no mobile code changed in this continuation.
- **Prisma:** Schema validation passed. No Redis, BullMQ or AWS SDK package is present in workspace manifests/runtime source; unused Redis/AWS variables were removed from `backend/.env.example`.
- **Not verified:** Browser rendering, authenticated runtime calls to the newly added endpoints, create/edit/status/master persistence through the web UI, role matrix editing, file upload, persistent scheduler, and device behavior. No backend API process was listening on localhost:5000 when the smoke check was attempted; start `npm.cmd run dev:api` to exercise the new controllers.
- **Reference gap:** `references/updated-v101/` and sample report files were not found. Preserved root-level V101 web/mobile HTML was used without modification. Six access-level labels remain an unresolved contract clarification.
