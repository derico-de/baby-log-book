# Content Encryption — wayfinder map

Label: wayfinder:map

## Destination

An implementable spec for a deployment whose operator **cannot read what a
Household logs**: names, amounts, measurements and notes are sealed on the
Device with a key that travels only inside the Household's links, and the server
keeps just enough in the clear — what kind of Entry, and when — to go on merging
Sleeps and sending Notices. A family notices one new thing, a recovery link to
keep. The map is reached when every decision below is locked, the spec is
written, and building can start without reopening a ticket.

## Notes

- **Why now** (2026-11-20): the maintainer wants this as early as possible —
  before strangers' logs sit readable on a hosted deployment if it can be had.
  It reverses [ADR-0025](../../docs/adr/0025-the-paid-trust-answer-is-a-written-access-policy-not-encryption.md),
  which chose a written access policy because the server reads what it stores.
  The spec owes the superseding ADR.
- **The shape, chosen at direction level**: seal the *contents*, leave the
  *skeleton*. Full end-to-end encryption — the server seeing only blobs — was
  weighed and set aside: it takes server-side Notices and the Hub's derived view
  with it. Where exactly the line runs is [ticket 02](issues/02-what-the-server-still-reads.md).
- **Why it can be friendly**: a Claim Link is already the only way in
  (ADR-0005), so the key rides in the link's fragment — the part after `#`,
  which a browser never sends to a server. Inviting Oma stays one link.
- **What it does not give**: the server ships the app's code, so an operator
  acting in bad faith could ship code that leaks a key. The honest claim is
  "the operator cannot read the contents of your log", never "it is impossible".
  It protects against a stolen database or backup, the hosting company, an
  isolation bug, and an operator looking — the risks that actually occur.
- **What the server reads today** (surveyed 2026-11-20): `store.ts` validates and
  materialises every payload; `sync.ts` plans the Session Merge from type, Baby
  and instants only; `notify.ts` puts the Baby's **name** in the push text;
  `hub.ts` serves the Baby's name and `milk_today`; `bin/babylog.js` prints
  Member names for a rescue. Export is already built on the Device
  (`src/lib/client/export.ts`). A revision's `fields` are a plain JSON object,
  folded last-write-wins per field on both sides (`src/lib/domain/revisions.ts`).
- **The outbox contract stands** (ADR-0013): a new client must read an old
  client's outbox rows, so sealing happens at push, never at rest in the outbox.
- **Vocabulary** is `CONTEXT.md`. A word for the key, and one for the link a
  family keeps, are owed by [ticket 04](issues/04-losing-every-device.md).
- Skills: /prototype for 01, /research for 03, /grilling and /domain-modeling
  for the rest.

## Decisions so far

<!-- one line per closed ticket: gist + link -->

## Not yet specified

- **Whether a hosted launch waits for this.** A deployment can open with the
  access policy and move its Households over later, or wait and never hold a
  stranger's log in the clear. That is the operator's call, taken once
  [ticket 07](issues/07-moving-a-living-household-over.md) says what moving
  over costs.
- **Import under a key** (ADR-0024). An Export is plain by design — it is the
  family's own copy. How an Import seals it again on arrival waits on
  [ticket 06](issues/06-the-sealed-revision-and-the-protocol.md).

## Out of scope

- **Full end-to-end encryption** — hiding Entry kinds and instants from the
  server. Set aside above.
- **Encrypting the disk and the backups** — an operator's job, in a
  deployment's own runbook; nothing in the app changes for it.
- **Protection against a malicious operator** — signed builds, reproducible
  bundles, a native app. A different effort, if ever.
- **Building it** — happens after the map, from the spec.
