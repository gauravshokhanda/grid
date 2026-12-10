# Grid V2

Fresh Phase 1 implementation for Clear Energy. The web, API and native mobile projects are independently runnable; local MySQL is client-managed and is never provisioned by this repository.

## Current status

Reference analysis and application foundation are in progress. See `docs/DEVELOPMENT_PROGRESS.md` and the inventories under `docs/`. No database changes have been applied. Configure `backend/.env` from `.env.example` only after verifying the local MySQL target and credentials. Dependencies have not installed and the app shells have not been build-verified.

## Applications

- `frontend/` Next.js web application (port 3000)
- `backend/` NestJS REST API (port 5000)
- `mobile/` Expo native application (Metro 8081)
- `shared/` shared TypeScript contracts

See `docs/LOCAL_SETUP.md` for setup and limitations. Phase 2 is not implemented.
