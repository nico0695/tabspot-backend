# SDDL Closeout Runtime

Load this module only after final `sddl-qa-review` sets a change to `completed` and its closeout offer is unresolved.

Resolve package paths relative to the package root supplied by the active wrapper/config; resolve `./sdd-lite/` paths relative to the consuming project root.

## Closeout Offer

Present once:

> Change `{change-name}` is completed (QA: `{verdict}`).
>
> Draft the delivery (commit / PR / ticket) with `sddl-delivery`? `yes` / `no`

## Rules

- This is one routing offer, not a new checkpoint type.
- It bypasses no confirmation: delivery still raises `delivery_gate`.
- Record the answer as a decision. Do not repeat a resolved offer, including `no`.
- Declining never blocks the user's next request.
- Never offer archiving here. A completed change stays in `changes/` until the user archives a release with `sddl-archive`.
- Direct delivery and release archive requests route from `SDDL-RUNTIME.md` without loading this module.
