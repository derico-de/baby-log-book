# What the server still reads

Type: grilling
Status: open

## Question

Where exactly does the line run between what is sealed and what stays in the
clear — field by field, for every revision kind — and what does each choice
cost?

- **Entries**: type, Baby, start, end, tombstone and `merged_into` are what the
  Session Merge and the Notices need. Note and every payload field (side,
  volume, contents, amount, consistency, where, measurements, milestone) are the
  contents. Is `recording_zone` skeleton or content?
- **Babies**: the name is in every push text and is the Hub's device name; the
  date of birth feeds nothing on the server. **Foods**: a name, nothing else.
- **Members**: role, removal and kind are authorisation; locale picks the push
  language; the display name is what the operator's `babylog members` reads
  aloud during a rescue.
- **Household**: zone, day start, night start and the Notice Offsets drive
  Notices and the Hub. The name?
- **Targets**: the intervals are numbers the server must compare. Are they
  contents?
- **Is it every deployment or a switch?** One code path for a self-hosted family
  and a hosted one, or an operator's choice — and what a self-hoster gains from
  hiding a log from themselves.
- **What the operator can still do**: tell two Households apart, help a Member
  who lost a phone, prove a request comes from inside a Household when no name
  is readable.

Done when the table is complete and every server feature that reads a sealed
field has an owner: [ticket 05](05-the-hub-and-the-push-text.md) for the Hub
and the push text, [ticket 09](09-what-may-be-said.md) for the operator.
