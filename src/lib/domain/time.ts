/* Time. ADR-0010, spec §7.

   The invariant this file exists to hold:

     Anything used for ordering, merging, the cursor or a duration is an
     instant. Local wall time is a display-time projection and never enters a
     comparison.

   So every function here takes instants and a zone id, and the only functions
   that produce wall-clock values are the ones a renderer calls. There is no
   date library: `Intl.DateTimeFormat` already knows the IANA database, and
   what it does not give us — the instant of a nominal wall time in a zone — is
   forty lines and two DST rules. */

export interface WallParts {
	y: number;
	m: number;
	d: number;
	h: number;
	mi: number;
	s: number;
}

const DAY = 86_400_000;
const MINUTE = 60_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
	let f = formatters.get(zone);
	if (!f) {
		f = new Intl.DateTimeFormat('en-US', {
			timeZone: zone,
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		});
		formatters.set(zone, f);
	}
	return f;
}

/** Projects an instant through a zone. This is the lens, and its output may
    never be compared with another projection. */
export function wallPartsOf(instant: number, zone: string): WallParts {
	const parts = formatter(zone).formatToParts(new Date(instant));
	const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
	return {
		y: get('year'),
		m: get('month'),
		d: get('day'),
		h: get('hour'),
		mi: get('minute'),
		s: get('second')
	};
}

/** Minutes east of UTC at this instant in this zone. Derived every time,
    never stored — a zone id regenerates the offset; an offset never
    regenerates the zone. */
export function offsetMinutes(instant: number, zone: string): number {
	const p = wallPartsOf(instant, zone);
	const asUTC = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
	return Math.round((asUTC - Math.floor(instant / 1000) * 1000) / MINUTE);
}

/** Whether two zones read the same wall time at this instant.

    A zone id names a city, and many cities keep one clock: `Europe/Vienna`
    and `Europe/Berlin` are the same time zone under two names. Anything that
    asks whether a Device or an Entry is "in another zone" means another
    clock, so it compares offsets, never ids. An id this runtime does not
    know counts as another clock, because an older Device can be handed a
    Recording Zone its zone database has not heard of yet. */
export function sameClock(a: string, b: string, instant: number): boolean {
	if (a === b) return true;
	try {
		return offsetMinutes(instant, a) === offsetMinutes(instant, b);
	} catch {
		return false;
	}
}

function matchesWall(instant: number, zone: string, want: Omit<WallParts, 's'>): boolean {
	const p = wallPartsOf(instant, zone);
	return p.y === want.y && p.m === want.m && p.d === want.d && p.h === want.h && p.mi === want.mi;
}

/** The first instant in `(lo, hi]` at which the zone's offset differs from the
    offset at `lo`. Binary search to the minute, which is exact: every
    transition in the IANA database lands on a minute boundary. Runs on two
    days a year and only when a Household's Day Start falls inside the gap. */
function findTransition(lo: number, hi: number, zone: string): number {
	const before = offsetMinutes(lo, zone);
	let low = lo;
	let high = hi;
	while (high - low > MINUTE) {
		const mid = low + Math.floor((high - low) / 2 / MINUTE) * MINUTE;
		if (mid <= low) break;
		if (offsetMinutes(mid, zone) === before) low = mid;
		else high = mid;
	}
	return high;
}

/** The instant at which a nominal wall time occurs in a zone.

    DST, per spec §7.5:
      - skipped (spring forward)  → the instant the clock jumps to
      - repeated (fall back)      → the first occurrence

    Both rules exist so the day boundary stays monotone rather than becoming
    accidental. */
