# The construction and the platform facts

Type: research
Status: open

## Question

Primary sources only; every claim marked read, extracted or gap.

1. **The construction.** For sealing a small JSON object per revision in a
   browser: which WebCrypto primitive and mode, nonce handling at this volume,
   what to bind as associated data (Household, entity, revision id) so a sealed
   field cannot be replayed onto another row, and a key id so a key can be
   replaced later. What Excalidraw, CryptPad, Bitwarden Send and Ente publish
   about their fragment-key designs, and what went wrong for any of them.
2. **Keeping the key on a Device.** IndexedDB with a non-extractable
   `CryptoKey` against a key the Device must hand on in a link; what Safari's
   seven-day storage eviction does to a site that is not installed; whether an
   installed iPhone web app shares storage with the Safari tab that claimed.
3. **The fragment in the wild.** Do WhatsApp, Signal, iMessage, Telegram, Gmail
   and Apple Mail keep `#…` when a link is sent, previewed, tapped and opened in
   an in-app browser? Does any preview fetcher or link scanner ever see it? Does
   a QR code change anything?
4. **What a service worker can do with a key** — reading IndexedDB in a `push`
   handler, so a notification could be completed on the Device.

Deliverable: `research/construction.md`, with a recommendation for 1 and a
plain yes/no/unknown table for 2–4.
