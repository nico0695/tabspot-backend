# Spec

## Routing Digest

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite
- digest_summary: Every song in `GET /api/v1/artists/{slug}` gains `previewTabs`, its first 2 published tabs.
- scope_digest: one endpoint response, its read path, tests, `openapi.json`, `docs/api-references.md`; no migration.
- acceptance_digest: AC-01 to AC-14; always an array, max 2, published and not deleted, `createdAt` desc then `id` desc, additive, constant query count.

## Summary

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite

Contract added to each item of `songs`:

```json
"previewTabs": [{ "id": "uuid", "tabType": "CHORDS", "instrument": "GUITAR" }]
```

## Scope Boundary

### In Scope

- `previewTabs` on every song of `GET /api/v1/artists/{slug}`: required, never null, `[]` when none, at most 2 items.
- Each item has exactly `id`, `tabType` and `instrument`.
- Only tabs with status `PUBLISHED` and `deletedAt` null, ordered by `createdAt` desc, then `id` desc.
- Automated tests for the criteria below.
- `openapi.json` and `docs/api-references.md`.

### Out Of Scope

- Search, pagination or filters on this endpoint.
- Ordering by rating or `versionNumber`.
- The bug where `GET /songs/{slug}` looks up by slug only, although slugs are unique per artist.
- Frontend work, including button labels.
- Database migrations, including new indexes.

### Non-Goals

- Removing duplicates: two tabs with the same `tabType` and `instrument` are both returned.
- Changing other endpoints, or the order or selection of songs.
- Returning tab `content` or other tab fields.

## Expected Behavior

| Scenario | Expected Outcome | Evidence Or Notes |
|---|---|---|
| Song without eligible tabs | `previewTabs: []` | includes songs with only unpublished or deleted tabs |
| Song with 1 or 2 eligible tabs | all of them, in order | |
| Song with more than 2 eligible tabs | the first 2; `publishedTabCount` still counts all | |
| Newest tab is ineligible | it is skipped and the next eligible tab takes its place | filter applies before the limit |
| Tabs share `createdAt` | higher `id` first | happens in bulk imports |
| Several songs with tabs | each song shows only its own tabs, with its own limit of 2 | |
| Artist without songs | `songs: []`, status 200 | unchanged |
| Unknown artist slug | 404 `ARTIST_NOT_FOUND` | unchanged |

## Acceptance Criteria

"Eligible" means `PUBLISHED` with `deletedAt` null.

| Criteria Id | Acceptance Criteria | Validation Hint | Priority |
|---|---|---|---|
| AC-01 | A song with 0 eligible tabs returns `previewTabs: []`, not null or absent | service test | high |
| AC-02 | A song with 1 eligible tab returns 1 item; with 2, both | real-database test | high |
| AC-03 | A song with more than 2 eligible tabs returns exactly the first 2 | real-database test with 3 or more tabs | high |
| AC-04 | `DRAFT`, `PENDING`, `REJECTED` and soft-deleted tabs never appear and never use up one of the 2 places | real-database test; make the ineligible tabs the newest | high |
| AC-05 | Items are ordered by `createdAt` desc | real-database test; insertion order differs from date order | high |
| AC-06 | Tabs with equal `createdAt` are ordered by `id` desc, including when the tie decides which tab is left out | real-database test; 3 tied tabs with fixed ids | high |
| AC-07 | With several songs, each `previewTabs` holds only that song's tabs, and the limit applies per song | real-database test; 2 or more songs with more than 2 tabs each | high |
| AC-08 | `previewTabs` ids equal the ids of the first 2 `tabs.data` items of `GET /songs/{slug}` without query parameters, for the same song and unchanged data | compare both reads on one fixture with a unique song slug; include a tie | high |
| AC-09 | Each item has exactly the keys `id`, `tabType` and `instrument`, with the stored values | exact-equality assertion on the response | high |
| AC-10 | Additive only: existing fields keep their names, types, nullability and values, song order is unchanged, and the empty-artist and 404 cases behave as before | existing assertions pass without being weakened; schema diff only adds | high |
| AC-11 | The number of database queries per request does not grow with the number of songs | compare query counts for artists with few and many songs, or review the read path | high |
| AC-12 | The `previewTabs` read does not select tab `content`, and no migration is added | inspect the selected columns; no change under `prisma/migrations` | high |
| AC-13 | `openapi.json` documents `previewTabs` as a required array on the artist's songs, with its 3 item properties required, and matches the document the app generates for this endpoint | compare with the generated document; docs e2e passes | medium |
| AC-14 | `docs/api-references.md` describes `previewTabs`: shape, maximum, eligibility, order and `[]` when empty | manual review | medium |

## Risks And Trade-Offs

| Item | Impact | Notes |
|---|---|---|
| Preview read may transfer every published tab of the artist | medium | Prisma 7.7 applies a nested `take` in memory; only small columns; design chooses the strategy |
| Shared song slugs | low | existing bug; `/songs/{slug}` may show another song, so AC-08 requires a unique slug |
| Production deploy | low | merging to `main` deploys |
| Test coverage in CI | low | CI runs only 2 e2e files, so real-database criteria need specs that `pnpm run test` executes |

## Open Questions And Decisions

| Item | Why It Matters | Needed Before | Status |
|---|---|---|---|
| Query location (`SongRepository` or tabs port) | module boundary | design | open |
| Query strategy | rows transferred versus query complexity; must meet AC-11 and AC-12 | design | open |
| `tabType` and `instrument` as string or enum in the schema | OpenAPI contract shape; values are the same either way | design | open |
| Order | which 2 tabs are shown | | resolved: `createdAt` desc, `id` desc |
| Duplicate labels | contract shape | | resolved: contract stays; the frontend numbers the buttons |

No question is pending for the user.

## Approval Notes

- The user approved the proposal and moving to spec on 2026-12-27.
- Approval of this spec is pending; see checkpoint `cp-spec-validation` in `state.yaml`.
