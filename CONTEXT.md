# Baby Log Book

A shared log of a baby's day — feeds, sleep, nappies, solids and growth — kept by the people who look after them, on phones that are often offline.

## Language

### People and scope

**Household**:
The circle of people who look after the same babies, and the boundary of all shared data.
_Avoid_: Family, group, team, account

**Household Label**:
The operator's own name for a Household, kept beside the name the Household calls itself. Founding a Household writes the operator's chosen name into both, and they part company the moment Parents rename themselves in Settings — a rename that must reach every Device without moving the name in the operator's runbook. It never syncs, never appears in the app and never leaves the server; the operator's tool leads with it, and resolves a Household by it, by the Household's own name, or by its id.
_Avoid_: Slug, alias, internal name

**Baby**:
A child whose life is being logged. A Household may have several.
_Avoid_: Child, infant, kid

**Member**:
A person with access to a Household — or a Hub standing where a person would. Every Entry records the Member who logged it. Which of the two a Member is gets stated when it is created, and never changes.
_Avoid_: User; Parent or Caregiver as a synonym for Member — those are roles a Member holds

**Parent**:
A Member who may manage the Household — invite people, add Babies, delete Entries.
_Avoid_: Owner, admin

**Caregiver**:
A Member who may log and correct, but not manage the Household. Sees everything a Parent sees.
_Avoid_: Guest, viewer, read-only member

**Removed**:
The end state of a Membership. The Member and every Entry they logged remain, so the timeline still says who did what years later; what ends is access.
_Avoid_: Deleted member, deactivated, disabled

**Erasure**:
The end of a Household: every row it owns, deleted at once — Entries, Revisions and all. The opposite of **Removed**, and for the same reason: a Member ends as a state because the timeline still has to say who did what, while a Household that ends leaves nobody to read that timeline, so nothing is kept. The operator's act alone and never the family's, typed at a terminal against one named Household. What outlives it is only the nightly backups it was already in, until those age out.
_Avoid_: Purge, wipe, offboarding, cancellation

### Getting in

**Device**:
One phone, tablet or browser holding its own replica. Access is granted to a Device rather than to a Member in the abstract, so the same person on a second phone claims again.
_Avoid_: Client, install, session (as a synonym for Device)

**Hub**:
A Device that watches the Household from a screen on a wall — a Home Assistant instance, or whatever next takes that shape. It claims a Claim Link and writes like any Device, but holds no replica: what it reads is derived for it. It claims as its own Member, marked as a Hub's and always a Caregiver, so the members list says what it is — removing *Home Assistant* unplugs the panel, not a person.
_Avoid_: Panel, bridge, bot, integration (as a name for the Member)

**Device Setting**:
A preference belonging to one Device alone, which never travels to the others. Distinct from the Household's settings, which every Device shares: how dark the screen is depends on the room this phone is in, and being nudged to install depends on this phone not having been. What makes it a category rather than an exception is that it is answering a question about *this* phone, not about the Household.
_Avoid_: Local setting, user preference, app setting

**Claim Link**:
A single-use link that binds a Device to a Member. The only way into a Household — there is no password and no sign-up.
_Avoid_: Login link, magic link, token

**Claim**:
The act of taking up a Claim Link, which is what puts a Member on a Device.
_Avoid_: Sign up, register, log in

**Invite**:
A Claim Link a Parent creates for someone not yet in the Household, carrying the name and role they will have. Becomes a Member only when claimed.
_Avoid_: Invitation code, join link

**Rescue Link**:
A Claim Link that binds a Member who exists to another Device — the new tablet as much as the phone that was lost. Any Member mints one for themselves in Settings, a Parent mints one for any Member, and the server's terminal remains for the Household nobody is left signed in to. Claiming one says nothing about the Member's other Devices.
_Avoid_: Recovery code, password reset, admin override

**Founding Link**:
A Claim Link that founds a new Household: whoever claims it becomes its first Parent, and their Device's zone becomes the Household Zone. Printed at first boot when no one has access yet, or minted by the operator for a further Household.
_Avoid_: Bootstrap link, setup link, admin invite

### What gets logged

**Entry**:
Anything recorded about a Baby at a point in time. The umbrella term for Feeds, Meals, Sleeps, Pee & Poop, Measurements, Milestones and Tummy Time.
_Avoid_: Event, record, log line, activity

**Feed**:
Milk taken by a Baby — either at the breast or from a bottle. A Feed is anchored by when it *started*; everything downstream is measured from that, and its end is optional detail. One bottle is one Feed, so a sitting that runs through two of them is a Combined Feed.
_Avoid_: Nursing, feeding session

