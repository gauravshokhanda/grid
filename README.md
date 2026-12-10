# Grid V2

Fresh Phase 1 implementation for Clear Energy. The web, API and native mobile projects are independently runnable with Node.js and the client's existing local MySQL server. This repository does not provision databases or require Docker, Redis, BullMQ, AWS or S3 for local development.

## Current status

Phase 1 authentication and MySQL foundation are in place; authenticated Today, Admin Users, and core Admin Masters slices are implemented. See `docs/DEVELOPMENT_PROGRESS.md` and `docs/TESTING_REPORT.md` for verified scope and remaining work. Configure `backend/.env` from `.env.example` with private local values; confirm the target is `grid_v2` before database operations.

## Applications

- `frontend/` Next.js web application (port 3000)
- `backend/` NestJS REST API (port 5000)
- `mobile/` Expo native application (Metro 8081)
- `shared/` shared TypeScript contracts

See `docs/LOCAL_SETUP.md` for setup and limitations. Uploaded files are stored locally under `backend/uploads/` when upload endpoints are implemented. Phase 2 is not implemented.
