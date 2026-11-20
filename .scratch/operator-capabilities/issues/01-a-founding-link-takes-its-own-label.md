# 01 — A Founding Link takes the operator's label apart from the family's name

**What to build:** `babylog household "Anna & Tom"` writes one string into both the Household's `name` and its operator `label` (`src/lib/server/claims.ts`, the founding `INSERT INTO households`). An operator founding Households by script wants a label of their own from the start — an id they can find the Household by again — while the family still sees the name they gave. Add `--label <label>` to `babylog household`: the name goes to `name`, the flag to `label`; without the flag both get the name, as today.

Glossary: **Household Label** in `CONTEXT.md` — this only lets the operator set it at founding.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] `claim_links` carries the label separately from the name it founds with; existing unclaimed links keep founding exactly as before (migration).
- [ ] `babylog household "<name>" --label <label>` founds a Household whose `name` is the name and whose `label` is the label; `babylog households`, `members`, `rescue` and `delete` resolve it by that label.
- [ ] A label already held by another Household is refused at minting, with the Household it collides with named.
- [ ] Without `--label`, behaviour is unchanged.
- [ ] CLI tests cover both shapes and the collision; `CHANGELOG.md` has its line.
