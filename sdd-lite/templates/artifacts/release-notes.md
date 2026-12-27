# Release {release-label}

## Summary

- release_label:
- release_slug:
- archived_at:
- release_path:
- changes:
- changelog:

Field rules:

- `release_label` is the label exactly as the user gave it.
- `changes` lists the archived `change-name` values, or `No shipped changes.`
- `changelog` is `./CHANGELOG.md`, or `none` when no archived change has a section.

## Added

### {change-name}

- summary:
- qa:
- residual_risks:
- commits:
- path: ./{change-name}/

## Fixed

### {change-name}

- summary:
- qa:
- residual_risks:
- commits:
- path: ./{change-name}/

## Changed

### {change-name}

- summary:
- qa:
- residual_risks:
- commits:
- path: ./{change-name}/

## Archive Decision

- checkpoint: archive_review
- candidates_shown:
- actions:
- decided_at:

`actions` lists the user's inputs in order, for example `discard 4, ok`.

## Notes

- Omit every section that has no entries.
- Only archived (shipped) changes appear here. Discarded changes are recorded in `./_discarded/DISCARDED.md`.
- Every value comes from the source named in `sddl-archive` "Release Notes Sources". A missing source is written as `not recorded`.
- This file is never edited after the release is archived, including when a change is reopened.
- To reopen a change, move its folder back to `./sdd-lite/openspec/changes/{change-name}/`. Its `state.yaml` was never edited.
