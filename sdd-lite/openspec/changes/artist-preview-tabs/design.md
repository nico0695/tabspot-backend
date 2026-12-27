# Design

## Routing Digest

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite
- digest_summary: `ArtistService` calls one new batch method of `SongRepository`, which reads the first 2 eligible tabs per song with a nested Prisma select.
- affected_areas_digest: `SongRepository`, `ArtistService`, artist detail schema, 3 test files, `openapi.json`, `docs/api-references.md`.
- interfaces_digest: `SongRepository.listPreviewTabsBatch(songIds): Promise<Map<string, PreviewTab[]>>`; response enums via `z.nativeEnum`.

## Summary

- change_name: artist-preview-tabs
- objective: new-feature
- route: continue-lite

## Design Overview

1. `ArtistService.getArtistBySlug` finds the artist and lists its songs, as today.
2. With the song ids, it runs `countPublishedTabsBatch` and the new `listPreviewTabsBatch` in one `Promise.all`; neither depends on the other.
3. It adds `previewTabs: previewTabs.get(s.id) ?? []` to each song. Nothing else in the mapping changes.

The new read adds 2 SQL queries per request (songs by id, then their tabs), whatever the number of songs. An empty id list returns an empty `Map` without querying, like the count method.

## Affected Areas

| Path Or Module | Planned Change | Risk |
|---|---|---|
| `src/modules/catalog/repositories/song.repository.ts` | add `PreviewTab` and `listPreviewTabsBatch`; existing methods untouched | low |
| `src/modules/catalog/artists/artist.service.ts` | call it and map the field | low |
| `src/modules/catalog/artists/dto/responses/artist-detail-response.schema.ts` | add the required `previewTabs` array | low |
| `src/modules/catalog/artists/__tests__/artist.service.spec.ts` | add the mock and new cases | low |
| `src/modules/catalog/repositories/__tests__/song.repository.spec.ts` | add real-database cases | low |
| `test/app.e2e-spec.ts` | add one HTTP case comparing both endpoints | low |
| `openapi.json` | regenerate from `/api/docs-json` | low |
| `docs/api-references.md` | describe `previewTabs` | low |

No change to the tabs module, `prisma/schema.prisma` or migrations.

## Interfaces, Data, And State

Repository:

```ts
export type PreviewTab = Pick<Tab, 'id' | 'tabType' | 'instrument'>;

async listPreviewTabsBatch(songIds: string[]): Promise<Map<string, PreviewTab[]>>
```

Its query:

```ts
this.prisma.song.findMany({
  where: { id: { in: songIds } },
  select: {
    id: true,
    tabs: {
      where: { status: TabStatus.PUBLISHED, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 2,
      select: { id: true, tabType: true, instrument: true },
    },
  },
});
```

`deletedAt: null` must be explicit: the soft-delete extension does not filter nested reads.

Response schema, inside `ArtistSongSummarySchema`:

```ts
previewTabs: z.array(
  z.object({
    id: z.string().uuid(),
    tabType: z.nativeEnum(TabType),
    instrument: z.nativeEnum(Instrument),
  }),
),
```

## Alternatives And Trade-Offs

Timings are medians through Prisma on a deliberately large artist (300 songs with 20 published tabs each, 120k tabs in total). The existing count query takes 12.2 ms on the same data.

| Option | Decision | Why |
|---|---|---|
| **Location:** new `SongRepository` method | recommended | sits next to `countPublishedTabsBatch` and follows its shape; `listByArtist` and the tabs port stay as they are |
| Location: tabs relation inside `listByArtist` | rejected | saves 1 SQL query and the `Map`, but a general song list would carry a rule specific to this response, and its return type and fixtures change |
| Location: `ITabRepository` and `TabsService` | rejected | keeps tab rules in the tabs module, but needs a port method, a service method, a new `ArtistService` dependency, and edits to every full mock of the port |
| **Strategy:** nested select, `take: 2` | recommended | 23.1 ms; typed, and filter, order and limit are declared together. Cost: transfers all eligible rows (6000 small ones here) |
| Strategy: flat `findMany`, grouped in memory | rejected | 20.6 ms and 1 SQL query, but the same 6000 rows plus hand-written grouping and limit |
| Strategy: raw SQL `LATERAL` | rejected for now | best at scale (12.3 ms, 600 rows), but saves only about 11 ms in this extreme case, and adds untyped SQL with manual column names to a codebase that only uses raw SQL for its health check |
| **Schema:** `z.nativeEnum` | recommended | OpenAPI lists the allowed values, which the frontend turns into labels; `me-response.schema.ts` already does this in a response |
| Schema: `z.string()` | rejected | matches the other tab responses, but documents any text as valid. Values returned are the same |
| Shared order constant with `findPublished` | rejected | that order is built from request parameters, so only the default would be shared; the AC-08 test catches a mismatch |

If an artist grows far beyond the measured size, only the body of `listPreviewTabsBatch` needs to change to raw SQL.

### Test Mapping

| Criteria | Where | Approach |
|---|---|---|
| AC-01 | `artist.service.spec.ts`, `song.repository.spec.ts` | song missing from the `Map` gives `[]`; song with only ineligible tabs gives `[]` |
| AC-02 to AC-07 | `song.repository.spec.ts` | real database; fixed ids and dates, ineligible tabs newest, 3 tied tabs, 2 songs with 3 or more tabs each |
| AC-08 | `test/app.e2e-spec.ts` | own artist and unique song slug, with a tie at the limit; compare `previewTabs` ids with the first 2 `tabs.data` ids over HTTP |
| AC-09 | `song.repository.spec.ts`, `test/app.e2e-spec.ts` | `toEqual` on whole items, with different enum values per tab |
| AC-10 | `artist.service.spec.ts` | existing assertions unchanged, only the mock is added; review that the `openapi.json` diff only adds |
| AC-11 | `artist.service.spec.ts`, QA | with 2 songs, the method is called once with both ids; QA counts SQL statements for a small and a large artist using the local Postgres log |
| AC-12 | review | the `select` omits `content`; no diff under `prisma/` |
| AC-13 | QA | compare `openapi.json` with a fresh `/api/docs-json` (2-space indentation, no trailing newline); run the docs e2e |
| AC-14 | review | read the documentation |

`pnpm run test` and `pnpm run test:e2e` run all these specs in CI. Repository fixtures need a user as tab author and `publishedAt` on published tabs. The existing cleanup removes tabs by cascade but not users, so the new cases must delete their own.

### Risks And Rollback

- **Rows transferred:** lowered from medium to low, given the measurements above.
- **Count and preview are separate reads:** a tab published between them can make them differ for one response. Accepted; the endpoint already uses separate reads.
- **Rollback:** revert the code commit. There is no migration or stored data. If the frontend already uses `previewTabs`, it must tolerate its absence first.

## Open Technical Questions

None. The three questions the spec left for design are resolved above, subject to user approval; none was marked for execution.

## Approval Notes

- The user approved the spec and moving to design on 2026-12-27.
- Approval of this design is pending; see checkpoint `cp-design-validation` in `state.yaml`.
