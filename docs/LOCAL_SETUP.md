# Local setup

Requires Node.js 20+, npm, and the existing client-owned MySQL 8. Do not install another server or containerize MySQL. Redis remains optional until durable jobs are introduced.

1. Copy `backend/.env.example` to `backend/.env`; configure local credentials and keep the file untracked. URL-encode reserved password characters.
2. Verify server/version, credentials and intended `grid_v2` target. Do not create or modify a database before verification.
3. Install workspace dependencies using `npm.cmd install` (attempted in this environment; it stalled without output, likely package access/cache limitation, and was stopped).
4. Start `npm.cmd run dev:api`, `npm.cmd run dev:web`, or `npm.cmd run dev:mobile`.

Only scaffold-level screens and a health route exist. Auth, persistence, feature screens and reliable runtime setup remain incomplete.
