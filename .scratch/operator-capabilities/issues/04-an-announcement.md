# 04 — An Announcement says something to the people on a deployment

**What to build:** An operator has no way to tell the people on their deployment anything — that the server moves on Sunday, that something is changing. Add `babylog announce`: a text per locale, an end date, an optional link, an audience (everyone, or Parents only) and a scope (the deployment, or one Household resolved like every other command). Stored in the database, it travels with the next sync and shows as **one quiet line above the timeline**, dismissible on each Device. At most one deployment-wide and one per Household are live; a new one replaces the old in its scope; `babylog announce --clear` ends one early.

Glossary entry on landing — **Announcement**: words the operator says to the people on a deployment, never about a Baby. _Avoid_: Notice (a Target come round), alert, banner, message. Owes **ADR-0051**.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] `babylog announce` sets, replaces and clears one per scope; Household scope resolves by id, label or name and refuses an ambiguous one.
- [ ] A Device receives the Announcements for its Household and the deployment, filtered to Parents when so stated, with the next sync; nothing arrives for a Hub.
- [ ] One line above the timeline, at most two; nothing pops up (ADR-0044).
- [ ] Dismissal is a Device Setting; a changed text shows again once; past its end date it is gone without a sync.
- [ ] A locale not written falls back to one that was; the optional link opens outside the app.
- [ ] The isolation fixture proves one Household's Announcement never reaches another; `CHANGELOG.md` has its line.
