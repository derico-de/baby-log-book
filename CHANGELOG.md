# Changelog

All notable changes to Baby Log Book are recorded here, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow the release numbering that is kept in sync with the docker
container tags. Every change lands under **Unreleased** when it is made, and a
release moves that section under its version number.

## [Unreleased]

## [1.45.0] - 2026-12-27

### Added

- The foods of a saved meal can be corrected in its sheet: add one, remove one,
  change an amount, or write down a reaction that showed hours later. The
  history says what was there before, reactions included. A duplicated meal can
  be changed the same way before it is logged.

### Changed

- The header says what she has taken in today, in place of the nappy count: the
  millilitres from her bottles and the number of solid meals. A day without a
  bottle counts its feeds instead.
- The search icon in the header is smaller, which makes the header shorter. Its
  tap area grows to the 48px the other controls have.

## [1.44.0] - 2026-12-27

### Added

- The glossary defines the Contact Address: the one email a hosted Household
  gives at sign-up, for service mail only and never a way in.

### Changed

- Entering solid food offers what she ate last, in place of the first eight
  foods of the alphabet, and the rest of the catalogue is one tap away. A
  tapped food stays where it was, and a second tap takes it back.
- Typing a food finds it without its accents (`Mohre` and `Moehre` for
  `Möhre`), from the middle of its name, and past a typo. Enter takes the
  highlighted answer, and the keyboard stays up for the next food.
- A food on the meal is one row with its amounts beside it and its reaction
  behind a tap. It can be removed again, an amount can be taken back, and Save
  stays in reach however many foods there are.
- A new food enters the catalogue when the meal is saved, so removing it or
  cancelling the meal leaves no misspelling behind.
- The time zone prompt names the time zone, not a city: "Switch caretaking to
  Central European Time?" instead of "Move caretaking to Rome?". Time fields
  name it the same way.

### Fixed

- A food still in the input when Save is pressed is no longer dropped: one
  typed out in full is saved with the meal, and anything less is put on the
  meal to be looked at first.
- A sheet no longer disappears behind the on-screen keyboard: it stands on it
  and fits the room above.
- The time zone prompt no longer comes for a city on the household's own
  clock, such as Vienna for a household in Berlin. Keeping the household's
  time zone in one city keeps it in every city of that time zone, and someone
  logging from such a city counts as logging from home.

## [1.43.0] - 2026-10-29

### Changed

- The time zone prompt asks whether to move caretaking, not the household, so
  a parent travelling without the baby knows to keep the household's clock.
- A parent travelling without the baby is no longer asked at all while
  someone at home keeps logging. The prompt comes when home has gone quiet for
  twelve hours, or when the others log from the new zone too.

## [1.42.1] - 2026-10-28

### Fixed

- After a trip, the timeline asks right away whether to move the household's
  time zone, not after two days in Settings. Until it moves, time fields name
  the zone they are read in, `Time (Bucharest)`. A time typed from the phone's
  clock no longer lands an hour off, and a bottle no longer ends itself.

## [1.42.0] - 2026-10-10

### Added

- Trends draw a head circumference card beside weight and height.
- A meal says how much of each food she ate — `Carrot (lots), Pear (tasted)` —
  on the timeline, in the day grid and in the entry sheet.

## [1.41.0] - 2026-10-07

### Added

- `pnpm release 1.4.2` cuts a release: it moves Unreleased under the version,
  bumps `package.json`, commits, tags, pushes and waits until `docker pull`
  gets the new image.

### Fixed

- Release tags pushed together no longer leave `:latest` and `:1` on an older
  release. Those tags go only to the newest version, whichever build finishes
  last; 1.38.0 to 1.40.0 were pushed at once and `:latest` stayed on 1.38.0.

## [1.40.0] - 2026-10-06

### Changed

- The clock face in the header's bars stands behind an arrow:
  `50m ······ → 20:30`.
- German durations past an hour carry their unit again, `1:34 Std` instead
  of `1:34`, now that the word is out of the bar.
- The header's bars keep their figures a little closer to their ends, so
  `seit 1:12 Std ······ → 19:33` fits on a 360px phone.

## [1.39.0] - 2026-10-06

### Changed

- The countdown in the header's bar reads `50m` instead of `-50m`: the word
  `due:` above it already says the figure is how long is left.

## [1.38.0] - 2026-10-06

### Changed

