---
plan: ataraxia-backoffice-menu
prompt: ./ataraxia-backoffice-menu.prompt.txt
status: implemented
created: 2026-12-09
updated: 2026-12-29
branch: feat/assets-pricing
owner: DaniZakaria63
---

# Plan — Ataraxia Asset Management & Pricing Menu Group in BackOffice

> This plan is derived from the prompt at `ataraxia-backoffice-menu.prompt.txt`. The prompt is authoritative;
> this file records how the repository will satisfy it. Delete nothing from the prompt's scope
> without an explicit decision below.

## 1. Source prompt (verbatim)

> Add the Ataraxia navigation menu group to gateway-backoffice on branch feat/assets-pricing covering all asset management and pricing operations for Android Ataraxia: Catalog, Releases (with archive/preview upload), Offers & Pricing (clearly separating Account Tier Plans from Standalone Furniture/Peripherals), Publish & Rollback, Customer Library Support, and Delivery Health & Audit. Wire shared Zod schemas, Hono BFF routes (/api/admin/ataraxia/*) calling MemeChat-Gateway /internal/admin/ataraxia/*, and Vitest BFF contract tests.

## 2. Goal and non-goals

- Goal: Add a first-class **Ataraxia** navigation group to the operator console sidebar and router, backed by shared Zod schemas (`shared/admin-api/ataraxia.ts`), Hono BFF proxy routes (`server/src/routes/ataraxia.ts`), binary upload forwarding in `server/src/gateway/live.ts`, and complete React 19 + TanStack Query UI pages under `src/features/ataraxia/`.
- Non-goals: Altering existing AI Providers, Abilities, Models, App Clients, or Users pages; introducing mock runtime fallbacks (BFF stays live-only).

## 3. Current state

- Implemented on `feat/assets-pricing`: `shared/admin-api/ataraxia.ts`, `server/src/gateway/live.ts` (`adminUpload`), `server/src/gateway/mappers.ts`, `server/src/routes/ataraxia.ts`, `server/src/ataraxia.test.ts` (26 contract tests), `src/features/ataraxia/**` (6 pages + dialogs/hooks/queries/mutations), and sidebar/router/topbar integration.
- Verified end-to-end against live `MemeChat-Gateway` `/internal/admin/ataraxia/*` (zero contract mismatches).

## 4. Decisions and assumptions

| # | Decision / assumption | Rationale | Needs confirmation? |
|---|---|---|---|
| D1 | Group all six Ataraxia screens under one product domain `src/features/ataraxia/` | Matches `AGENTS.md` architecture rule: one domain per product area with public `index.ts` | no |
| D2 | Explicitly distinguish `offerCategory: "account_tier" | "standalone_item" | "bundle"` in Offers & Pricing UI and Zod schemas | Enforces business separation between Account Tier Plans and Furniture/Peripheral Standalone Buys | no |
| D3 | Add `adminUpload()` helper in `server/src/gateway/live.ts` with 120s timeout for multipart/binary uploads | Avoids breaking existing 10s JSON `adminFetch` contract while supporting ZIP release & preview uploads | no |

Open questions (blocking vs non-blocking):

- None (all decisions validated with TypeSafe Jev `jev-1.14.0`).

## 5. Implementation plan

| # | Step | Files / areas | Depends on | Owner |
|---|---|---|---|---|
| 1 | Shared Zod schemas & exports | `shared/admin-api/ataraxia.ts`, `shared/admin-api/index.ts` | — | `codex` / `agy` |
| 2 | BFF upload helper + `/api/admin/ataraxia` routes + contract tests | `server/src/gateway/live.ts`, `server/src/gateway/mappers.ts`, `server/src/routes/ataraxia.ts`, `server/src/routes/admin.ts`, `server/src/ataraxia.test.ts` | 1 | `codex` / `agy` |
| 3 | Frontend feature module `src/features/ataraxia/` (Catalog, Releases, Offers & Pricing, Publish & Rollback, Library Support, Delivery Health & Audit) | `src/features/ataraxia/**` | 1, 2 | `codex` / `agy` |
| 4 | Navigation, router, and topbar integration | `src/app/router.tsx`, `src/components/layout/app-sidebar.tsx`, `src/components/layout/topbar.tsx` | 3 | `agy` |
| 5 | Run all requested quality gates. Verify against the live Gateway when its handlers are available. | lint, typecheck, test, build, plans:check | 4 | `codex` |

## 6. Contract and data impact

- Shared Zod schemas: `shared/admin-api/ataraxia.ts` (assets, releases, offers with `offerCategory`, revisions, publish/rollback, customer library, delivery health, audit entries).
- BFF routes: `/api/admin/ataraxia/{health,assets,releases,previews,offers,revisions,publish,rollback,customers,audit}`.
- Gateway contract: matches `MemeChat-Gateway` `/internal/admin/ataraxia/*` on branch `feat/assets-pricing`.
- Database/migrations: owned by `MemeChat-Gateway` (`migrations/0012_ataraxia_asset_store.sql`).
- UI/route changes: new **Ataraxia** sidebar group with 6 routes under `/ataraxia/*`.

## 7. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| NodeNext `.js` import mismatch in `server/` or `shared/` | Medium | High (typecheck fails) | Always use `.js` extensions in `shared/` and `server/`, verify with `npm run typecheck` |
| `mappers.ts` camelizing arbitrary translation locale keys | Medium | Medium | Add `translations` and `placement_types` handling carefully / preserve locale map keys in `PRESERVE_KEYS` |
| Semantic token violation in UI | Low | Medium | Use only shadcn semantic classes (`bg-card`, `text-muted-foreground`, etc.) and run `npm run lint` |

## 8. Verification plan

- [x] `npm run lint`
- [x] `npm run typecheck`
- [x] `npm test` (8 test files, 55/55 passing including 26 new `server/src/ataraxia.test.ts` contract tests)
- [x] `npm run build` (`tsc` + `vite build` + `tsc -p server/tsconfig.json`)
- [x] `npm run plans:check`
- [x] Targeted live integration check: Hono BFF (`dist-server/server/src/index.js`) calling live Go `MemeChat-Gateway` `/internal/admin/ataraxia/*` (`health`, `assets`, `releases`, `offers` split, `customers`, `library`, `grants`, `publish`, `rollback`, `audit`)
- [x] New/updated tests: Vitest contract tests for all `/api/admin/ataraxia/*` routes
- [x] Docs/skills checked for staleness

## 9. Docs and skills to update

| Doc/skill | Change |
|---|---|
| `docs/plans/ataraxia-backoffice-menu.plan.md` | Record verification evidence and retain `in-progress` for this local-only handoff |
| `docs/06-api-integration.md` | Document the Ataraxia endpoint and upload contracts |

## 10. Rollout and rollback

- Rollout order: Apply Gateway migration `0012_ataraxia_asset_store.sql` and deploy `MemeChat-Gateway` `feat/assets-pricing`, then deploy `gateway-backoffice` `feat/assets-pricing`.
- Rollback: Pages render `PendingGatewayState` cleanly on `404`/`501`; revert PR on `development` if needed.

## 11. Acceptance checklist (mapped to the prompt)

- [x] Ataraxia sidebar menu group visible with Catalog, Releases, Offers & Pricing, Publish & Rollback, Library Support, Delivery Health & Audit -> verified via router, sidebar, build, and live BFF
- [x] Account Tier Plans separated from Standalone Furniture/Peripherals in Offers & Pricing -> verified in Zod schema, BFF tests, and Offers UI
- [x] Archive & preview upload wired through BFF -> verified via `adminUpload` and contract test
- [x] Publish & rollback with expected revision + idempotency key -> verified via BFF contract test and live Gateway E2E
- [x] All quality gates (`lint`, `typecheck`, `test`, `build`, `plans:check`) green

## 12. Progress log

| Date | Change | Status |
|---|---|---|
| 2026-12-09 | Plan created alongside master Ataraxia implementation plan | in-progress |
| 2026-12-09 | Shared schemas, BFF routes + `adminUpload`, all 6 Ataraxia pages, navigation wiring, and 26 Vitest contract tests completed | in-progress |
| 2026-12-09 | Verified all quality gates (`lint`, `typecheck`, 55/55 tests, `build`, `plans:check`) and live BFF <-> Go `MemeChat-Gateway` E2E | done |
| 2026-12-28 | T4 follow-up from `ataraxia-avatar-delivery` sec 6: trusted operator roles (`X-Admin-Roles`, `ATARAXIA_OPERATOR_ROLES`), session list/revoke, analytics query/UI, sanitized sources and async builds routes/UI, `previewModelPath`, validated GLB previews and size limits; expanded BFF contract tests and `docs/06-api-integration.md` | in-progress |
| 2026-12-29 | Resolved [PR #21](https://github.com/dream-team-workspace/MemeChat-Gateway-BackOffice/pull/21) against `feat/ataraxia-avatar-delivery` at `71b268a`. All 20 original Ataraxia routes remain alongside the delivery extensions. Lint, typechecking, all 73 tests and the production build passed locally. | done |

## 13. References

- Prompt: `./ataraxia-backoffice-menu.prompt.txt`
- Related master plan: `/home/dani/StudioProjects/ZetaMyMBG-AICompanion/docs/plans/assets-implementation.plan.md`
- Related Gateway plan: `/home/dani/GolandProjects/MemeChat-Gateway/docs/plans/ataraxia-assets-store.plan.md`
