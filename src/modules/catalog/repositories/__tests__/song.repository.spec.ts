jest.mock(
  '@prisma/client/runtime/query_compiler_fast_bg.postgresql.mjs',
  () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-return
    return require('@prisma/client/runtime/query_compiler_fast_bg.postgresql.js');
  },
  { virtual: true },
);
jest.mock(
  '@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm-base64.mjs',
  () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-return
    return require('@prisma/client/runtime/query_compiler_fast_bg.postgresql.wasm-base64.js');
  },
  { virtual: true },
);

import * as fs from 'fs';
import * as path from 'path';
import { BadRequestException } from '@nestjs/common';
import type { Instrument, TabStatus, TabType } from '@src/generated/prisma/client';
import { PrismaService } from '@src/prisma/prisma.service';
import { SongRepository } from '../song.repository';

if (process.env['DATABASE_URL_TEST'] === undefined) {
  const envPath = path.resolve(__dirname, '../../../../../.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const match = line.match(/^([^#\s=][^=]*)=(.*)$/);
      if (match !== null) {
        const key = match[1].trim();
        const value = match[2].trim();
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
    }
  }
}

// Point to the test database before PrismaService is instantiated.
const testDatabaseUrl = process.env['DATABASE_URL_TEST'];
if (testDatabaseUrl === undefined || testDatabaseUrl === '') {
  throw new Error('DATABASE_URL_TEST must be set for integration tests');
}
process.env['DATABASE_URL'] = testDatabaseUrl;

type PrismaArtistDelegate = {
  create: (args: unknown) => Promise<{ id: string; slug: string }>;
};

type PrismaSongDelegate = {
  create: (args: unknown) => Promise<{ id: string; slug: string; artistId: string }>;
};

interface SeededArtist {
  id: string;
  slug: string;
}

async function createArtist(prisma: PrismaService, slug: string): Promise<SeededArtist> {
  const delegate = (prisma as unknown as Record<string, PrismaArtistDelegate>)['artist'];
  const created = await delegate.create({
    data: { name: slug, slug },
  });
  return { id: created.id, slug: created.slug };
}

async function createSong(
  prisma: PrismaService,
  artistId: string,
  slug: string,
  title: string,
): Promise<string> {
  const delegate = (prisma as unknown as Record<string, PrismaSongDelegate>)['song'];
  const created = await delegate.create({
    data: { artistId, slug, title },
  });
  return created.id;
}

const AUTHOR_ID = '00000000-0000-4000-8000-0000000000f1';

function tabId(suffix: string): string {
  return `00000000-0000-4000-8000-0000000000${suffix}`;
}

interface SeededTab {
  id: string;
  songId: string;
  day: number;
  tabType?: TabType;
  instrument?: Instrument;
  status?: TabStatus;
  deleted?: boolean;
}

async function createTab(prisma: PrismaService, tab: SeededTab): Promise<void> {
  const date = new Date(Date.UTC(2026, 0, tab.day));
  const status = tab.status ?? 'PUBLISHED';
  await prisma.tab.create({
    data: {
      id: tab.id,
      songId: tab.songId,
      authorUserId: AUTHOR_ID,
      content: '[C]la',
      tabType: tab.tabType ?? 'CHORDS',
      instrument: tab.instrument ?? 'GUITAR',
      difficulty: 'BEGINNER',
      status,
      publishedAt: status === 'PUBLISHED' ? date : null,
      createdAt: date,
      deletedAt: tab.deleted === true ? date : null,
    },
  });
}