- The header's state lines read `asleep 1h05` and `since last feed 2h10`
  on one line, the figure a step smaller than before, and the due word
  (`due:`, `wake up in:`, `overdue:`) has moved out of the bars to a line
  above them, leaving the countdown and the clock face in the bar
  (`-55m ······ 21:18`), so `wake up in` is no longer cut off. Where a state
  word is too long for the line (`seit letzter Mahlzeit`) the figure drops
  to a line of its own.

## [1.37.0] - 2026-10-05

### Changed

- While a Sleep runs, the sleep bar reads `wake up in 25m ······ 16:25`
  instead of `due -25m`, and `woke up due 30m ago` instead of `overdue 30m`
  once she sleeps past it: the end of her nap is when she wakes, not
  something due.

## [1.36.0] - 2026-10-05

### Fixed

- A phone short of storage could not install a new version, so it stayed on
  the old one and, after a protocol change, could not send. It now updates
  without an offline copy and saves the copy once there is room (ADR-0047).
- *Update now* waits for an update that is still downloading instead of
  reloading the old version, says when it is still downloading or the server
  cannot be reached, and loads a version that will not install straight from
  the server.

## [1.35.0] - 2026-10-04

### Changed

- The header's due bars have slightly rounded corners, and their fill
  sweeps in a little slower when the app is opened or reloaded, starting
  after a short pause so the rest of the page is in place first.
- An overdue Feed or Sleep reads `overdue 20m` in the header instead of
  `due +20m`, at the normal weight instead of bold. When a bar is short of
  room the word is cut off with an ellipsis, so the bar stays on one line
  and the countdown and clock time stay whole.
- German durations past an hour use the compact form `1:34` instead of
  `1 Std 34`.

## [1.34.0] - 2026-10-04

### Changed

- The header's due bars carry a border in their fill colour, so the live
  marker and the overdue shift read on the whole bar, and the fill sweeps
  in from the left when the app is opened or reloaded.

## [1.33.0] - 2026-10-04

### Added

- *Nap length*, a fourth target per baby in Schedule settings, seeded at
  1h30 with no age table. A baby added before it existed counts against the
  same 1h30 until a parent types a number (ADR-0046).

### Changed

- The header's due line is a bar. It fills from the left toward the clock
  face at its right end as the interval runs, with the countdown at its
  left (`due -55m ······ 21:18`), and it is also the live marker: grey while
  the column is idle, the type colour while its session runs or it is next
  due. Once overdue it stands full in the brand colour with bold text. The
  5px bar under each column is gone.
- While a Sleep runs, the sleep bar fills toward the end of what the Sleep
  is allowed instead of standing full: the nap length from the instant she
  went down (`due -25m ······ 16:25`), or the day start once the Sleep
  counts as night — the night the household already keeps. Past it the bar
  flips once, as the feed's does. The feed column keeps the next-due marker
  while she sleeps (ADR-0046).
- The sync protocol is at version 3. A device that predates the nap target
  keeps logging locally and stops pushing until its app update lands.
- The header's figures (`30m`, `2h10`) are three steps larger at a normal
  weight, each under its state word. Bold is kept for overdue.
- The German feed label reads *seit letzter Mahlzeit*, so it fits its
  column on a 360px phone.

### Fixed

- The header's top row carried Pico's 16px button margin under the search
  button, so the baby row sat 16px too tall and off centre.

## [1.32.0] - 2026-09-29

### Added

- *Duplicate* on an Entry's sheet logs it again as a new Entry. The values
  it had are kept, the date and time move to now, and a running kind (a
  Feed, Sleep or tummy time) starts running. Everything can be changed
  before *Create copy*, and the sheet's title reads *Duplicate Meal* while it
  is a copy. A Meal's reactions and a legacy bottle's leftover are not
  copied, and a Measurement has no Duplicate (ADR-0045).
- Holding a timeline row opens its sheet already on the Duplicate draft,
  instead of selecting the row's text.
- The Feed, Pee & poop, *Fell asleep* and tummy-time sheets take a date,
  behind a *+ Date* chip beside the time. Tapped, it opens on the day the
  time already means and takes the chip's place, and the note moves below
  it. Without it the time still reads backwards from now.

### Changed

- *Add a note* reads *+ Note* on every sheet.

## [1.31.1] - 2026-09-19

### Fixed

- The *Left in the bottle* field marks its 0 when it takes focus, so the
  first digit typed replaces it instead of trailing it.

## [1.31.0] - 2026-09-17

### Changed

- Stopping a bottle asks for the leftover in one field. The *Left in the
  bottle* sheet starts at 0 ml and drops the *Nothing left* and quick-amount
  buttons; ending the feed with the field untouched writes the full Intake.
