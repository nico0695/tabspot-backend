# Plan

## Execution Digest

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite
- digest_summary: 2 code stages, then final QA. Stage 1 delivers the behavior; stage 2 covers it over HTTP and publishes the contract.
- stage_plan_digest: S1 repository, service, schema, unit and real-database specs; S2 e2e case, `openapi.json`, API reference.
- validation_digest: CI commands after each stage, build before tests; final QA checks query count and the contract.

## Summary

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite

The technical approach is in `design.md`. Both stages leave the repository compiling and green. The required response field ships with the mapping that fills it, so they are not split.

## Stage Plan

| Stage Id | Goal | Depends On | Expected Scope | Validation | Touches Code | Approval Required |
|---|---|---|---|---|---|---|
| S1 | Return `previewTabs` on every song of the artist detail | none | `song.repository.ts` (`PreviewTab`, `listPreviewTabsBatch`), `artist.service.ts`, `artist-detail-response.schema.ts`, `artist.service.spec.ts`, `song.repository.spec.ts` | full command list below; AC-01 to AC-07, AC-09 to AC-12 | yes | yes |
| S2 | Prove parity over HTTP and document the contract | S1 | `test/app.e2e-spec.ts`, `openapi.json`, `docs/api-references.md` | full command list below; AC-08, AC-09, AC-10, AC-13, AC-14 | yes | yes |

Stage notes:

- S1: repository spec fixtures create and delete their own author users; published tabs set `publishedAt`; existing assertions stay unchanged. The nested read filters `deletedAt: null` explicitly and does not select `content`.
- S2: the e2e case uses its own artist, a unique song slug and a tie at the limit. `openapi.json` has no generator script: fetch `/api/docs-json` from the app with `ENABLE_DOCS=true` and write it with 2-space indentation and no trailing newline. The diff must only add `previewTabs`.

## Validation Strategy

- Commands, in this order: `pnpm run lint:check`, `typecheck`, `format:check`, `build`, `test`, `test:e2e`, `test:e2e:docs`.
- Build runs before tests because Jest maps the Prisma client to `dist`.
- Tests need the CI environment variables from `.github/workflows/main.yml` and Postgres on port 5433.

| Criteria | Covered In | Evidence |
|---|---|---|
| AC-01 | S1 | service and repository specs |
| AC-02 to AC-07 | S1 | real-database repository specs |
| AC-08 | S2 | e2e comparing both endpoints |
| AC-09 | S1, S2 | exact-equality assertions |
| AC-10 | S1, S2, final QA | existing assertions unchanged; additive `openapi.json` diff |
| AC-11 | S1, final QA | one batch call for 2 songs; QA counts SQL statements for a small and a large artist in the local Postgres log |
| AC-12 | S1, final QA | review of the `select`; no diff under `prisma/` |
| AC-13 | S2, final QA | fresh `/api/docs-json` matches `openapi.json`; docs e2e |
| AC-14 | S2, final QA | manual review of the documentation |

## Dependencies And Sequencing

- S1, then S2, then final QA (`sddl-qa-review`, final mode). No parallel work.
- No commit inside stages. Code is committed only after the user approves final QA, separately from `sdd-lite` artifacts.
- Rollback: revert the code commit; there is no migration or stored data.

## Planner Stop Note

- Not applicable: `objective` is `new-feature` and the route is `continue-lite`, so there is no `macro-plan.md`.

## Approval Notes

- The user approved the design, including its three recommendations.
- Each stage touches the repository and needs its own `stage_approval` before it runs.
- `design.md` has no open technical questions, so none is pending for either stage.
- Merging to `main` deploys to production; that is outside these stages.
