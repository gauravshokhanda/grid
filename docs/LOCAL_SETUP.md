# Local setup

Requires Node.js 20+, npm, and the existing client-owned MySQL 8. Do not install another server or containerize MySQL. Local web, API and mobile development must not require Docker, Redis, BullMQ, AWS or S3. Local uploads use `backend/uploads/`; durable scheduled work will use MySQL plus NestJS Scheduler.

1. Copy `backend/.env.example` to `backend/.env`; configure local credentials and keep the file untracked. URL-encode reserved password characters. Copy `frontend/.env.example` to `frontend/.env.local` only when overriding the default local API URL. Mobile API URL examples are in `mobile/.env.example`.
2. Verify server/version, credentials and intended `grid_v2` target. Do not create or modify a database before verification.
3. Install workspace dependencies with `npm.cmd install` from the project root when required; the project-local npm cache is on E:.
4. Start `npm.cmd run dev:api`, `npm.cmd run dev:web`, or `npm.cmd run dev:mobile` from the project root. The backend script is `start:dev`, exposed by the root `dev:api` command.

Authentication and the MySQL foundation are implemented. Today and Admin Users are the first authenticated feature slices. Other Phase 1 workflows remain in progress; see `DEVELOPMENT_PROGRESS.md` for current boundaries.