export function wallToInstant(want: Omit<WallParts, 's'>, zone: string): number {
	const asUTC = Date.UTC(want.y, want.m - 1, want.d, want.h, want.mi);
	const before = offsetMinutes(asUTC - DAY, zone);
	const after = offsetMinutes(asUTC + DAY, zone);

	const candidates = before === after ? [asUTC - before * MINUTE] : [asUTC - before * MINUTE, asUTC - after * MINUTE];
	const valid = candidates.filter((c) => matchesWall(c, zone, want));

	if (valid.length > 0) return Math.min(...valid);

	/* No such wall time exists: the clock jumped over it. */
	return findTransition(Math.min(...candidates), Math.max(...candidates), zone);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD`, the shape a day bucket is named by. */
export function dateKey(parts: { y: number; m: number; d: number }): string {
	return `${parts.y}-${pad(parts.m)}-${pad(parts.d)}`;
}

export function parseDateKey(key: string): { y: number; m: number; d: number } {
	const [y, m, d] = key.split('-').map(Number);
	return { y, m, d };
}

/** Calendar arithmetic on a date key. No zone involved: a date is not an
    instant, and walking days must not drift through a DST boundary. */
export function addDays(key: string, days: number): string {
	const { y, m, d } = parseDateKey(key);
	const t = new Date(Date.UTC(y, m - 1, d + days));
	return dateKey({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
}

function hourOf(dayStart: string): { h: number; mi: number } {
	const [h, mi] = dayStart.split(':').map(Number);
	return { h: Number.isFinite(h) ? h : 5, mi: Number.isFinite(mi) ? mi : 0 };
}

/** The instant the day named `key` begins for this Household. */
export function dayStartInstant(key: string, dayStart: string, zone: string): number {
	const { y, m, d } = parseDateKey(key);
	const { h, mi } = hourOf(dayStart);
	return wallToInstant({ y, m, d, h, mi }, zone);
}

/** Which day an instant belongs to. Derived at display time, always — stamping
    a day onto each Entry at write time would freeze history against a setting
    that exists to be a lens (spec §7.1). */
export function dayBucketOf(instant: number, dayStart: string, zone: string): string {
	const p = wallPartsOf(instant, zone);
	const key = dateKey(p);
	return instant < dayStartInstant(key, dayStart, zone) ? addDays(key, -1) : key;
}

/** `HH:MM` from a time input. Null when the value is not a time at all — an
    input can be empty, and a cleared field is not a correction to midnight. */
function hourMinute(value: string): { h: number; mi: number } | null {
	const [h, mi] = value.split(':').map(Number);
	if (!Number.isFinite(h) || !Number.isFinite(mi)) return null;
	return { h, mi };
}

/** Minutes since midnight of an `HH:MM` value, or null when it is not a time.
    The one shape a wall-clock *hour* — as against an instant — can be compared
    in. */
export function minutesOfDay(value: string): number | null {
	const t = hourMinute(value);
	return t == null ? null : t.h * 60 + t.mi;
}

/** The instant a wall time names on a named calendar date.

    A time alone cannot cross midnight, and that is the whole problem it causes:
    at 00:20 a Sleep that started at 22:30 started *yesterday*, and no amount of
    reading the time input tells you so. So a correction says both — the date
    from a date input, the hour from a time input. */
export function instantOnDate(key: string, value: string, zone: string): number | null {
	const t = hourMinute(value);
	if (t == null) return null;
	const { y, m, d } = parseDateKey(key);
	if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
	return wallToInstant({ y, m, d, h: t.h, mi: t.mi }, zone);
}

/** The first instant at or after `from` whose clock reads this wall time.

    What an end time means on a session: she went down at 22:30 and woke at
    06:00, so she woke the next morning. The date is derived rather than asked
    for because there is no second date a session end could plausibly have — and
    deriving it is what stops a cross-midnight Sleep from ending before it
    began. */
export function wallTimeAtOrAfter(value: string, from: number, zone: string): number | null {
	const key = dateKey(wallPartsOf(from, zone));
	for (const k of [key, addDays(key, 1)]) {
		const at = instantOnDate(k, value, zone);
		if (at != null && at >= from) return at;
	}
	return null;
}

/* The same ~5 minutes the skew guard allows (spec §5.2). A Member typing 14:01
   at 14:00, or a phone whose clock runs a little fast, is not asking to file
   the Entry under yesterday. */
const AHEAD_GRACE = 5 * MINUTE;

/** The most recent instant at or before `until` whose clock reads this wall
    time, give or take the grace above.

    What a time means when a Member logs something that has already happened:
    23:45 typed at 00:20 is thirty-five minutes ago, not twenty-three hours
    from now. */
export function wallTimeAtOrBefore(value: string, until: number, zone: string): number | null {
	const key = dateKey(wallPartsOf(until, zone));
	for (const k of [key, addDays(key, -1)]) {
		const at = instantOnDate(k, value, zone);
		if (at != null && at <= until + AHEAD_GRACE) return at;
	}
	return null;
}

/** The instant a new Entry's time names. The date stays behind a chip on the
    add sheets: unstated, the time reads backwards from now; stated, both are
    taken at their word, the way a correction takes them. */
export function loggedAt(value: string, date: string | null, now: number, zone: string): number | null {
	if (date == null || date === '') return wallTimeAtOrBefore(value, now, zone);
	return instantOnDate(date, value, zone);
}

/** Whether two instants name the same minute — the precision a time input
    speaks. A Member states minutes; the clock stamps seconds, so an Entry
    logged straight through carries `Date.now()` to the millisecond. Comparing
    a restated time against a stamped one raw reads every save as a changed
    time, so anything asking *did the Member move this?* asks it here. */
export function sameMinute(a: number | null, b: number | null): boolean {
	if (a == null || b == null) return a === b;
	return Math.floor(a / MINUTE) === Math.floor(b / MINUTE);
}

/** Elapsed real time. The only subtraction of instants in the app, and the
    reason a Sleep across spring-forward is seven hours rather than eight. */
export function elapsed(from: number, to: number): number {
	return to - from;
}

export function splitDuration(ms: number): { hours: number; minutes: number } {
	const total = Math.max(0, Math.floor(ms / MINUTE));
	return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** A Sleep is a Night Sleep when it crosses the Day Start. One boundary
    settles both ends of the night, so a Sleep needs no Night Period to be
    classified — and the Night Period below ends at that same boundary, so
    there is still only one hour to keep in step (spec §7.2, ADR-0032). */
export function crossesDayStart(from: number, to: number, dayStart: string, zone: string): boolean {
	return dayBucketOf(from, dayStart, zone) !== dayBucketOf(to, dayStart, zone);
}

/** Two hours on the clock, read in the Household Zone. The end is the Day
    Start, always — see `nightPeriodOf` in `$domain/targets`, which is the only
    thing that builds one. */
export interface NightPeriod {
	start: string;
	end: string;
}

/** Whether an instant's clock face falls inside the Night.

    Minutes of the day rather than instants, because a Night Period is two
    hours and not two moments: `21:00 → 07:00` wraps midnight, and on the day
    the clocks go back it still means the same two hours. */
export function withinNight(instant: number, night: NightPeriod, zone: string): boolean {
	const start = minutesOfDay(night.start);
	const end = minutesOfDay(night.end);
	if (start == null || end == null || start === end) return false;
	const p = wallPartsOf(instant, zone);
	const at = p.h * 60 + p.mi;
	/* Open at the end: an instant that lands *on* the Day Start is morning. */
	return start < end ? at >= start && at < end : at >= start || at < end;
}

/** Whether a span of time reaches into the Night — the test that makes a
    bedtime a Night Sleep rather than a Nap (ADR-0033).

    Either end inside the Night is enough, and a span that steps over the hour
    the night begins counts too: a Sleep can enter the Night and leave it again
    without either of its own instants reading as night. False for a Household
    that keeps no Night Period, which is what leaves such a Household reading
    exactly as it did. */
export function reachesNight(
	from: number,
	to: number,
	night: NightPeriod | null,
	zone: string
): boolean {
	if (!night) return false;
	if (withinNight(from, night, zone) || withinNight(to, night, zone)) return true;
	const began = wallTimeAtOrBefore(night.start, to, zone);
	return began != null && began > from && began <= to;
}

/** The first instant at or after this one that is not inside the Night — the
    instant itself when the Household keeps no Night Period, when its clock
    face already reads morning, or when the Night it falls in has not begun
    yet at `now`.

    This is the whole of what a Night Period does: it moves an instant, only
    forward, and only once the night has begun. An afternoon Feed whose
    interval reaches past the stated hour still has the bedtime Feed ahead of
    it, and until that hour arrives the interval stands as stated; the moment
    the night begins, a due inside it is the morning's (ADR-0040). Whether
    the bedtime Feed is behind her is the Feed's own question, asked in
    `feedDueInstant` before this is (ADR-0043). Everything that computes a
    due time for a Feed passes through there, so the sticky header and the
    notifier can only ever agree (ADR-0032). */
export function pastNight(instant: number, night: NightPeriod | null, zone: string, now: number): number {
	if (!night || !withinNight(instant, night, zone)) return instant;
	const began = wallTimeAtOrBefore(night.start, instant, zone);
	if (began != null && now < began) return instant;
	return wallTimeAtOrAfter(night.end, instant, zone) ?? instant;
}

/** Past a day, an elapsed figure has stopped being a number anyone reads, and
    the header prints the absolute time instead (spec §8.4). */
export function withinLastDay(instant: number, now: number): boolean {
	return now - instant < DAY;
}

/** Age in whole months, for the Target seed table and the stale-Sleep ceiling.
    Never used to filter Milestone suggestions (spec §3.1). */
export function ageInMonths(birthDate: string, at: number, zone: string): number {
	const b = parseDateKey(birthDate);
	const p = wallPartsOf(at, zone);
	let months = (p.y - b.y) * 12 + (p.m - b.m);
	if (p.d < b.d) months -= 1;
	return Math.max(0, months);
}

export const MS = { minute: MINUTE, hour: 3_600_000, day: DAY };
