# Prototype: the key in a link

Type: prototype
Status: claimed

## Question

Does a key that lives only in the Household's links hold up through a
Household's whole life — founding, an Invite, a Rescue Link from another
Device, a removed Member, a chat app that drops the fragment, every Device
lost — and what does the server hold at each step?

A single HTML file a person can click through, with real WebCrypto, the
Devices and the server side by side. Done when the awkward cases have been
driven by the maintainer and each one has a verdict: fine, needs a decision
(named, with its ticket), or breaks the idea.

Two things a file on a desk cannot answer, and the page says so: whether
WhatsApp, Signal, iMessage and mail keep a link's fragment, and whether an
installed iPhone app sees what Safari stored at Claim. Those go to
[ticket 03](03-the-construction-and-the-platform-facts.md) and, where reading
is not enough, to a throwaway page on a real deployment.

## Comments

- 2026-11-20 — **Built**: [`prototypes/key-in-link.html`](../prototypes/key-in-link.html), one file, opened by double-click. Six walkthroughs, all run through: an ordinary week, a chat app that cuts the link, one phone lost, every phone lost with and without a kept recovery link, a removed Member. Waiting for the maintainer to drive it. What it shows so far:
  - **The Founding Link carries no key.** The founding Device makes the key at Claim, so neither the operator nor the mail service ever holds one.
  - **A Device can be signed in and hold no key** — after a link cut at `#`, and after every rescue from the terminal. That state needs a screen and a way to hand a key across, such as a key-only link shown as a QR code: tickets [04](04-losing-every-device.md) and [06](06-the-sealed-revision-and-the-protocol.md).
  - **Recovery is two steps**: the operator gives the way in, the family brings the key. Without a kept link the log is gone for good.
  - **A Removed Member's key matters only together with a stolen database**, and then it opens everything, later Entries included: ticket [08](08-a-key-that-got-out.md).