- Deleting asks first. Delete on an Entry's sheet and on the stale-Sleep
  banner opens a confirm dialog — *Delete Bottle?*, Cancel or Delete — instead
  of deleting at once. It is the one confirm dialog in the app: removing a
  Member or a Hub, signing out over unsynced entries and deleting a Baby all
  use it too, in place of the browser's own prompt and the inline panel they
  had (ADR-0044).

### Removed

- The pop-up after every action — *Nappy logged*, *Sleep started* — and the
  Undo it carried. The timeline row already says what was logged, and the
  six-second Undo was hit by accident as often as on purpose.

- *Feed while asleep* is gone as an action. While a Sleep runs the fan keeps
  its ordinary *Feed* row, and the running Sleep's timeline row offers only
  *She's awake*. A Feed logged inside a Sleep is still a *sleep feed* on the
  timeline, derived from the overlap as before, and the Sleep keeps running.

## [1.30.2] - 2026-09-16

### Changed

- The question before an old Entry is corrected is a panel now, not a line:
  the accent's soft tint, the clock glyph, bold text, and it scrolls into view
  above the button it changes. The one-line warning was overlooked beside a
  Save in the same colour. One press still asks and the next still writes
  ([ADR-0042](docs/adr/0042-an-old-correction-asks-once.md)).

## [1.30.1] - 2026-09-16

### Fixed

- The Night no longer takes the bedtime Feed with it. Fed at 18:35 on a
  three-and-a-half-hour interval with the Night stated at 21:00, the header
  used to switch from *due 22:05* to *due 06:00* at the stated hour, although
  she had not had her bedtime Feed. Now a due inside the Night moves to the
  morning only once the bedtime Feed is behind her — the Feed nearer the stated
  hour is the bedtime one, so a last Feed at 20:45 still reads *due 06:00*
  once the night begins, while one at 18:35 keeps its 22:05 and goes overdue
  like any other until the bedtime Feed is logged. The Feed Notice follows
  ([ADR-0043](docs/adr/0043-the-night-moves-a-feed-only-once-the-bedtime-feed-is-behind-her.md)).

## [1.30.0] - 2026-09-16

### Added

- Stopping a running bottle asks what is left in it. The Stop opens a short
  sheet — *Nothing left*, a row of amounts, or the field for anything else —
  and writes the end and the Intake it corrects as one revision, with the
  resulting figure in the toast. Cancelling ends nothing, so a mis-tapped Stop
  leaves the bottle running. The leftover is still never stored: it is
  subtracted from the Intake exactly as the feed and entry sheets already do it
  ([ADR-0018](docs/adr/0018-a-bottle-records-the-intake.md)). A breast feed, a
  sleep, tummy time and a bottle nobody stated an amount for stop on the tap,
  as before.

### Changed

- Correcting an Entry from more than two hours ago asks once: the first Save
  states which row it is — *"This entry is from 13 Sep 08:20. Change it?"* — and
  the second writes. A correction has no undo, and the timeline is the screen
  the app opens on, so a stray tap while scrolling lands on an old row and can
  overwrite it silently. Corrections to anything from the last two hours, every
  other write in the app, and Delete — which has its Undo — are unchanged
  ([ADR-0042](docs/adr/0042-an-old-correction-asks-once.md)).

### Fixed

- Stopping a bottle no longer toasts *Breast feed logged* — it names the bottle
  it ended.

- Correcting one field of an Entry no longer claims its time was restated. The
  date and time inputs say minutes, while an Entry logged straight through is
  stamped to the millisecond, so every save wrote `occurred_at` and `ended_at`
  back at minute precision — the history grew a `17:28 → 17:28` line, the row
  read *edited by* for a field nobody touched, and the stored seconds were
  dropped. Both instants are now compared at the minute, which is all the
  inputs can state.

## [1.29.0] - 2026-09-11

### Added

- A running Sleep prints its elapsed time under its start time on the timeline,
  where a finished one prints its length. The header carries the same figure but
  speaks for one Baby at a time; the row answers for that Sleep. A running Feed
  is unchanged — it still draws no elapsed figure.

## [1.28.0] - 2026-09-11

### Added

