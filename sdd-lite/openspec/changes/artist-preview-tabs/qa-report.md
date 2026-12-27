# QA Report

## Closeout Digest

- change_name: artist-preview-tabs
- review_mode: final
- reviewed_scope: full-change (S1 and S2)
- verdict: pass
- blocking_findings_digest: none
- residual_risk_digest: GitHub workflow not run; preview read transfers every eligible tab; known shared-slug bug; merging to main deploys.
- next_action_digest: ask the user to approve this QA, then commit the code and offer delivery.

## Summary

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite
- review_mode: final
- reviewed_scope: full-change
- target_stage_id: not applicable
- lifecycle_status_before_review: implementing
- lifecycle_status_after_review: completed
- code_touched: none by this review
- verdict: pass
- completion_eligible: true
- final_review_checkpoint_id: none (clean pass)
- final_review_decision_id: none
- reported_at: 2026-12-27T14:54:29Z

## Review History

| Review Id | Mode | Reviewed Scope | Verdict | Reported At | Next Action |
|---|---|---|---|---|---|
| QA-1 | final | full-change | pass | 2026-12-27T14:54:29Z | user approval, then code commit |

## Review Context

- proposal_spec_reviewed: yes
- design_plan_reviewed: yes
- execution_log_reviewed: yes
- previous_qa_report_reviewed: none exists
- changed_scope_reviewed: 8 uncommitted files under `src/`, `test/`, `docs/` and `openapi.json`; nothing under `prisma/`
- quality_commands_considered: the CI command list
- review_trigger: the user approved running final QA
- review_notes: the SHA-256 of `git diff -- src test openapi.json docs` was `6a823de33412f3184db95f718a208379dbbaf00f2d61b89399eff3055f00f84d` before and after the checks.
- environment_caveat: everything ran on a local PostgreSQL 16.16 (not the CI `postgres:16-alpine` container) with Node 22.24. The GitHub workflow itself has not run.

## Review Evidence

- review_ledger_path: sdd-lite/openspec/changes/artist-preview-tabs/review-ledger.md
- review_mode: 4r
- ledger_verdict: pass
- ledger_counts: confirmed=0 suspect=0 escalated=0 info=0
- open_severe_findings: 0
- ledger_findings_reused_instead_of_reanalyzed: true
- notes: the ledger target hash equals the hash of the diff reviewed here.

## Validation Plan And Results

| Check Id | Category | Source | Planned Check | Outcome | Notes |
|---|---|---|---|---|---|
| C-01 | command | config | `pnpm run lint:check`, `typecheck`, `format:check`, `build` | passed | |
| C-02 | command | config | `pnpm run test` | passed | 48 suites, 406 tests |
| C-03 | command | config | `pnpm run test:e2e`, `test:e2e:docs` | passed | 4 and 1 tests |
| C-04 | command | repo-state | `pnpm run db:migrate:deploy` on the test database | passed | 1 migration, none pending |
| C-05 | behavior | plan | SQL statements per request, built app, PostgreSQL statement log | passed | 2 songs: 8; 100 songs: 8 |
| C-06 | behavior | spec | Preview parity and ground truth over HTTP on seeded artists | passed | 102 songs, 0 mismatches |
| C-07 | artifact | plan | `/api/docs-json` with `ENABLE_DOCS=true` against `openapi.json` | passed | byte-identical, 203873 bytes |
| C-08 | file | spec | Existing assertions and additive schema diff | passed | |
| C-09 | file | spec | Documentation and `prisma/` review | passed | |

`pnpm run prisma:generate` and dependency installation were not run again: the schema and lockfile have no changes.

## Acceptance Criteria

| Criteria | Outcome | Evidence |
|---|---|---|
| AC-01 | passed | `song.repository.spec.ts` (only draft and deleted tabs give `[]`), `artist.service.spec.ts` (missing entry gives `[]`), e2e song without tabs |
| AC-02 | passed | real-database case with 1 and 2 tabs |
| AC-03 | passed | real-database case with 4 tabs; 102 seeded songs return exactly 2 of 4 |
| AC-04 | passed | real-database case where draft, pending, rejected and deleted tabs are the newest |
| AC-05 | passed | real-database case with insertion and id order differing from date order |
| AC-06 | passed | real-database case with 3 tied tabs and fixed ids |
| AC-07 | passed | real-database case with 2 songs of 3 tabs each; C-06 |
| AC-08 | passed | e2e case with a tie at the limit; C-06 compared every seeded song with `GET /songs/{slug}` |
| AC-09 | passed | exact equality in repository, service and e2e specs; C-06 found no other keys |
| AC-10 | passed | no assertion removed or changed; `openapi.json` without `previewTabs` equals the base file; song read and order untouched; empty artist returns `[]`, unknown slug returns 404 `ARTIST_NOT_FOUND` |
| AC-11 | passed | C-05 |
| AC-12 | passed | captured preview SQL selects only `id`, `tab_type`, `instrument`, `song_id`; no statement of the artist requests selects `content`; no diff under `prisma/` |
| AC-13 | passed | C-07; `previewTabs` is a required array, its items require `id`, `tabType`, `instrument`; docs e2e |
| AC-14 | passed | `docs/api-references.md` states shape, maximum, eligibility, order and `[]`; the stated order matches the tab repository default |

## AC-11 Measurement

Each seeded song had 6 tabs (4 published, 1 newer draft, 1 newer deleted) and one genre.

| Artist | Songs | SQL Statements Per Request |
|---|---|---|
| small | 2 | 8 (measured twice) |
| large | 100 | 8 (measured twice) |
| no songs | 0 | 5 |

Of the 8, the preview read is 2 (songs by id, then tabs); the count read is 1 and predates the preview read, as do the other 5. The statement logging setting was database-scoped and has been reset; the seeded rows were deleted and the test database is empty.

## Findings

| Finding Id | Severity | Summary | Scope | Blocking | Recommended Action |
|---|---|---|---|---|---|
| F-01 | low | The preview query has no SQL `LIMIT`, so every eligible tab of the artist is transferred (3 small columns and `song_id`). Accepted in design. | `listPreviewTabsBatch` | no | Move to raw SQL only if artists grow far beyond the measured size |
| F-02 | low | The OpenAPI schema does not encode the maximum of 2 (`maxItems`). No criterion requires it; the API reference states it. | response schema | no | Optional follow-up |
| F-03 | low | No automated test counts SQL statements; the service spec only checks one batch call. | tests | no | Optional; C-05 covers the current code |

## Evidence Log

| Kind | Reference | Notes |
|---|---|---|
| command | CI command list | all passed |
| observation | PostgreSQL statement log | C-05, AC-12 |
| observation | HTTP responses from the built app against SQL ground truth | C-06 |
| file | `openapi.json`, `docs/api-references.md`, the 3 spec files | AC-10, AC-13, AC-14 |

Throwaway seed and measurement scripts lived outside the repository and were deleted.

## Verdict Rationale

- All 14 acceptance criteria are supported by evidence gathered in this review.
- The 3 findings are low, known or optional, and none weakens closeout confidence.
- The environment difference from CI is a residual risk: the pull request workflow is its check.

## Mode-Specific Closeout Notes

- `final` mode with a clean `pass` marks the change `completed`.
- Code is still uncommitted by design; it is committed only after the user approves this QA.

## Next Recommended Action

- The user approves this QA; commit the code separately from `sdd-lite` artifacts; then `sddl-delivery`.
- Confirm the GitHub workflow passes before merging: merging to `main` deploys to production.