**Meal**:
Solid food eaten by a Baby. Holds several Foods, each of which may be that Baby's first time.
_Avoid_: Solids entry, food log

**Food**:
A named item in the Household's growing catalogue — "carrot", "yoghurt" — reusable across Meals.
_Avoid_: Ingredient, dish, item

**Sleep**:
A stretch of time a Baby was asleep. Whether it counts as a nap or as night sleep follows from the Day Start, and is never recorded.
_Avoid_: Nap, rest

**Tummy Time**:
A stretch a Baby spent on their front, timed from when they went down to when they came off. Like a Sleep it is defined by its end — the question it answers is how many minutes there were today, never when one began — and unlike a Sleep nothing rescues a stretch left running: the fan offers to end the one that is, and a forgotten stop is corrected by hand (ADR-0027). A Household that does not track it never sees it: no stats card, no chip with nothing behind it.
_Avoid_: Prone play, floor time, exercise, tummy session

**Sleep Feed**:
A Feed that overlaps a running Sleep, because a Baby can take the breast or a bottle without waking. Follows from the overlap and is never recorded on the Feed itself.
_Avoid_: Dream feed (which names only the pre-bedtime one), night feed

**Combined Feed**:
One sitting of milk taken from more than one source — pumped breast milk, then formula — logged as the several Feeds it was rather than as one. Follows from two Feeds close together and is never recorded as such, which is why nothing merges them. Starting the next source ends the Feed still running at the new one's start (ADR-0019), so each Feed carries the end it had — a Baby eats one thing at a time.
_Avoid_: Mixed feed, top-up, supplement

**Intake**:
What a Baby drank from a bottle — the one stored amount on a Bottle Feed, and the figure the timeline, stats and export all speak (ADR-0018). Entered directly, picked from a preset, or corrected down by a Leftover; however it got there, the field is the fact.
_Avoid_: Volume offered, amount taken

**Leftover**:
What is still in the bottle when a Feed is over. Not a stored fact: entering one subtracts it from the Intake in place and vanishes (ADR-0018, superseding ADR-0015). Asked for at the two moments it is knowable — stopping the running bottle, and correcting the row afterwards. Entries from before the change carry a stored leftover and read as intake = volume − leftover.
_Avoid_: Waste, remainder, unfinished

**Pee & Poop**:
What came out of a Baby — either fact, or both in one entry, with an optional consistency on the poop and, since ticket 26, where it landed. Named after what it holds rather than what caught it, so it survives the day a Baby stops wearing nappies: a potty pee is still a pee, and nothing about the past has to be renamed.
_Avoid_: Nappy and Diaper (both name the receptacle, and both go wrong at potty training), change, elimination

**Where**:
The receptacle a pee or a poop landed in — the nappy, the potty or the toilet. The detail rather than the entry: the two facts are what happened, and this is where it happened to go. Optional and often unsaid, which is why it is absent from a row rather than assumed: an Entry logged before the field existed says nothing, and the app never reads that silence as a nappy.
_Avoid_: Location, place, method, potty-trained

**Measurement**:
A Baby's weight, height or head circumference at a point in time.
_Avoid_: Growth entry, metric, stat

**Milestone**:
Something a Baby did for the first time, recorded as a name and the moment it happened. One line, no photo and no prose — what keeps the log a log rather than a baby book. Unrepeatable, which is why it is in the app from the start: a first tooth that happened while nothing could record it is gone.
_Avoid_: Achievement, first, event, memory

**Milestone Name**:
The words on a Milestone — "first tooth", "rolled off the sofa" — written by the Member who logged it and stored as they wrote them. Suggested from what the Household has already used, never drawn from a fixed list, so a Milestone can be anything that mattered.
_Avoid_: Milestone type, label, category

**Note**:
Optional free text on any Entry. Where everything the model deliberately does not capture goes.
_Avoid_: Comment, description, remark

**Revision**:
A recorded change to an Entry, kept forever. What lets the timeline say "edited by Oma, was 120 ml", and what makes a correction or a deletion recoverable rather than final.
_Avoid_: Version, edit, audit entry

### Time

**Day Start**:
The hour at which a new day begins for this Household, and the hour a Night Period ends. Set deliberately rather than assumed to be midnight, so a 01:30 Feed belongs to the night before. It is an hour rather than an instant, and the hour travels: days are cut at it in the Household Zone, while on every Device it is also where the app's deep night ends, read against that Device's own clock.
_Avoid_: Cutoff, day boundary, reset time

