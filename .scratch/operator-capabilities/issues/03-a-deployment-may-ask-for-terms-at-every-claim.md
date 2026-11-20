# 03 — A deployment may ask for terms at every Claim

**What to build:** A deployment run for people other than its operator may need every adult who joins to agree to something — a privacy notice, an explicit consent to processing a baby's health data — and the only moment every person passes is the Claim. Today the claim screen (`src/routes/claim/+page.svelte`) asks nothing. Add **claim terms**: an operator-configured text and link; when set, every Claim by a person — a Founding Link, an Invite, a Rescue Link for a Member who has not yet agreed to the current terms — shows it with an unticked box the claim button waits on. A Hub's Claim never shows it: no person is there to agree. The agreement is recorded on the Member: which terms (a version the operator states) and when.

ADR-0005 keeps the claim on a POST behind a button; the tick travels with that POST and is checked on the server, never trusted from the page alone.

Owes **ADR-0050** on landing, and a `CONTEXT.md` entry if the agreement needs a name.

**Blocked by:** None — can start immediately.

**Status:** ready-for-human

- [ ] Unset: the claim screen and the claim endpoint are unchanged.
- [ ] Set: a person's Claim without the tick is refused by the server, and the link is not burnt by the refusal.
- [ ] The Member records the terms version and the instant agreed; a Rescue Link claim by a Member who already agreed to the current version asks nothing.
- [ ] A Hub claims without terms.
- [ ] Raising the version asks again at each Member's next Claim only — never signs anyone out.
- [ ] The isolation fixture covers the new columns; `CHANGELOG.md` has its line.

## Comments

- **The box carries a consent, nothing else.** A consent may not share a tick with accepting terms (Art. 7(2) GDPR), so the configuration has two parts: the text beside the unticked box, and an optional plain line beside the claim button ("By joining you accept the [terms](…)") that has no box. Both are per locale, like the Announcement.
- **Record the locale with the version and the instant**, so the record shows which words the person read.
- **An optional withdrawal link.** Whoever agreed must be able to take it back as easily. When the deployment configures a withdrawal URL, Settings shows the Member's recorded agreement (which version, when) with a link to that URL, carrying the Household's label and the Member's id as query parameters. The app only links; what the deployment does with the request is its own business.
