# Testing report

Updated 2026-12-09 (Asia/Kolkata).

## Passed

- Node.js `v22.17.0`, npm `10.9.2`; npm registry was `https://registry.npmjs.org/` and `npm ping` succeeded.
- Workspace dependencies installed successfully using an E: drive-local npm cache/log directory after the C: drive ran out of space. The user's existing npm cache was left untouched.
- Added a repository-local `.npmrc` so future installs use `E:\upwork\gridv2\.npm-cache`. At the latest check, C: had 0.28 GiB free and E: had 27.86 GiB free; no dependencies were installed during this continuation.
- Backend NestJS production build passed after adding web refresh-cookie endpoints.
- Frontend TypeScript check and Next.js production build passed; routes `/`, `/login`, `/workspace`, and `/_not-found` were generated.
- Mobile TypeScript check passed after adding sign-in, refresh rotation, and SecureStore token persistence.
- Expo dependency compatibility check reported dependencies up to date; its router doctor was skipped because `expo-router/doctor.js` was unavailable.
- Backend Jest: 3 suites, 12 tests passed (industrial estimate arithmetic and scoring, auth token-duration parsing, permission guard behavior).
- Prisma schema validation passed with a process-only placeholder `DATABASE_URL`; Prisma Client generation passed.
- Contract/master/prototype extraction scripts and seed script passed Node syntax checks; contract and prototype inventories were extracted.
- MySQL migration SQL was reviewed: 53 `CREATE TABLE` statements, 54 foreign-key constraints, no `DROP`/`DELETE`/`TRUNCATE`, and no database-selection statements. It has not been applied; the DB target is controlled by the missing private connection configuration.

## Not verified

- `backend/.env` is absent. Do not put the actual password in chat; configure it locally and verify the connection resolves specifically to `grid_v2` before database work.
- No MySQL connection, database existence, migration apply, seed, or persisted-data behavior was tested.
- No browser interaction, authenticated API request, mobile device, provider, upload, offline sync, or deployment was tested. Web/mobile sign-in screens and clients compile but are not runtime-accepted.
- Forgot/reset, OTP provider, complete role administration, lead/task/field activity APIs, role-aware navigation, and end-to-end lead persistence are not complete.

## Boundary

No database was queried or changed. No production/deployment actions were taken. Source builds and unit tests do not establish database, browser, provider, or device acceptance.