**Night Period**:
The stretch of the clock a Household does not expect to keep to its Feed Interval in. Stated as the hour the night begins; it ends at the Day Start, so it is one hour and not a pair. A Feed that would come due inside it comes due at the Day Start instead — fed at 21:00, next due at 07:00 — but only once the night has begun: until the stated hour arrives, the bedtime Feed is still to come and the interval stands as stated. It is also the evening end of a Night Sleep. Nothing else reads it: no other Target — not the Wake Window, not the Bottle Life, not the Nap Length, which only applies while a Sleep is a Nap — and not which day an Entry belongs to. Optional, and no Household has one until a Parent states it.
_Avoid_: Quiet hours, night mode, do not disturb, sleep window

**Night Sleep**:
The Sleep that crosses the Day Start, or that reaches into the Household's Night Period. The crossing settles the morning end; the stated hour settles the evening one, so the bedtime that collapses at 23:00 is a Night Sleep rather than a Nap. Derived on every read and never recorded, so moving either hour re-reads the whole log.
_Avoid_: Overnight, bedtime sleep, main sleep

**Nap**:
Any Sleep that neither crosses the Day Start nor reaches the Night Period.
_Avoid_: Daytime sleep, rest

**Target**:
An interval a Member sets for a Baby, which the app reports elapsed time against. Always stated, never learned from the log.
_Avoid_: Schedule, goal, reminder, alarm

**Feed Interval**:
The Target for feeding, measured from the previous Feed's start. The one Target a Night Period moves.
_Avoid_: Feeding schedule, feed gap

**Wake Window**:
The Target for sleep — how long a Baby is comfortably awake — measured from the last Sleep's end.
_Avoid_: Awake window, sleep schedule, sleep interval

**Nap Length**:
The Target for a running Nap — how long one is allowed to run — measured from the start of the Sleep she is in. Seeded at an hour and a half with no age table, and read by one thing: the header's sleep bar, which fills toward it while she naps. A Sleep that has reached the night fills toward the Day Start instead, so the night keeps its own measure and the Nap Length never says anything about the morning (ADR-0046).
_Avoid_: Nap limit, maximum nap, sleep cap, sleep schedule

**Bottle Life**:
The Target for a started bottle — how long the Household is willing to go on offering one — measured from the Feed's start. A number a Member typed, never a health guideline the app fetched, and the countdown it drives is on the bottle that is still open rather than on the Baby. Because the Feed's start is the only instant the model has, it reads younger than the milk whenever the bottle was made up earlier. When it runs out, the server ends the Feed at the due instant, attributed to the app (ADR-0017).
_Avoid_: Freshness, expiry, shelf life, safe until

**Bottle Chime**:
The reminder a Device gives ten minutes before a started bottle's Life runs out, so the rest of it can be offered while there is still time. Two soft notes when the app is open, and a notification when it is not (ADR-0030) — one thing with two ways of arriving, because a phone in a pocket at 3am is the case it exists for. A Device Setting and off until someone switches it on: the same bottle is open on every Device, and whether a sound is wanted is a question about the phone in the room rather than about the Household. It sounds once per bottle, and says nothing the row was not already saying — the countdown addressed to someone who is not looking at it. Switching it on is also what subscribes this phone to the Household's other Notices; the sound itself is still the bottle's alone.
_Avoid_: Alarm, alert, timer going off

**Notice**:
One thing the deployment wakes a Device to say, and never a number the app decided: a Target the Household stated has come round. Three of them — a bottle nearly out ([ADR-0029](docs/adr/0029-the-bottle-chime-is-a-device-setting.md)), a Feed due, a Wake Window up. Each is anchored to the Entry it was measured from, said once per Device, and carries the instant it stops being true — a Notice that arrives late is not a reminder, it is a wrong statement about the Baby, so a push service holding one past that instant drops it. The two that a Household can time state their **Notice Offset**; the bottle's ten minutes cannot be timed and are not a setting.
_Avoid_: Alert, alarm, reminder setting, notification preference

**Notice Offset**:
How far from the due instant a Feed Notice or a Sleep Notice is said — the Feed one *before* the interval is up, the Sleep one *after* the Wake Window is. A Household setting, stated once for everyone: the server holds the timer and cannot read a Device Setting, and how much warning is useful is a fact about the routine rather than about the phone. Either can be set to never. Whether a phone is woken at all is a different question, answered by the Bottle Chime switch on that phone.
_Avoid_: Lead time, snooze, grace period, threshold

**Push Subscription**:
What one Device's browser mints so this deployment can wake it, held on the server for as long as that phone's Bottle Chime is on. It is the setting rather than a record of it: there is no notification preference anywhere, and the subscription ends when the chime is switched off, when the Device signs out, or when the Member is Removed. Never a Revision and never in the log — it is a fact about one phone's relationship with a push service, not about the Baby. What travels through that service is encrypted to the Device, so the name in a notification is readable only on the phone it was sent to.
_Avoid_: Notification setting, push token, registration

