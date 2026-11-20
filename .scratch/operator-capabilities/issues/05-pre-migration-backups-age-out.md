# 05 — Pre-migration backups age out

**What to build:** `src/lib/server/backup.ts` keeps the nightly backups for 14 days (`KEEP_NIGHTLY`) but the pre-migration backups by count (`KEEP_PRE_MIGRATION = 5`), with no age limit. On a deployment that updates rarely, a copy taken before a migration can be months old, so a Household that was erased still sits in it. CONTEXT.md's **Erasure** promises that only "the nightly backups it was already in" outlive it, "until those age out", and an operator hosting other people's data needs to name a date for that. Prune pre-migration backups by age as well as by count, so no backup outlives the nightly window.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] A pre-migration backup older than the nightly window is pruned, even if fewer than five exist.
- [ ] The pre-migration backup taken by the current boot is never pruned by that boot.
- [ ] `backup.test.ts` covers age and count together.
- [ ] README's backup section states the window; `CHANGELOG.md` has its line.