- The Hub state payload states the Household's hours and its two Notice
  offsets: `day_start`, `night_start`, `feed_notice_s` and `sleep_notice_s`
  join `day_reset_at` and `caregiving` on `household`. A Home Assistant
  automation that wants to be quieter at night had no way to know when this
  Household's night is — `day_reset_at` is an instant, and the Night Period's
  end is an hour that has to hold for tomorrow too — and a family that had
  already said how much warning is useful was being asked to say it a second
  time in Home Assistant. `night_start` is the Night **in force**, so a Night
  Start equal to the Day Start arrives as `null` exactly as `nightPeriodOf`
  reads it, and a Hub never sees a boundary the folds above it are ignoring.

  Still no reminder crosses this wire, and none ever will: these are the
  numbers, not the notices (ADR-0036). All four are settings, so the cursor
  already carries them and the ETag is unchanged.

## [1.27.0] - 2026-09-10

### Changed

- The sticky header reads as four short lines per column instead of a hero
  block. The state word and its figure now share one line — `asleep: 5m`,
  `since last feed: 22m` — with the step between them made of weight and ink
  rather than size, and the due line below sits at the same size. Two hero
  figures cost the header two full lines each, and the header is the thing the
  timeline scrolls under; at 360px this also stops `since last feed: 22m` and
  `due -3h05 at 22:48` from wrapping, which is what made the old header grow a
  line whenever a feed was due. The nappy line is untouched.
- The header's column titles are the plain nouns the rest of the app uses —
  **Sleep** and **Feed**, the same words the log button offers, rather than
  *Sleeping* and *Feeding*. The column is named for what it reports; the state
  it is in is the word on the line below it.

## [1.26.1] - 2026-09-10

### Fixed

- A bottle feed reaches its Save button without scrolling. Pico hangs a 1rem
  margin under every button, and inside the sheet's segmented controls and its
  preset grid — which draw their own frames and set their own gaps — that was
  64px of dead air, enough on a phone-sized screen to push Cancel and Save below
  the fold on the fullest sheet there is: a bottle, logged while a feed is
  already running, where an extra line says the running one is about to end. The
  dead margin is gone, the mode and contents switches are a size smaller, and
  the sheet may claim 90% of a small screen rather than 88% — the cap only ever
  bit there, and what it cost was the Save button.

## [1.26.0] - 2026-09-10

### Added

- A sign-in link, minted from Settings (ADR-0037). Anybody may mint one for
  themselves — it is *add my tablet* as much as it is *my phone is gone* — and a
  parent may mint one for anybody, which reached only self-hosters while the
  only way to do it was the container's terminal. Claiming it never signs
  anything else out: devices that person is already signed in on stay signed in.
  An unclaimed one sits beside the pending invites, named for the person it
  signs in, revocable by any parent — and removing that person burns it, so
  there is no door left open that removal did not close. One hour, everywhere,
  the terminal included: fifteen minutes was priced for somebody standing at a
  terminal, not for a link travelling over WhatsApp to somebody fumbling with a
  new phone.

- A Member is marked as a person's or a Hub's, from a stored fact rather than
  from a guess (ADR-0038). A Parent states it on the Invite — *this one is for a
  Hub* — which locks the role to Caregiver at mint time; the claim stamps it
  onto the Member, and it travels with the member data exactly as the role does,
  so every screen can say which rows are panels. It is the server's to write and
  nobody else's: no revision may carry it, there is no toggle and no history, a
  mis-marked Member is fixed by Remove and re-invite, and a Hub can never be
  promoted to Parent. `babylog members` prints it on the status line.

- The Lapsed gate, named and in place ahead of the hosting it belongs to
  (ADR-0022). One seam answers whether a Household's hosting is paused —
  nothing sets it yet — and the Hub's read and both claim paths ask it: the
  read before it compares ETags, so a Lapsed Household cannot even learn that
  nothing changed, and a claim before the link is spent, so a one-shot link is
  never burnt on a Household that would then refuse everything. It gates every
  claim, not only a Hub's, and the claim page says hosting is paused rather
  than that the link is broken.

- `GET /api/hub/state` — the one read a Hub makes (ADR-0034). It ships no rows:
  it runs the app's own header and stats folds server-side and answers with
  instants, three flags and six daily totals per Baby, addressed to a screen on
  a wall that holds no replica of its own. Conditional from the first commit,
  on a strong ETag of the cursor, the day key and whether the Night has begun —
  so a quiet night costs a cursor lookup and never a fold, and the wall still
  moves on at the Day Start and at the Night Start, when today's numbers change
  with no revision behind them. Nothing in the app calls it.

- The README points at the Home Assistant integration once, at its
  compatibility table — which release of the panel needs which server.

