# Moving a living Household over

Type: grilling
Status: open
Blocked by: 06

## Question

Every Household that exists holds a plain log. Revisions are immutable and
their history is shown ("edited by Oma, was 120 ml").

- Who seals the old log — the first Device to update, a Parent's on request —
  and what the server does with the plain revisions once sealed ones exist:
  replace in place, or a new history with the old one dropped.
- Devices on the old version while one has moved: who waits for whom, and what
  an old Device with a full outbox does.
- Where the key comes from for Members who claimed long ago with a link that
  had none: handed over between Devices, or everybody claims again.
- The plain copies in the nightly backups, and when a Household may be told
  the operator can no longer read it.

Done when a living Household can be moved without losing an Entry or a line of
history, and the cost is known — which also answers whether a hosted launch
should wait (the map's Not yet specified).
