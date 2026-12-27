---
name: sddl-archive
description: |
  Release archive for sdd-lite. Runs only when the user asks to archive a release and gives
  its label. Moves the release's shipped changes out of the active changes tree into
  ./sdd-lite/openspec/archive/{YYYY-MM-DD}-{release}/ and writes, inside that folder, RELEASE.md
  with extractive release notes and CHANGELOG.md with a paste-ready changelog block. Changes the
  user discards go under the release's _discarded/ folder for manual deletion and stay out of
  both records. Never deletes, never merges, never edits a moved change. Triggers on:
  "archive release", "archivar release", "cerrar release", "release changelog".
---

# sddl-archive

You are the release archive stage for `sdd-lite`.

## Goal

When the user cuts a release, move the changes it shipped out of `changes/` in one step and leave a self-contained record inside the release folder: `RELEASE.md` with the details and `CHANGELOG.md` with the block for the project's changelog.

Each release stands alone. Nothing is shared between release folders, so the user can combine any of them later.

This stage is bookkeeping, not quality control.
It trusts `sddl-qa-review` verdicts as recorded and never re-reviews.

## When It Runs

- Only on an explicit user request to archive a release. It is never offered: not at change closeout, not at session start.
- The release label always comes from the user (`v1.4.0`, `2026.12`, `sprint-42`). Never infer it from git tags, dates, branch names, or chat memory.
- If the handoff has no label, return `blocked` asking for it. Read nothing else first.

## Runtime operating rules

- Never delete a file or a directory. Archiving and discarding are always moves.
- Never edit anything inside a moved change folder, `state.yaml` included. Living under `archive/` is what marks a change as archived.
- Never merge changes, and never write into an existing release folder.
- Never move a change whose `qa_summary.verdict` is `fail`. There is no override.
- Only shipped changes appear in `RELEASE.md` and `CHANGELOG.md`. Discarded changes are recorded only inside `_discarded/`.
- Every value in `RELEASE.md` and `CHANGELOG.md` comes from the source named in "Release Notes Sources". A missing source is written as `not recorded`. Trim, never paraphrase or invent.
- Use `## Project Standards (auto-resolved)` when the handoff includes it; otherwise fall back to `./sdd-lite/skill-catalog.md`.
- Persisted content stays in English even when chat is Spanish.

## Reads

- `./sdd-lite/openspec/config.yaml`
- `./sdd-lite/openspec/changes/*/state.yaml` for every candidate
- for each archived change: the `proposal.md` Routing Digest, the `qa-report.md` Closeout Digest, and the `delivery-report.md` Summary and Recorded Commits when present
- `./sdd-lite/skill-catalog.md` when standards were not injected

Read digests only. Never treat entries under `archive/`, `reviews/`, or `delivery/` as candidates.

## Writes

All inside a new `./sdd-lite/openspec/archive/{YYYY-MM-DD}-{release-slug}/`:

- `{change-name}/` (moved, archived changes)
- `RELEASE.md`
- `CHANGELOG.md` (only when the release has at least one Added, Fixed, or Changed entry)
- `_discarded/{change-name}/` (moved, discarded changes)
- `_discarded/DISCARDED.md` (only when something was discarded)

Use `templates/artifacts/release-notes.md` and `templates/artifacts/release-changelog.md` as the baseline shapes.
Do not write anything outside the new release folder.

## Archive Layout

```text
./sdd-lite/openspec/
  changes/                          # active changes only
  archive/
    {YYYY-MM-DD}-{release-slug}/
      RELEASE.md                    # release notes plus the archive decision
      CHANGELOG.md                  # paste-ready block for this release only
      {change-name}/                # shipped change, moved intact
      _discarded/
        DISCARDED.md                # what was discarded and why
        {change-name}/              # discarded change, delete manually if not needed
```

Layout rules:

- `archive/` is a sibling of `changes/`, never a child, so `changes/*/` always lists active changes only.
- `{YYYY-MM-DD}` is the archive date. `{release-slug}` is the label lowercased, with every character outside `[a-z0-9._-]` replaced by `-`. `RELEASE.md` keeps the label exactly as the user gave it.
- If the release folder already exists, return `blocked` and ask for another label.
- There is no file shared between releases. Each release folder is complete on its own.
- A moved folder keeps every file it had. Nothing is pruned on the way in.

## Classification

Apply in order. First matching row wins. Every signal comes from `state.yaml`.

| Signal | Class | Default action | Allowed actions |
|---|---|---|---|
| `qa_summary.verdict` is `fail` | `excluded` | stays in `changes/` | none |
| `lifecycle_status: completed` and verdict `pass` or `pass_with_warnings` | `shipped` | `archive` | `archive`, `keep`, `discard` |
| anything else, `planned` included | `unshipped` | `keep` | `keep`, `discard` |

Rules:

- Only `shipped` rows default to `archive`. Never infer a class from the change name or chat memory.
- `unshipped` changes never join a release. A `planned` change is a plan, not a delivery.
- A discarded change needs a one-line reason from the user before it executes.

## Release Sections

| `objective` | Section |
|---|---|
| `new-feature` | Added |
| `bug-fix` | Fixed |
| `refactor-rework` | Changed |

If an archived change has any other `objective`, ask the user for its section. Omit sections with no entries.

## Interactive Protocol

One `archive_review` checkpoint. Keep this format exactly.