describe('SongRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: SongRepository;

  beforeAll(async (): Promise<void> => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new SongRepository(prisma);
  });

  afterEach(async (): Promise<void> => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "song_genres", "songs", "artists" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async (): Promise<void> => {
    await prisma.$disconnect();
  });

  it('findAll returns active songs ordered by title ascending', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    await createSong(prisma, artist.id, 'yesterday', 'Yesterday');
    await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');

    const result = await repository.findAll();

    expect(result.map((song) => song.title)).toEqual(['Hey Jude', 'Let It Be', 'Yesterday']);
  });

  it('findAll excludes soft-deleted songs', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');

    await prisma.$executeRaw`UPDATE "songs" SET "deleted_at" = NOW() WHERE "slug" = 'hey-jude'`;

    const result = await repository.findAll();

    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Let It Be');
  });

  it('returns all songs when count is less than or equal to limit', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');
    await createSong(prisma, artist.id, 'yesterday', 'Yesterday');

    const result = await repository.listCursor({ limit: 10 });

    expect(result.items).toHaveLength(3);
    expect(result.hasMore).toBe(false);
    expect(result.nextCursor).toBeNull();
  });

  it('returns first page with hasMore: true when count exceeds limit', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    for (let i = 1; i <= 5; i++) {
      await createSong(prisma, artist.id, `song-${i}`, `Song ${i}`);
    }

    const result = await repository.listCursor({ limit: 3 });

    expect(result.items).toHaveLength(3);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).not.toBeNull();
  });

  it('returns the next page correctly using cursor from page 1', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    for (let i = 1; i <= 5; i++) {
      await createSong(prisma, artist.id, `song-${i}`, `Song ${i}`);
    }

    const page1 = await repository.listCursor({ limit: 3 });
    expect(page1.nextCursor).not.toBeNull();

    const page2 = await repository.listCursor({ limit: 3, cursor: page1.nextCursor as string });

    expect(page2.items).toHaveLength(2);
    expect(page2.hasMore).toBe(false);
    expect(page2.nextCursor).toBeNull();

    // Ensure pages don't overlap
    const page1Ids = page1.items.map((s) => s.id);
    const page2Ids = page2.items.map((s) => s.id);
    const overlap = page1Ids.filter((id) => page2Ids.includes(id));
    expect(overlap).toHaveLength(0);
  });

  it('excludes soft-deleted songs', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');
    await createSong(prisma, artist.id, 'yesterday', 'Yesterday');

    // Soft-delete via raw SQL to bypass the soft-delete extension's delete rewrite
    await prisma.$executeRaw`UPDATE "songs" SET "deleted_at" = NOW() WHERE "slug" = 'hey-jude'`;

    const result = await repository.listCursor({ limit: 10 });

    expect(result.items).toHaveLength(2);
    const slugs = result.items.map((s) => s.slug);
    expect(slugs).not.toContain('hey-jude');
  });

  it('throws BadRequestException with code INVALID_CURSOR on malformed cursor', async (): Promise<void> => {
    await expect(
      repository.listCursor({ limit: 10, cursor: 'not-valid-base64url!!!' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      repository.listCursor({ limit: 10, cursor: 'not-valid-base64url!!!' }),
    ).rejects.toMatchObject({ response: { code: 'INVALID_CURSOR' } });
  });

  describe('restore', () => {
    it('restores a soft-deleted song (regression: update must pass the includeDeleted marker)', async (): Promise<void> => {
      const artist = await createArtist(prisma, 'the-beatles');
      await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
      await prisma.$executeRaw`UPDATE "songs" SET "deleted_at" = NOW() WHERE "slug" = 'hey-jude'`;

      const deleted = await repository.findByArtistAndSlug(artist.id, 'hey-jude');
      expect(deleted).not.toBeNull();
      expect(deleted?.deletedAt).not.toBeNull();

      // Without the includeDeleted marker the soft-delete extension appends
      // deletedAt: null to the update where and this call throws P2025.
      const restored = await repository.restore((deleted as { id: string }).id);

      expect(restored.deletedAt).toBeNull();
    });

    it('makes the restored song visible to soft-delete-filtered queries again', async (): Promise<void> => {
      const artist = await createArtist(prisma, 'the-beatles');
      await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
      await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');
      await prisma.$executeRaw`UPDATE "songs" SET "deleted_at" = NOW() WHERE "slug" = 'hey-jude'`;

      const before = await repository.findAll();
      expect(before.map((s) => s.slug)).not.toContain('hey-jude');

      const deleted = await repository.findByArtistAndSlug(artist.id, 'hey-jude');
      await repository.restore((deleted as { id: string }).id);

      const after = await repository.findAll();
      expect(after.map((s) => s.slug)).toContain('hey-jude');
    });
  });

  it('applies q filter with case-insensitive contains on title', async (): Promise<void> => {
    const artist = await createArtist(prisma, 'the-beatles');
    await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');
    await createSong(prisma, artist.id, 'yesterday', 'Yesterday');

    const result = await repository.listCursor({ limit: 10, q: 'JUDE' });

    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Hey Jude');
  });

  it('applies artistId filter to narrow results to a single artist', async (): Promise<void> => {
    const beatles = await createArtist(prisma, 'the-beatles');
    const radiohead = await createArtist(prisma, 'radiohead');
    await createSong(prisma, beatles.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, beatles.id, 'let-it-be', 'Let It Be');
    await createSong(prisma, radiohead.id, 'creep', 'Creep');
    await createSong(prisma, radiohead.id, 'karma-police', 'Karma Police');

    const result = await repository.listCursor({ limit: 10, artistId: beatles.id });

    expect(result.items).toHaveLength(2);
    for (const song of result.items) {
      expect(song.artistId).toBe(beatles.id);
    }
  });

  it('composes q and artistId filters with AND semantics', async (): Promise<void> => {
    const beatles = await createArtist(prisma, 'the-beatles');
    const radiohead = await createArtist(prisma, 'radiohead');
    await createSong(prisma, beatles.id, 'hey-jude', 'Hey Jude');
    await createSong(prisma, beatles.id, 'let-it-be', 'Let It Be');
    // Give Radiohead a song whose title contains "jude" to prove AND narrows it out.
    await createSong(prisma, radiohead.id, 'jude-tribute', 'Jude Tribute');

    const result = await repository.listCursor({ limit: 10, q: 'jude', artistId: beatles.id });

    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Hey Jude');
    expect(result.items[0].artistId).toBe(beatles.id);
  });

  describe('listPreviewTabsBatch', () => {
    let songId: string;
    let otherSongId: string;

    beforeEach(async (): Promise<void> => {
      await prisma.user.create({
        data: {
          id: AUTHOR_ID,
          supabaseAuthId: AUTHOR_ID,
          email: 'preview-tabs-author@example.com',
        },
      });
      const artist = await createArtist(prisma, 'the-beatles');
      songId = await createSong(prisma, artist.id, 'hey-jude', 'Hey Jude');
      otherSongId = await createSong(prisma, artist.id, 'let-it-be', 'Let It Be');
    });

    // Tabs restrict user deletion, and prisma.tab.deleteMany would only soft-delete them.
    afterEach(async (): Promise<void> => {
      await prisma.$executeRaw`DELETE FROM "tabs" WHERE "author_user_id" = ${AUTHOR_ID}::uuid`;
      await prisma.user.deleteMany({ where: { id: AUTHOR_ID } });
    });

    it('returns an empty map for an empty id list without querying', async (): Promise<void> => {
      const disconnected = new SongRepository({} as unknown as PrismaService);

      await expect(disconnected.listPreviewTabsBatch([])).resolves.toEqual(new Map());
    });

    it('returns [] for a song without eligible tabs', async (): Promise<void> => {
      await createTab(prisma, { id: tabId('01'), songId, day: 1, status: 'DRAFT' });
      await createTab(prisma, { id: tabId('02'), songId, day: 2, deleted: true });

      const result = await repository.listPreviewTabsBatch([songId, otherSongId]);

      expect(result.get(songId)).toEqual([]);
      expect(result.get(otherSongId)).toEqual([]);
    });

    it('returns all tabs of a song with 1 or 2, newest first, with their stored values', async (): Promise<void> => {
      await createTab(prisma, {
        id: tabId('01'),
        songId,
        day: 1,
        tabType: 'TAB',
        instrument: 'BASS',
      });
      await createTab(prisma, {
        id: tabId('02'),
        songId: otherSongId,
        day: 1,
        tabType: 'MIXED',
        instrument: 'UKULELE',
      });
      await createTab(prisma, {
        id: tabId('03'),
        songId: otherSongId,
        day: 2,
        tabType: 'CHORDS',
        instrument: 'PIANO',
      });

      const result = await repository.listPreviewTabsBatch([songId, otherSongId]);

      expect(result.get(songId)).toEqual([{ id: tabId('01'), tabType: 'TAB', instrument: 'BASS' }]);
      expect(result.get(otherSongId)).toEqual([
        { id: tabId('03'), tabType: 'CHORDS', instrument: 'PIANO' },
        { id: tabId('02'), tabType: 'MIXED', instrument: 'UKULELE' },
      ]);
    });

    it('returns only the 2 newest by createdAt, whatever the insertion and id order', async (): Promise<void> => {
      await createTab(prisma, { id: tabId('04'), songId, day: 2 });
      await createTab(prisma, { id: tabId('03'), songId, day: 1 });
      await createTab(prisma, { id: tabId('01'), songId, day: 4 });
      await createTab(prisma, { id: tabId('02'), songId, day: 3 });

      const result = await repository.listPreviewTabsBatch([songId]);

      expect(result.get(songId)?.map((t) => t.id)).toEqual([tabId('01'), tabId('02')]);
    });

    it('skips unpublished and soft-deleted tabs before applying the limit', async (): Promise<void> => {
      await createTab(prisma, { id: tabId('01'), songId, day: 1 });
      await createTab(prisma, { id: tabId('02'), songId, day: 2 });
      await createTab(prisma, { id: tabId('03'), songId, day: 3, status: 'DRAFT' });
      await createTab(prisma, { id: tabId('04'), songId, day: 4, status: 'PENDING' });
      await createTab(prisma, { id: tabId('05'), songId, day: 5, status: 'REJECTED' });
      await createTab(prisma, { id: tabId('06'), songId, day: 6, deleted: true });

      const result = await repository.listPreviewTabsBatch([songId]);

      expect(result.get(songId)?.map((t) => t.id)).toEqual([tabId('02'), tabId('01')]);
    });

    it('breaks createdAt ties by id descending, including for the tab left out', async (): Promise<void> => {
      await createTab(prisma, { id: tabId('a1'), songId, day: 1 });
      await createTab(prisma, { id: tabId('a3'), songId, day: 1 });
      await createTab(prisma, { id: tabId('a2'), songId, day: 1 });

      const result = await repository.listPreviewTabsBatch([songId]);

      expect(result.get(songId)?.map((t) => t.id)).toEqual([tabId('a3'), tabId('a2')]);
    });

    it('keeps each song to its own tabs, with its own limit of 2', async (): Promise<void> => {
      await createTab(prisma, { id: tabId('a1'), songId, day: 1 });
      await createTab(prisma, { id: tabId('b1'), songId: otherSongId, day: 2 });
      await createTab(prisma, { id: tabId('a2'), songId, day: 3 });
      await createTab(prisma, { id: tabId('b2'), songId: otherSongId, day: 4 });
      await createTab(prisma, { id: tabId('a3'), songId, day: 5 });
      await createTab(prisma, { id: tabId('b3'), songId: otherSongId, day: 6 });

      const result = await repository.listPreviewTabsBatch([songId, otherSongId]);

      expect(result.size).toBe(2);
      expect(result.get(songId)?.map((t) => t.id)).toEqual([tabId('a3'), tabId('a2')]);
      expect(result.get(otherSongId)?.map((t) => t.id)).toEqual([tabId('b3'), tabId('b2')]);
    });
  });
});
