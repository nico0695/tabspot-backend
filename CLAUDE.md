# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project context

TabSpot backend — REST API for a tablature/chord platform. The product stores musical tabs as raw **ChordPro** strings (no JSON trees); the frontend (Next.js) parses them at render time. The product spec, MVP scope, and roadmap live in `docs/` and are the authoritative context for any feature work:

- `docs/tab-spot.prd.md` — full product definition (domain entities, tab_type/instrument/difficulty enums, user roles).
- `docs/backend-mvp.md` — Sprint 1 technical breakdown.
- `docs/INIT_BACKEND_PLAN.md` — staged boilerplate setup plan (most stages already applied).
- `docs/initial-idea.md` — tech stack decisions and roadmap across sprints.

**Current state:** the repo is early scaffolding (NestJS 11 boilerplate + `AppController/AppService` + empty `common/` and `modules/` directories with `.gitkeep`). Prisma, `@nestjs/config`, Supabase Auth integration, Docker Compose, and the Catalog/Tabs/Admin modules described in the docs are **not yet implemented** — when adding them, follow the conventions in the planning docs (e.g., soft delete via `deletedAt`, ChordPro stored in a `TEXT content` column, Supabase JWT validated via Guard).

## Commands

Package manager is **pnpm** (see `pnpm-lock.yaml`).

```bash
pnpm install
pnpm run start:dev          # watch-mode dev server on :3000 (PORT env overrides)
pnpm run start:prod         # runs compiled dist/main

pnpm run build              # nest build → dist/
pnpm run lint               # eslint --fix over {src,apps,libs,test}/**/*.ts
pnpm run format             # prettier --write on src/ and test/

pnpm run test               # jest unit tests (*.spec.ts under src/)
pnpm run test:watch
pnpm run test:cov
pnpm run test:e2e           # uses test/jest-e2e.json (rootDir: ./test, *.e2e-spec.ts)
pnpm jest path/to/file.spec.ts   # run a single unit test file
```

Note: `docs/initial-idea.md` recommends Vitest, but the scaffolded toolchain is Jest. Don't swap runners without confirming with the user.

## Architecture

### Directory layout (intentional skeleton)

```
src/
├── common/         # decorators, filters, guards, interceptors — shared cross-cutting concerns
├── config/         # @nestjs/config setup + env validation (planned)
├── modules/        # feature modules (Catalog, Tabs, Auth, Admin) — Feature-Driven Development
├── app.module.ts
└── main.ts
```

New features belong under `src/modules/<feature>/` as self-contained NestJS modules; shared building blocks go under `src/common/`.

### TypeScript path aliases

Defined in `tsconfig.json` — use these instead of deep relative imports:

- `@src/*` → `src/*`
- `@modules/*` → `src/modules/*`
- `@common/*` → `src/common/*`
- `@config/*` → `src/config/*`

### Code quality rules (enforced, not advisory)

`eslint.config.mjs` treats these as **errors**, so code won't ship without them:

- `@typescript-eslint/explicit-function-return-type` + `explicit-module-boundary-types` — every function needs an explicit return type (even `bootstrap(): Promise<void>` in `main.ts`).
- `@typescript-eslint/no-explicit-any` — never use `any`.
- `@typescript-eslint/no-floating-promises` + `no-misused-promises` — always `await` or `void` a promise.
- `@typescript-eslint/no-unused-vars` with `argsIgnorePattern: '^_'` — prefix intentionally-unused params with `_` (e.g., `_req` in guards).
- `tsconfig.json` also enables `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `strictNullChecks`, `noImplicitAny` as a second safety net.

Prettier config (`.prettierrc`): single quotes, trailing commas, 100-col width, semicolons.

<!-- sdd-lite:start generated_at="2026-12-27T13:07:19Z" version="0.4" package_root="sdd-lite" -->
You have access to `sdd-lite`, a structured workflow for bounded repository changes.

## Worker bypass — evaluate first

If the current prompt is a delegated handoff containing all of these controls:

```yaml
sddl_role: phase-worker | review-worker
stage: sddl-*
execution_profile: sddl-light | sddl-framer | sddl-explorer | sddl-architect | sddl-sequencer | sddl-executor | sddl-reviewer | sddl-qa
orchestration_allowed: false
runtime_loading_allowed: false
```

do not activate or read the sdd-lite runtime, do not load orchestration modules, do not ask for session mode, and do not route stages. Execute only the named canonical skill under `sdd-lite/skills/`, honor its scope and injected standards, return its result contract, and stop. A worker never launches descendants.

## Main-session activation

Activate sdd-lite for the main agent when:

- the user explicitly asks for sdd-lite (`sdd`, `sddl`, `con sdd-lite`, or equivalent)
- a feature, refactor, or fix has uncertain scope or approach
- work spans multiple files, lacks acceptance criteria, or carries non-trivial risk

Do not auto-activate for explanations, clear one-line fixes, or conversational exploration. For substantial work not explicitly requesting SDD, offer it once without forcing it; proceed normally if declined or ignored.

## Main-session runtime

When active, read `sdd-lite/orchestrator/SDDL-RUNTIME.md` once and keep it as the main session's orchestration authority. Follow its module trigger table; never preload every module. The main agent alone owns routing, approvals, result processing, and orchestrator-owned ledger writes.

Use canonical skills under `sdd-lite/skills/`, standards at `./sdd-lite/skill-catalog.md`, and schemas under `sdd-lite/schemas/`. Run bootstrap preflight first, recover from persisted evidence before asking, and keep persisted artifacts in English while chat may be `es` or `en`.

## Platform: Claude Code

- Resolve `execution_profile` from the handoff (or the stage map in `skills/_shared/sddl-flow-contract.md`) and delegate through the native Agent tool as that named type (`sddl-light`, `sddl-framer`, `sddl-explorer`, `sddl-architect`, `sddl-sequencer`, `sddl-executor`, `sddl-reviewer`, `sddl-qa`). Fresh context; wait for the result. Do not use the Skill tool or a history fork as the stage launcher. Do not use the built-in Explore type.
- `interactive`/`auto` controls pacing only. It never bypasses `stage_approval` or another mandatory gate.
- Parallelize only independent read-only work or fully disjoint write scopes. Never overlap artifact writes.
- For 4R and judgment-day, first load `sdd-lite/orchestrator/modules/review-runtime.md`, then launch each selected lens, judge, or refuter as waited `sddl-reviewer` workers. Judges remain blind; workers return findings only.
- Every child receives the worker-bypass controls including `execution_profile`. If it discovers out-of-scope work, it returns `partial` or `blocked`; it does not delegate.
- If the named `sddl-*` agent type is not available (adapters not installed or stale), launch `general-purpose` with `model` taken from that profile in `sdd-lite/templates/agents/profiles.yaml`, paste the body of `sdd-lite/templates/agents/claude/<profile>.md` at the top of the handoff, state that host-level tool limits are not enforced, and recommend rerunning `sddl-init`.
- Under `auto` or `bypassPermissions`, the host ignores `permissionMode: plan` in `sddl-explorer`/`sddl-reviewer`; read-only is then prompt-level only. Keep the review-runtime rule: reject and audit any worker file write.

If the Agent tool is denied or unavailable, state that fresh-context isolation is unavailable and execute the named **skill** in the main context — do not claim a named agent ran. Continue under the complete runtime contract, persist state after each stage, and explain the degradation when a mandatory delegation trigger fires.
<!-- sdd-lite:end -->
