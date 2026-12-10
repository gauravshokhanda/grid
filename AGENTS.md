# Grid V2 agent guidance

## Source of truth and scope
- The immutable client prototypes in `references/` and signed Phase 1/2 contract govern product behavior. Record conflicts in `docs/CLIENT_CLARIFICATIONS.md`; do not invent business decisions.
- Implement Phase 1 only. Phase 2 stays documented until Phase 1 acceptance and authorization.
- Do not use or inspect Grid V1 source code. Future migration work waits for authorized database access.

## Stack and layout
- Independent TypeScript applications: Next.js App Router (`frontend/`), NestJS + Prisma + MySQL (`backend/`), Expo React Native (`mobile/`); shared contracts in `shared/`.
- MySQL only; local server is client-owned. Never create a container/server, reset a database, or apply migrations before credentials and target `grid_v2` are verified.
- Keep original reference files unchanged. Follow the provided design tokens and preserve prototype interaction patterns.

## Security and business rules
- Enforce authorization in backend services and filter sensitive values before responses. Retail profit margin is Admin-only across every surface, export and event.
- Use `Member` in UI copy. Hash passwords, rotate/revoke refresh tokens, validate inputs, and keep secrets out of source control.
- Use synthetic local data. Do not deploy, push, provision cloud resources, or transmit client data to external providers without authorization.
- No production development OTP fallback. Do not expose uploads publicly.

## Conventions and verification
- Validate at API boundaries and keep decimal financial calculations exact.
- Tests/builds must be run before reporting them as passed; distinguish source checks from DB/provider/device acceptance.
- Keep `docs/DEVELOPMENT_PROGRESS.md` and `docs/TESTING_REPORT.md` aligned with actual evidence.
- Never run destructive database commands. Review migration SQL before applying it.