- Looking at a claim link says which release the server is, the same way every
  other answer from the API does. A wall panel has to know before it spends the
  link: a one-shot link burnt on a server too old for the panel is a link
  somebody has to mint again, and the panel could not have said so any earlier.

- The Hub's read names the three sessions running right now — the sleep, the
  feed and the stretch on her tummy — so a wall panel can end one somebody
  started on a phone. Three buttons on that panel write an end time, an end
  time is a field on the thing it ends, and until now the panel had nothing to
  put its finger on: it could only stop what it had started itself, and *she's
  awake* is the button a passing parent presses most. Nothing that has finished
  is named, so the read still answers how today is going and nothing else.

### Fixed

- **`LICENSE` carries the licence.** It held a maintainer's note where the
  verbatim GNU AGPL-3.0 text belongs, written on a machine with no copy of it
  and no way to fetch one. AGPL §14 asks that a copy of the License be conveyed
  with the program, and the Home Assistant integration's first release is the
  moment that stops being hypothetical — so both repos now carry the FSF text,
  byte-identical, below the header each already had.

- **Removing somebody now clears their phone, as it always said it would.**
  Removal does two things — it marks the Member and it kills every token they
  hold — and the session lookup asked about the token first, so the *removed*
  answer was unreachable by the only path that produces it. Every removed device
  heard *signed out* instead, and *signed out* deliberately never wipes local
  data: the household's whole log stayed on the phone of somebody who had just
  been removed from it. A Home Assistant panel got a dead end on top, opening
  the re-auth dialog that asks for a sign-in link when removal has already burnt
  those. Removal is asked before revocation now. Phones already removed clear
  themselves the next time they reach the server.

- The Home Assistant dev instance keeps its recorder database inside the
  container. On the bind-mounted `/config` SQLite declared itself corrupt every
  three seconds and left a renamed copy behind, which took `history`, `logbook`
  and `energy` down with it. The mocked template entities that stood in for the
  integration before it existed are gone from the dev `configuration.yaml`: the
  real one is here, and they were holding the entity ids it wants.

- Settings says which rows are Hubs. A member row reads
  `Home Assistant · Hub · caregiver`, in the same suffix grammar it already
  used; the role toggle is gone from those rows, because the server refuses the
  promotion and the screen must not offer what will be refused; and removing one
  asks a different question — it unplugs the panel, which stops reading and
  writing at once, and everything it logged stays with its name on it. The
  invite form carries *this is for a Hub*, which locks the role to caregiver in
  front of you. Hub stays *Hub* in English, German and Romanian alike.

- One VAPID keypair in about 256 was minted with a short private scalar, because
  the generator strips its leading zero bytes. Such a key is not a P-256 key:
  the deployment would discard it on the next boot and mint a fresh application
  server key, and every phone already subscribed to the Bottle Chime would be a
  stranger to it. The scalar is padded to its full width where it is made.

- A new feeding ends the Feed that was still running, whoever logged it. The
  rule lived in the feed sheet, so it held for one writer only: two phones that
  each started a Feed while offline left both running, and the day's numbers
  read as though she had eaten twice at once. The server now holds it, in the
  same transaction as the rest of a push — both rows survive with their
  millilitres, each earlier Feed carries the end it in fact had, and the sheet
  still says *ends the running feed at 14:05* before saving.

## [1.25.0] - 2026-09-09

### Changed

- An entry's History shows the values a correction changed, not only the field
  it changed: each one reads `120 ml → 150 ml` under the line that names it, so
  a disputed amount can be read back without guessing. A correction that touched
  several fields at once labels each of them, an emptied field says *not set*,
  and a tick taken away reads *Yes → No* rather than disappearing.

## [1.24.0] - 2026-09-09

### Changed

- Stats counts Naps less than 30 minutes apart as one nap. She stirs, somebody
  stops the timer, and she is back down ten minutes later — two rows, one nap.
  The longest stretch is now the whole nap rather than its longest half; only
  the minutes she slept are summed, so the day's total is unchanged.

## [1.23.0] - 2026-09-08

### Added

- Birth weight and birth length, on the Baby in settings beside her birth date.
  What they write is an ordinary measurement dated the day she was born — the
  same fact a check-up records — so the growth curves start at birth. Both are
  optional, and a birth date somebody corrects takes the measurement with it.

### Changed

- The growth curve reads as a curve on the handful of points a real Baby has:
  the interior tangents are weighted by the gaps either side, so unevenly
  spaced check-ups no longer put a kink at every point, and the two ends carry
  a parabolic tangent, so a series leaves birth on a bend rather than on a
  straight run-in. Still monotone — it cannot invent a dip between two rising
  measurements. Two measurements are still drawn as the straight line they are.

