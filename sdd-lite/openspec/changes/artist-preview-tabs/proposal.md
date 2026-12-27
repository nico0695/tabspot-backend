# Proposal

## Routing Digest

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite
- digest_summary: Add `previewTabs` (up to 2 published tabs) to every song in `GET /api/v1/artists/{slug}`.
- feasibility_signal: high; additive, one endpoint, no migration.
- scope_sketch_digest: response schema, one bounded read, tests, `openapi.json`, `docs/api-references.md`.

## Summary

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite
- proposal_status: ready
- exploration_performed: false

## Readiness Check

| Gate | Verdict | Severity | Evidence |
|---|---|---|---|
| contradiction | clear |  | no conflict with approved decisions or `project-context.md` |
| insufficient_context | clear |  | request and verified evidence cover the outcome |
| ambiguous_framing | resolved | low | ordering and duplicate tab labels decided by the user |

## Problem And Desired Outcome

- The frontend artist page needs buttons that open the first 2 tabs of each song directly, but the artist endpoint returns only `publishedTabCount` per song.
- Outcome: each song also carries `previewTabs`, for example `[{ "id": "uuid", "tabType": "CHORDS", "instrument": "GUITAR" }]`.

## Initial Scope Sketch

### Likely In Scope

- `previewTabs` on every song, always present, `[]` when none, at most 2.
- Only `PUBLISHED` tabs with `deletedAt` null.
- Order `createdAt` desc, `id` desc, the same default as `/songs/{slug}`.
- Purely additive: no existing field changed or removed, no migration.
- Tab `content` is never loaded; no per-song query.
- Tests for 0, 1, 2 and more than 2 tabs, exclusion of unpublished and deleted tabs, and order.
- `openapi.json` and `docs/api-references.md`.

### Likely Out Of Scope

- Search, pagination or filters on this endpoint.
- Ordering by rating or `versionNumber` (always 1 outside bulk import).
- The known bug where song slug is unique per artist but `GET /songs/{slug}` looks up by slug only.

## Feasibility Signal

| Signal | Observation | Confidence |
|---|---|---|
| Fit | `ArtistService.getArtistBySlug` already batches tab counts per song; `listByArtist` has no other caller | high |
| Soft delete | The Prisma extension skips nested relation reads; they need explicit `deletedAt: null` | high |
| Query cost | On local Postgres 16, a nested read with `take: 2` runs 2 queries, but Prisma 7.7 applies the per-song limit in memory, transferring `id`, `tabType`, `instrument` of every published tab of the artist | high |
| Bulk import order | 300 songs x 20 versions: 30 of 5700 consecutive pairs tie on `createdAt`; top 2 equals the last 2 versions in 299 of 300 songs. Ties resolve by `id`: arbitrary, stable, identical in both endpoints | high |
| Fixtures | A DB check requires `published_at` for `PUBLISHED` tabs | high |
| CI | e2e runs only `test/app.e2e-spec.ts` and `test/swagger.e2e-spec.ts`; baseline is green locally | high |
| Known limitation | When two artists share a song slug, `/songs/{slug}` may show another song, so its tabs can differ from `previewTabs` | high |

## Open Questions For Spec

No user question is pending. Left for design:

| Item | Why It Matters | Status |
|---|---|---|
| Query location (`SongRepository` or tabs port) | module boundary | open (design) |
| Query strategy | rows transferred versus query complexity | open (design) |
| String or enum in the Zod schema | OpenAPI contract shape | open (design) |

## Approval Notes

- Scope approved by the user on 2026-12-27.
- Order stays `createdAt` desc, `id` desc; not `versionNumber`.
- The contract stays even when both tabs share `tabType` and `instrument`; the frontend numbers the buttons.
- The sdd-lite installation and change artifacts are versioned in this branch, in commits separate from code; artifacts are committed after the user approves each stage.
- Merging to `main` deploys to production.