**Live Session**:
A Feed or Sleep that has started but not yet ended. Visible as a running timer on every Member's device.
_Avoid_: Active entry, open session, timer

**Stale Session**:
A Live Session still running long after it plausibly ended, because nobody pressed stop. Harmless for a breast Feed, whose end carries no meaning; self-limiting for a bottle Feed, which the server ends once its Bottle Life runs out (ADR-0017); corrupting for a Sleep, whose end is the whole point.
_Avoid_: Orphaned session, forgotten timer, zombie entry

**Session Merge**:
What happens when two Members each start a **Sleep** for the same Baby — a Baby cannot be asleep twice, so the two are reconciled into one, keeping the earlier start. Sleeps only: an open Feed beside an open Sleep is a Sleep Feed, and two open Feeds are a Combined Feed. The surviving Sleep also absorbs a late stop pressed on the device whose Sleep lost. Attributed in the Revision history to the app rather than to a Member, because no person did it.
_Avoid_: Conflict resolution, deduplication, auto-merge

**Occurred At**:
When something happened to the Baby — as distinct from when a Member got round to logging it. An instant, so it names the same moment wherever it is read; the wall time anyone sees is that instant projected through a zone.
_Avoid_: Timestamp, created at, date

**Household Zone**:
The time zone the Household's days are cut in — what turns the Day Start from an hour into an instant. One zone for everyone, so "yesterday" means one thing however far apart Members are. It is where caretaking happens, so it moves with the Baby and never with one Member. Changing it re-reads the whole past through the new lens.
_Avoid_: Timezone (unqualified), local time, device time

**Recording Zone**:
Where a Device was when an Entry was created. Kept because it can never be recovered afterwards, and never rewritten when someone corrects that Entry from somewhere else. Read only to tell whether caretaking is still in the Household Zone (ADR-0049).
_Avoid_: Entry timezone, offset, device timezone

### Getting data out

**Export**:
Everything the Household has ever logged, taken off the app in one act — complete, raw and unfiltered, because the data belongs to the people who keep it. Each Entry leaves at its final state — nothing the family logged is missing, and nothing that is mere sync plumbing rides along. It is also the way back in: an Import can found a Household from it.
_Avoid_: Backup, download, report, dump

**Import**:
Founding a Household in another deployment from an Export. Everything the family logged arrives — Babies, Entries, Foods, Milestones, settings, and who logged what — but access does not travel: Members are re-created without Devices, everyone re-enters through new Claim Links, and the new Household begins a fresh sync history.
_Avoid_: Restore, migration, upload

### Paying for it

**Plan**:
The subscription that pays for one Household's place on the hosted service. Flat per Household — every Member and Device is covered, so inviting grandma never costs anything. A self-hosted deployment has no Plan.
_Avoid_: Account, licence, seat, tier, premium

**Trial**:
The first month of a Plan, full-featured and free, begun without giving any payment method. Its job is to prove the convenience, not to lock anyone in — the lasting free option is self-hosting.
_Avoid_: Free tier, freemium, demo

**Payer**:
The Parent whose email address and payment method back the Household's Plan. The email is a billing address, never a credential — every other Member remains email-free, the only other address a hosted Household holds is its Contact Address, and getting in is still a Claim Link. Any Parent becomes the Payer by entering their own payment details, which replaces the old ones.
_Avoid_: Account holder, owner, subscriber, billing admin

**Contact Address**:
The one email address a hosted Household gives at sign-up, so the service can reach it — a fee announced, an outage, an ending. Service mail only: never a credential, since getting in is still a Claim Link, and never the Payer's by default, since a Payer is whoever enters payment details and may give another address. It belongs to the Household rather than to a Member, so any Parent may change it. A self-hosted deployment has none.
_Avoid_: Account email, login email, owner email, newsletter address

**Lapsed**:
The state of a hosted Household whose Plan has stopped — Trial over, charge failed past dunning, or cancellation reached its date. Sync pauses entirely; every Device keeps working from its own replica, the data stays safe, and Export keeps working until deletion. Shown to the family as hosting being *paused*, never as an error.
_Avoid_: Suspended, expired, frozen, blocked, read-only

**Guest Household**:
A Household the operator hosts free, by personal arrangement — the pilot friends' Households, grandfathered when billing arrived, and any other the operator chooses to host as a guest. It has no Plan, is never on Trial and can never lapse. The standing belongs to the Household, not its people: someone from a Guest Household founding a further Household is a standard, paying affair.
_Avoid_: Free tier, grandfathered account, comp, pilot Household (after launch)
