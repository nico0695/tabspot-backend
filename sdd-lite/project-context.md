# Project Context

## Metadata

- project_name: tabspot-backend
- project_root: .
- runtime_root: ./sdd-lite
- generated_at: 2026-12-27T13:07:19Z
- generated_by: sddl-init

## Stack Summary

| Area | Value | Evidence |
|---|---|---|
| languages | TypeScript | `tsconfig.json` |
| frameworks | NestJS 11, Prisma 7 (PostgreSQL 16), Zod via `nestjs-zod` | `package.json`, `prisma/schema.prisma` |
| runtime | Node 22 | `package.json` engines |
| package_manager | pnpm 10.33.0 | `package.json`, `pnpm-lock.yaml` |

## Important Directories

| Path | Role | Notes |
|---|---|---|
| `src/modules/` | feature modules | catalog, tabs, genres, admin, auth |
| `src/common/` | cross-cutting code | guards, filters, utils, openapi |
| `src/prisma/` | Prisma service | soft-delete client extension |
| `prisma/` | schema and migrations | one init migration |
| `test/` | e2e specs, factories, support | real database `tabspot_test` on port 5433 |

## Key Docs

| Path | Role | Notes |
|---|---|---|
| `docs/CONTRIBUTING.md` | conventions | names `develop`, which does not exist on the remote; this change targets `main` by user instruction |
| `docs/testing.md` | testing guide | |
| `docs/api-references.md` | endpoint reference | |
| `docs/modules.md` | module reference | |
| `openapi.json` | committed OpenAPI document | no generation script; equals `/api/docs-json` with 2-space indentation |

## Quality Commands

| Command Type | Candidate Commands | Evidence |
|---|---|---|
| install | `pnpm install --frozen-lockfile`, `pnpm run prisma:generate`, `pnpm run db:migrate:deploy` | `.github/workflows/main.yml` |
| test | `pnpm run test`, `pnpm run test:e2e`, `pnpm run test:e2e:docs` | same |
| build | `pnpm run build` | same |
| lint | `pnpm run lint:check` | same |
| typecheck | `pnpm run typecheck` | same |
| format | `pnpm run format:check` | same |

Build must run before the tests: Jest maps the Prisma client to `dist/generated/prisma/client.js`.

## Conventions

| Area | Convention | Evidence |
|---|---|---|
| naming and file placement | kebab-case, standard suffixes, `src/modules/<feature>/` | `docs/CONTRIBUTING.md` |
| layering / architectural pattern | controller -> service -> repository; port + adapter in `tabs` | `artist.service.ts`, `tab-repository.port.ts` |
| testing style | co-located `__tests__`; mocked repositories in services, real database in repository specs; supertest e2e | `artist.service.spec.ts`, `song.repository.spec.ts`, `test/app.e2e-spec.ts` |
| error handling | Nest exceptions with `code` and `message` payload | `artist.service.ts` |

sdd-lite conventions (fixed, not project-specific):

- Persisted bootstrap and change artifacts stay in English.
- Chat language may differ from artifact language.

## Risks And Unknowns

- Merging to `main` deploys to production.
- The project section of `CLAUDE.md` describes early scaffolding and is outdated.
- The soft-delete extension does not reach nested relation reads or `groupBy`.