## [1.22.0] - 2026-09-08

### Added

- Weight and height are trend cards of their own: a smooth line over her whole
  life rather than seven bars, because a Baby is weighed at a check-up and a
  rolling week of measurements is one column and six gaps. The curve is
  monotone, so it can never dip between two rising measurements.
- A month view on the stats grid — four whole weeks, so stepping it keeps every
  weekday in the same column.

### Changed

- Night Sleep and Naps are drawn in two colours, on the grid and on the Sleep
  card, and the card states both figures: the same eleven hours as one night
  and as six naps are not the same day. Both are named in words beside the
  colours, and in every column's hidden list.
- Trends is the first tab and the one the stats screen opens on. *Is this
  getting better* is the question somebody arrives with.
- The Day view is gone. What one day held is the timeline's question, answered
  better on the home screen; the grid's own job starts at seven columns.
- Measurements are off the day grid. A weight is a fact about a Baby and not
  about a time of day, so a disc at 14:20 on a Tuesday said nothing — it has a
  card in Trends instead.

### Fixed

- Turning off every legend chip on the grid drew every type again instead of
  none.

## [1.21.0] - 2026-09-06

### Changed

- The Feeds card states its average in millilitres beside today's intake. How
  many times she fed on an average day is not a fact anybody acts on.
- The Sleep card's night-and-nap line is a daily average rather than a
  seven-day total that read like one night.

## [1.20.1] - 2026-09-06

### Changed

- The trend charts are twice as tall, so a day's shape is readable rather than
  guessed at.

## [1.20.0] - 2026-09-06

### Changed

- The Feeds bars on the Trends tab draw what she drank that day rather than how
  often she fed, once a bottle exists in the window; a breastfed week still
  counts rounds.
- A day with nothing on it draws no bar at all on the trend cards — the stub
  that kept small days visible no longer makes an empty day look like a day.
- Claude Code's machine-local settings are ignored by Git.

## [1.19.2] - 2026-09-05

### Fixed

- The Caregiving switch no longer silences the Parents. Switching it off says
  *nobody is looking after her*, which is a statement about who is standing
  in — so the Caregivers' phones go quiet (Feed and Sleep Notices, the bottle
  push and the in-app Bottle Chime alike) and a Parent keeps every reminder
  she has switched on. A Hub is a Caregiver, so a wall panel goes quiet with
  the rest of the cover (ADR-0041).

## [1.19.1] - 2026-08-29

### Fixed

- The Night Period no longer moves a Feed's due instant to the Day Start
  before the night has begun: an afternoon feed whose interval reaches past
  the stated hour keeps its due as stated — the bedtime feed is still to
  come — and only from that hour on does the header predict the morning. The
  Feed Notice now also gives its head start for the bedtime feed instead of
  staying silent until dawn (ADR-0040).

## [1.19.0] - 2026-08-28

### Added

- This changelog.
- A Caregiving switch in Settings: switching it off pauses every reminder for
  the whole Household — the Feed and Sleep Notices, the bottle push, and the
  in-app Bottle Chime — without touching what any of them is set to, so
  switching it back on restores the routine as it was.
- The quick-log fan curves around its button, and a fan row is a form rather
  than a new entry type (ADR-0035).

### Documentation

- Groundwork for the Home Assistant wall-panel integration: the decisions are
  recorded (ADR-0034 through ADR-0039 — a Hub is a Device, the deployment
  never wakes it, a Rescue Link is minted from Settings, the integration gates
  on the server release), a Home Assistant instance stands beside the dev
  environment, and the wire contract and action surface are specified. The
  integration itself ships separately.

## [1.18.0] - 2026-08-26

### Changed

- A Sleep that reaches into the Night is a Night Sleep, and a bedtime that
  collapses is no longer counted as a Nap (ADR-0033).

## [1.17.0] - 2026-08-25

### Added

- A Household can state when its night begins: a Feed that would fall due
  inside the Night Period comes due at the Day Start instead (ADR-0032).

## [1.16.0] - 2026-08-25

### Changed

- The due line names the clock face it lands on, and the *next due* column
  carries the marker.

## [1.15.0] - 2026-08-23

### Added

- A Feed due and a Wake Window up wake the phone too, at the offset the
  Household states (ADR-0031) — push reminders beyond the Bottle Chime.

## Earlier releases

Releases v1.0.0 through v1.14.0 predate this file; their history lives in the
git log, one tag per release.
