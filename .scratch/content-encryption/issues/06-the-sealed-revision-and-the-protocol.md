# The sealed revision and the protocol

Type: grilling
Status: open
Blocked by: 02, 03

## Question

How a revision carries both halves, and what the server becomes.

- A revision's `fields` today are one JSON object folded per field. Sealed
  fields as one blob per revision beside the clear ones: does last-write-wins
  per field survive, folded on the Device after opening?
- The server's `entries` row loses its payload. What `store.ts` still
  validates, and what a Device does with a sealed field it cannot open or that
  opens to nonsense (ADR-0001's coercion moved to the Device).
- The protocol version: a Device that cannot seal meets a server that expects
  it, and the reverse.
- The outbox stays plain and seals at push (ADR-0013). Is that right, given the
  outbox sits on the same Device as the key?
- Where the key enters: the claim page reads the fragment; `/api/links` mints
  without ever seeing it; a link minted at the terminal has none.
- Import (ADR-0024) founding a Household from a plain Export.

Done when the wire shape, the server's remaining checks and the version
handshake are written down precisely enough to build from.