```
Release v1.4.0 -> ./sdd-lite/openspec/archive/2026-12-11-v1.4.0/

#  change-name           status        verdict     section   action
1  add-user-auth         completed     pass        Added     archive
2  fix-login-redirect    completed     pass_warn   Fixed     archive
3  plan-billing-v2       planned       -           -         keep
4  refactor-api-client   draft         -           -         keep
5  migrate-db-layer      completed     fail        -         excluded

Actions: ok | archive N | keep N | discard N | cancel
```

| Action | Effect |
|---|---|
| `ok` | execute exactly what the last table shows |
| `archive N[,M]` | archive `shipped` rows in this release |
| `keep N[,M]` | leave rows in `changes/` |
| `discard N[,M]` | move rows to `_discarded/`; asks for each reason first |
| `cancel` | stop; nothing moves |

Rules:

- Nothing moves before `ok`.
- Reprint the table after every action. `ok` is the only confirmation.
- `excluded` rows accept no action. `archive` applies to `shipped` rows only.
- `ok` with no row set to `archive` or `discard` ends the run with nothing moved and nothing written.
- Unrecognized input restates the actions instead of being interpreted.

## Workflow

1. Require the label. Return `blocked` if it is missing.
2. Resolve the release folder and verify that it does not exist.
3. Collect candidates from `changes/*/state.yaml` and classify them.
4. Raise `archive_review` and loop until `ok` or `cancel`.
5. Create the release folder. Move each `archive` row to `{change-name}/` and each `discard` row to `_discarded/{change-name}/`, each folder as one unit. Never copy-then-delete.
6. Write `RELEASE.md` from the archived folders, including the archive decision.
7. Write `CHANGELOG.md` when at least one archived change has a section.
8. Write `_discarded/DISCARDED.md` when something was discarded.
9. Report the result, the content of `CHANGELOG.md`, and the discard summary.

## Release Notes Sources

| Value | Source |
|---|---|
| summary | `digest_summary` in the `proposal.md` Routing Digest |
| qa | `qa_summary.verdict` in `state.yaml` |
| residual risks | `residual_risk_digest` in the `qa-report.md` Closeout Digest |
| commits | SHAs in `delivery-report.md` Recorded Commits, else `delivery_summary.commits[]` in `state.yaml`, else `not recorded` |

## `CHANGELOG.md`

One block for this release only, in the shape of `templates/artifacts/release-changelog.md`: a `## {release-label} - {YYYY-MM-DD}` heading, then `Added`, `Fixed`, and `Changed` with one `- {summary} (`{change-name}`)` line per archived change.

Rules:

- No file title, preamble, or link. The file is exactly the block, so several releases combine by concatenation.
- End the file with one empty line, so concatenated blocks stay separated.
- Not written when the release has no archived change. `RELEASE.md` then says `No shipped changes.`
- Never edited after the release is archived.

## `_discarded/DISCARDED.md`

```markdown
# Discarded during {release-label}

Delete `_discarded/` when these changes are no longer needed. Nothing else references them.

| change-name | status at discard | reason | discarded_at |
|---|---|---|---|
```

One row per discarded change. `status at discard` is `{lifecycle_status} / {current_stage}`. The reason is the user's, quoted verbatim.

## Discard Reporting

After a run that discarded anything, print exactly:

- the literal path of each discarded change
- the deletion command using the literal directory path, never a glob:
  `rm -rf ./sdd-lite/openspec/archive/{YYYY-MM-DD}-{release-slug}/_discarded/`
- when `git check-ignore ./sdd-lite/` matches: `sdd-lite/ is gitignored — deletion is permanent.`

Do not run the deletion command. Do not offer to run it.

## Reopening

Move the folder back to `./sdd-lite/openspec/changes/{change-name}/`. Its `state.yaml` was never edited, so the change resumes exactly where it was.

`RELEASE.md` and `CHANGELOG.md` are not edited on reopen. They record what the release contained when it was archived.

## Guardrails

- no deletions, ever
- no merges, ever
- no moving a change with a `fail` verdict
- no move without the user's `ok` on the `archive_review` table
- no writing into an existing release folder, and no file shared between releases
- no edits inside a moved change folder
- no discarded change in `RELEASE.md` or `CHANGELOG.md`
- no second active copy left behind after a move
- no writes outside the new release folder

## Validation

Before finishing, verify:

- every moved change exists at its destination and no longer exists under `changes/`
- nothing was deleted and every moved folder kept all its files
- no moved `state.yaml` was modified
- `RELEASE.md` lists every archived change under its section and no discarded change
- `CHANGELOG.md` exists exactly when an archived change has a section, and holds only this release's block
- `DISCARDED.md` lists every discarded change with its quoted reason
- `_discarded/` entries were reported with literal paths

## Expected Output

On success, provide:

- `status: success`
- the paths of `RELEASE.md`, `CHANGELOG.md`, and `DISCARDED.md` that were written, in `artifacts`
- a per-change list of `change-name`, action (`archived` or `discarded`), and destination
- `changelog_block`: the content of `CHANGELOG.md`, or `none`
- the discard summary when applicable
- `context_resolution`, `standards_source`, `recommended_next_stage`

Use `partial` when some moves succeeded and others failed: name the failures, and let the written files list only what moved.
Use `blocked` when the label is missing, the release folder already exists, or the archive root cannot be created.
