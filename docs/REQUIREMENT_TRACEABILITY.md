# Requirement traceability

| Requirement | Source | Implementation mapping | Status |
|---|---|---|---|
| Preserve V101 design and behavior | Both HTML prototypes | `references/` and inventories | In analysis |
| Phase 1 boundary | Signed contract PDF, pages 2–3 | `PHASE_1_TASKS.md` | Extracted; implementation in progress |
| Phase 2 held | Signed contract PDF, pages 3–4 | `PHASE_2_TASKS.md` | Not implemented |
| Retail margin Admin-only | Brief §9.2 | API response filtering and guards | Not implemented |
| MySQL only; never reset | Brief §6 | Prisma schema | Draft only; DB untouched |
| Native mobile, no WebView | Brief §§5,15 | Expo app | Foundation only |
