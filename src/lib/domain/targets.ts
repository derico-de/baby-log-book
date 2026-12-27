/* Schedules. ADR-0006, spec §6.5 and §8.4.

   A schedule in v1 is one number per activity per Baby and no machinery: a
   Target is stated, never learned, and nothing is ever materialised. Every
   due figure below is a display-time fold.

   The due-instant computation lives HERE, in one function that the sticky
   header calls — so the v2 notifier calls the same function rather than
   reimplementing it, which is the whole reason push notifications need no
   schema change (spec §2). */

import {
	addDays,
	dayBucketOf,
	dayStartInstant,
	ageInMonths,
	pastNight,
	withinLastDay,
	withinNight,
	wallTimeAtOrBefore,
	MS,
	type NightPeriod
} from './time';
import type { Activity, Entry, Household, NappyPayload, PendingRevision, Target } from './types';
import { isFeed, isHour } from './entries';
import { classifySleep } from './sleep';
import { feedRoundTotals } from './stats';

/** The age table (spec §6.5) — seeds only, never re-applied. After twelve
    months solids take over and a feed target stops meaning anything. */
const FEED_BANDS: Array<{ untilMonths: number; seconds: number }> = [
	{ untilMonths: 3, seconds: 3 * 3600 },
	{ untilMonths: 6, seconds: 3.5 * 3600 },
	{ untilMonths: 12, seconds: 4 * 3600 }
];

/** The Bottle Life has no age table: how long the milk in a bottle stays good
    does not depend on how old she is. One band, so `typicalFor` and
    `seedTargets` need no special case, and the value is the household's to
    change (ADR-0016). */
const BOTTLE_BANDS: Array<{ untilMonths: number; seconds: number }> = [
	{ untilMonths: Infinity, seconds: 3600 }
];

/** The Nap Length has no age table either: how long one nap runs varies more
    between two naps of the same day than between two ages, so a table would
    claim a precision it does not have. One band, an hour and a half, and the
    value is the Household's to change (ADR-0046). */
const NAP_BANDS: Array<{ untilMonths: number; seconds: number }> = [
	{ untilMonths: Infinity, seconds: 90 * 60 }
];

const SLEEP_BANDS: Array<{ untilMonths: number; seconds: number }> = [
	{ untilMonths: 1, seconds: 45 * 60 },
	{ untilMonths: 3, seconds: 75 * 60 },
	{ untilMonths: 6, seconds: 2 * 3600 },
	{ untilMonths: 9, seconds: 2.5 * 3600 },
	{ untilMonths: 12, seconds: 3 * 3600 },
	{ untilMonths: 18, seconds: 4 * 3600 },
	{ untilMonths: Infinity, seconds: 5 * 3600 }
];

/** The current band's typical value, rendered as a static hint beside the
    field in Schedule settings. No state, no dismissal flag to sync, and never
    on the home screen. */
export function typicalFor(activity: Activity, ageMonths: number): number | null {
	const bands =
		activity === 'feed'
			? FEED_BANDS
			: activity === 'bottle'
				? BOTTLE_BANDS
				: activity === 'nap'
					? NAP_BANDS
					: SLEEP_BANDS;
	for (const band of bands) if (ageMonths < band.untilMonths) return band.seconds;
	return null;
}

export const ANCHOR_FOR: Record<Activity, Target['anchor']> = {
	feed: 'feed_start',
	sleep: 'sleep_end',
	bottle: 'bottle_start',
	nap: 'sleep_start'
};

export const ACTIVITIES = ['feed', 'sleep', 'bottle', 'nap'] as const;

/** Seeded once at Baby creation, never re-derived and never averaged from the
    log (ADR-0006). */
export function seedTargets(birthDate: string, at: number, zone: string): Array<Omit<Target, 'id' | 'household_id' | 'baby_id' | 'deleted_at'>> {
	const months = ageInMonths(birthDate, at, zone);
	const seeds: Array<Omit<Target, 'id' | 'household_id' | 'baby_id' | 'deleted_at'>> = [];
	for (const activity of ACTIVITIES) {
		const seconds = typicalFor(activity, months);
		if (seconds == null) continue;
		seeds.push({ activity, duration_s: seconds, anchor: ANCHOR_FOR[activity] });
	}
	return seeds;
}

/** THE due-instant computation. A Target is a duration plus an anchor, which
    is enough to compute a due instant — and because Targets sync as
    revisions, every Device computes the *same* instant without coordinating. */
export function dueInstant(target: Target, anchorAt: number): number {
	return anchorAt + target.duration_s * 1000;
}

/** A stated Night Start, read from anywhere: a Revision field, a form input, a
    column. Anything that is not an hour is `null` — *this Household keeps no
    Night Period* — which is the quiet side, and the side an older or newer
    client should land on (ADR-0032). */
export function nightStartValue(value: unknown): string | null {
	return isHour(value) ? (value as string) : null;
}

/** The Night Period a Household keeps, or null.

    Built here and nowhere else, because the pair is not two settings: the
    Household states when the Night *begins*, and it ends at the Day Start —
    the boundary that already settles both ends of the night (ADR-0032). A
    Night that begins at the hour it ends is no Night at all, which is how a
    Household turns it off by hand rather than by clearing a field. */
export function nightPeriodOf(
	household: Pick<Household, 'night_start' | 'day_start'> | null | undefined
): NightPeriod | null {
	const start = household?.night_start;
	if (!start || start === household?.day_start) return null;
	return { start, end: household.day_start };
}

/** Whether the bedtime Feed is still to come — the Feed measured from
    `anchorAt` is not it, and the one due at `dueAt` is.

    The night begins somewhere in the interval, and the Feed nearer that hour
    is the bedtime Feed: fed at 18:35 on three and a half hours with a Night
    stated at 21:00, the due at 22:05 is an hour past the hour and the last
    Feed is two and a half before it — she is fed once more before anybody
    sleeps. Fed at 20:45, the last Feed *was* the bedtime one and the due at
    00:15 is the morning's (ADR-0043). A Feed logged after the night began is
    always past the hour, so it is never ahead of itself. */
function bedtimeFeedAhead(anchorAt: number, dueAt: number, night: NightPeriod, zone: string): boolean {
	const began = wallTimeAtOrBefore(night.start, dueAt, zone);
	return began != null && began - anchorAt > dueAt - began;
}

/** The due instant of a **Feed**, which is the one Target the Night Period
    moves: a Feed that would come due at 01:00 comes due at the Day Start
    instead, because nobody has stated an interval they mean to keep to at 1am
    (ADR-0032). Only once the night has begun (ADR-0040), and only once the
    bedtime Feed is behind her (ADR-0043): an afternoon Feed whose interval
    reaches an hour past the stated hour still has the bedtime Feed ahead of
    it, whatever the clock says, and the morning is not the answer until that
    Feed is logged.

    Only the Feed. A Wake Window is *how long she is comfortably awake* and
    says nothing about the hour; a Bottle Life is how long milk stays good, and
    milk does not keep longer because it is dark. Both would be a different
    claim, so both keep `dueInstant` unchanged. */
export function feedDueInstant(
	target: Target,
	anchorAt: number,
	night: NightPeriod | null,
	zone: string,
	now: number
): number {
	const due = dueInstant(target, anchorAt);
	if (night && withinNight(due, night, zone) && bedtimeFeedAhead(anchorAt, due, night, zone)) return due;
	return pastNight(due, night, zone, now);
}

const live = (e: Entry) => e.deleted_at == null && e.merged_into == null;

/** The Entry a Target measures from: the previous Feed, the last Sleep, the
    bottle that is still open, or the Sleep she is in. Four anchors, because
    "she sleeps every 3h" is not a Wake Window — how long she stays comfortably
    awake is a different anchor, and getting it wrong would have made the
    sleep number useless.

    The Entry rather than only its instant, because a Notice has to be said
    once per anchor and the anchor's id is the only key that survives a server
    restart (ADR-0031). */
export function anchorEntry(target: Pick<Target, 'anchor'>, entries: Entry[]): Entry | null {
	if (target.anchor === 'bottle_start') {
		/* The bottle still open, not the last one poured. A bottle that has been
		   stopped is a bottle nobody is going to offer again, so it has no life
		   left to count; two open at once is a Combined Feed, and the older of
		   them is the one running out first. */
		let earliest: Entry | null = null;
		for (const e of entries) {
			if (!live(e) || e.type !== 'bottle_feed' || e.ended_at != null) continue;
			if (earliest == null || e.occurred_at < earliest.occurred_at) earliest = e;
		}
		return earliest;
	}
	if (target.anchor === 'feed_start') {
		let latest: Entry | null = null;
		for (const e of entries) {
			if (!live(e) || !isFeed(e.type)) continue;
			if (latest == null || e.occurred_at > latest.occurred_at) latest = e;
		}
		return latest;
	}
	if (target.anchor === 'sleep_start') {
		/* The Sleep she is in, not the last one she had. Two open at once is a
		   Session Merge waiting to happen (spec §5.3), and until it does the
		   earlier start is the one the header already reads as running. */
		let earliest: Entry | null = null;
		for (const e of entries) {
			if (!live(e) || e.type !== 'sleep' || e.ended_at != null) continue;
			if (earliest == null || e.occurred_at < earliest.occurred_at) earliest = e;
		}
		return earliest;
	}
	let latest: Entry | null = null;
	for (const e of entries) {
		if (!live(e) || e.type !== 'sleep' || e.ended_at == null) continue;
		if (latest == null || e.ended_at > latest.ended_at!) latest = e;
	}
	return latest;
}

/** The instant that anchor sits at — the Wake Window is measured from a
    Sleep's end, and everything else from its Entry's start. */
export function anchorInstant(target: Pick<Target, 'anchor'>, entries: Entry[]): number | null {
	const entry = anchorEntry(target, entries);
	if (!entry) return null;
	return target.anchor === 'sleep_end' ? entry.ended_at : entry.occurred_at;
}

/** The Bottle Life a Household has stated, or the seeded hour if this Baby
    predates the field. Synthetic, never written: a Target that only exists
    because nobody has changed it is still a display-time fold (ADR-0006). */
export function bottleTargetOf(targets: Target[], babyId: string): Target {
	const stored = targets.find((t) => t.activity === 'bottle' && t.deleted_at == null);
	if (stored) return stored;
	return {
		id: '',
		household_id: '',
		baby_id: babyId,
		activity: 'bottle',
		duration_s: typicalFor('bottle', 0) ?? 3600,
		anchor: 'bottle_start',
		deleted_at: null
	};
}

/** The Nap Length a Household has stated, or the seeded hour and a half if
    this Baby predates the field. Synthetic and never written, exactly as the
    Bottle Life's is (ADR-0016, ADR-0046). */
export function napTargetOf(targets: Target[], babyId: string): Target {
	const stored = targets.find((t) => t.activity === 'nap' && t.deleted_at == null);
	if (stored) return stored;
	return {
		id: '',
		household_id: '',
		baby_id: babyId,
		activity: 'nap',
		duration_s: typicalFor('nap', 0) ?? 90 * 60,
		anchor: 'sleep_start',
		deleted_at: null
	};
}

export interface BottleLife {
	startedAt: number;
	dueAt: number;
	/** Clamped at zero, so the countdown never reads as a negative number. */
	remainingMs: number;
	past: boolean;
	pastMs: number | null;
}

/** The countdown on one started bottle, computed for the row that shows it.

    Per row rather than per Baby, because a Combined Feed can have two bottles
    open at once and a single figure could not say which one it meant.

    Null once the Feed has an end: the app counts the life of a bottle someone
    might still offer, and a stopped Feed is not that. It counts from the
    Feed's start, which is the only instant the model has — a bottle poured
    earlier, or one that came back out of the fridge, reads *younger* here than
    the milk really is (ADR-0016). */
export function bottleLife(entry: Entry, target: Target, now: number): BottleLife | null {
	if (entry.type !== 'bottle_feed' || entry.ended_at != null || !live(entry)) return null;
	if (target.duration_s <= 0) return null;
	const dueAt = dueInstant(target, entry.occurred_at);
	const remaining = dueAt - now;
	return {
		startedAt: entry.occurred_at,
		dueAt,
		remainingMs: Math.max(0, remaining),
		past: remaining < 0,
		pastMs: remaining < 0 ? -remaining : null
	};
}

/** How long before a bottle's Life runs out the Bottle Chime sounds. Fixed,
    and deliberately not a fourth Target: it is not an interval anyone is
    keeping to — it is how much warning is useful, and ten minutes is enough to
    offer the rest of a bottle before its Life is up (ADR-0029).

    Clamped to half the Life below, so a Household that has typed a short
    number still gets a chime that means *nearly out* rather than one that
    sounds as the feed starts. */
export const BOTTLE_CHIME_LEAD_MS = 10 * 60_000;

/** The open bottles now inside their last stretch — the ids the Bottle Chime
    sounds for, once each.

    It says nothing about how long a bottle has left beyond *this one is nearly
    out*: the row already prints the countdown, and this exists so a Member who
    put the bottle down is reminded to offer the rest while there is still time
    (ADR-0029). Past bottles are excluded — their Feed is over, and the server
    has already ended it (ADR-0017).

    Every Baby in the Household, not just the one the timeline is showing: the
    bottle that is running out is running out whichever name is at the top of
    the screen. */
export function bottlesNearingEnd(
	entries: Entry[],
	targets: Target[],
	now: number,
	leadMs: number = BOTTLE_CHIME_LEAD_MS
): string[] {
	const ids: string[] = [];
	for (const e of entries) {
		if (e.type !== 'bottle_feed' || e.ended_at != null || !live(e)) continue;
		const target = bottleTargetOf(
			targets.filter((t) => t.baby_id === e.baby_id),
			e.baby_id
		);
		if (target.duration_s <= 0) continue;
		const lead = Math.min(leadMs, (target.duration_s * 1000) / 2);
		const remaining = dueInstant(target, e.occurred_at) - now;
		if (remaining > 0 && remaining <= lead) ids.push(e.id);
	}
	return ids;
}

export interface PastBottle {
	entry_id: string;
	/** The bottle's due instant — the Feed ends when the bottle did, not when
	    the server noticed. */
	ended_at: number;
}

/** Which open bottles have outlived their Bottle Life (ADR-0017).

    A bottle past its stated duration is a bottle nobody is going to offer
    again, so the Feed it belongs to has ended — at the due instant, the one
    moment every Device computes identically from the synced Target. Bottles
    only: a running breast feed has nothing that goes off. */
export function planPastBottles(sessions: Entry[], targets: Target[], now: number): PastBottle[] {
	const plans: PastBottle[] = [];
	for (const e of sessions) {
		if (e.type !== 'bottle_feed' || e.ended_at != null || !live(e)) continue;
		const target = bottleTargetOf(targets, e.baby_id);
		if (target.duration_s <= 0) continue;
		const dueAt = dueInstant(target, e.occurred_at);
		if (dueAt <= now) plans.push({ entry_id: e.id, ended_at: dueAt });
	}
	return plans;
}

/** The revision a past bottle appends. App-attributed like a Session Merge
    (`author_id` null): no person pressed stop, and the history should say so
    honestly. It stops the Feed at a fact — the due instant of a Target a
    Member typed — never at a guess. */
export function pastBottleRevision(
	plan: PastBottle,
	ctx: { household_id: string; at: number; device_id: string; id: string }
): PendingRevision {
	return {
		id: ctx.id,
		household_id: ctx.household_id,
		kind: 'entry',
		entity_id: plan.entry_id,
		fields: { ended_at: plan.ended_at },
		merge_at: ctx.at,
		device_id: ctx.device_id,
		author_id: null
	};
}

export interface FeedHeader {
	/** The running Feed, if there is one — a breast timer or a still-open
	    bottle, the Live Session everyone's Device can see. With two open at
	    once (a Combined Feed across Devices), the latest started is the one
	    being fed right now. */
	running: Entry | null;
	lastAt: number | null;
	elapsedMs: number | null;
	/** True past a day: the figure has stopped being a number anyone reads, so
	    the header prints the absolute time instead. */
	absolute: boolean;
	dueAt: number | null;
	remainingMs: number | null;
	overdue: boolean;
	overdueMs: number | null;
	/** How much of the interval to `dueAt` has run, 0..1 — the header's bar.
	    Pinned at 1 once overdue; null without a due instant. */
	progress: number | null;
}

export interface SleepHeader {
	/** The running Sleep, if there is one — the Live Session everyone's Device
	    can see. */
	running: Entry | null;
	/** What the running Sleep is read as, against `now` — a Nap, measured
	    against the Nap Length, or a Night Sleep, measured against the Day
	    Start (ADR-0046). Null while she is awake. */
	kind: 'nap' | 'night' | null;
	asleepMs: number | null;
	/** Awake time is "time not covered by a Sleep", so a Sleep Feed does not
	    make her awake (spec §8.5). Null while a Sleep runs: the Wake Window is
	    simply not shown when it cannot apply. */
	awakeMs: number | null;
	/** The instant the column's bar fills toward: the end of the Wake Window
	    while she is awake, and the end of what the running Sleep is allowed
	    while she sleeps — the Nap Length from the instant she went down, or
	    the Day Start that closes a Night Sleep. */
	dueAt: number | null;
	remainingMs: number | null;
	overdue: boolean;
	overdueMs: number | null;
	/** How much of the interval to `dueAt` has run, 0..1 — see
	    `FeedHeader.progress`. */
	progress: number | null;
}

export interface HeaderState {
	feed: FeedHeader;
	sleep: SleepHeader;
	/** What she has taken in today. `volumeMl` is null when no bottle today
	    states an Intake, which is every day of a breastfed Baby. Feeds are
	    rounds, as on the stats card. */
	intake: { volumeMl: number | null; feeds: number; meals: number };
	/** Counts are today's; `lastPoopAt` looks past the Day Start, because "she
	    hasn't pooped since yesterday" is exactly the fact it exists to state. */
	nappies: { pee: number; poop: number; lastPoopAt: number | null };
}

export interface HeaderInput {
	entries: Entry[];
	targets: Target[];
	now: number;
	dayStart: string;
	zone: string;
	/** The Household's Night Period, or null when it keeps none. Passed rather
	    than derived so the header reads the same setting the notifier does. */
	night: NightPeriod | null;
	/** Required, and not defaulted: multi-baby is in the data model from day
	    one, and a header that guessed which Baby it was about would report a
	    sibling's Feed as this one's. */
	babyId: string;
}

function targetFor(targets: Target[], activity: Activity): Target | null {
	return targets.find((t) => t.activity === activity && t.deleted_at == null) ?? null;
}

/** The share of the interval from `anchorAt` to `dueAt` that has run at `now`,
    clamped to 0..1: once the instant has passed the bar is full and stays
    full — overdue is reported by the figure, not by a bar growing past its
    track. */
function progressOf(anchorAt: number, dueAt: number, now: number): number {
	const span = dueAt - anchorAt;
	if (span <= 0) return 1;
	return Math.min(1, Math.max(0, (now - anchorAt) / span));
}

/** The Day Start that closes the day a Sleep began in — the morning end of
    the night the Household keeps (ADR-0032), and the instant a running Night
    Sleep's bar fills toward (ADR-0046). */
function morningAfter(start: number, dayStart: string, zone: string): number {
	return dayStartInstant(addDays(dayBucketOf(start, dayStart, zone), 1), dayStart, zone);
}

/** Everything the sticky header prints, computed from the replica on every
    paint. Nothing here is stored and nothing here is written. */
export function headerState(input: HeaderInput): HeaderState {
	const { now, dayStart, zone, night, babyId } = input;
	const mine = input.entries.filter((e) => live(e) && e.baby_id === babyId);

	const feedTarget = targetFor(input.targets, 'feed');
	const sleepTarget = targetFor(input.targets, 'sleep');

	/* --- feeds: anchored by their start, always counting ----------------- */
	const lastFeedAt = anchorInstant({ anchor: 'feed_start' } as Target, mine);
	const runningFeed =
		mine
			.filter((e) => isFeed(e.type) && e.ended_at == null)
			.sort((a, b) => b.occurred_at - a.occurred_at)[0] ?? null;
	const feed: FeedHeader = {
		running: runningFeed,
		lastAt: lastFeedAt,
		elapsedMs: lastFeedAt == null ? null : now - lastFeedAt,
		absolute: lastFeedAt != null && !withinLastDay(lastFeedAt, now),
		dueAt: null,
		remainingMs: null,
		overdue: false,
		overdueMs: null,
		progress: null
	};
	if (lastFeedAt != null && feedTarget) {
		feed.dueAt = feedDueInstant(feedTarget, lastFeedAt, night, zone, now);
		const remaining = feed.dueAt - now;
		feed.remainingMs = Math.max(0, remaining);
		feed.overdue = remaining < 0;
		feed.overdueMs = remaining < 0 ? -remaining : null;
		feed.progress = progressOf(lastFeedAt, feed.dueAt, now);
	}

	/* --- sleep: defined by its end -------------------------------------- */
	const running =
		mine
			.filter((e) => e.type === 'sleep' && e.ended_at == null)
			.sort((a, b) => a.occurred_at - b.occurred_at)[0] ?? null;

	const sleep: SleepHeader = {
		running,
		kind: null,
		asleepMs: running ? now - running.occurred_at : null,
		awakeMs: null,
		dueAt: null,
		remainingMs: null,
		overdue: false,
		overdueMs: null,
		progress: null
	};
	if (running) {
		/* While she sleeps the bar fills toward the end of what this Sleep is
		   allowed: the Nap Length from the instant she went down, or, once the
		   Sleep has reached the night, the Day Start that closes it — the night
		   the Household already keeps, read once more (ADR-0046). Classified
		   against `now`, so a bedtime's bar turns from the one to the other as
		   the evening reaches the stated hour (ADR-0033). The Nap Length is
		   synthesised when unstated, so this is never unknown for lack of a
		   Target. */
		sleep.kind = classifySleep(running, { dayStart, zone, night }, now);
		sleep.dueAt =
			sleep.kind === 'night'
				? morningAfter(running.occurred_at, dayStart, zone)
				: dueInstant(napTargetOf(input.targets, babyId), running.occurred_at);
		const remaining = sleep.dueAt - now;
		sleep.remainingMs = Math.max(0, remaining);
		sleep.overdue = remaining < 0;
		sleep.overdueMs = remaining < 0 ? -remaining : null;
		sleep.progress = progressOf(running.occurred_at, sleep.dueAt, now);
	} else {
		const lastSleepEnd = anchorInstant({ anchor: 'sleep_end' } as Target, mine);
		if (lastSleepEnd != null) {
			sleep.awakeMs = now - lastSleepEnd;
			if (sleepTarget) {
				sleep.dueAt = dueInstant(sleepTarget, lastSleepEnd);
				const remaining = sleep.dueAt - now;
				sleep.remainingMs = Math.max(0, remaining);
				sleep.overdue = remaining < 0;
				sleep.overdueMs = remaining < 0 ? -remaining : null;
				sleep.progress = progressOf(lastSleepEnd, sleep.dueAt, now);
			}
		}
	}

	/* --- intake: today's so far, and deliberately no target -------------- */
	const today = dayBucketOf(now, dayStart, zone);
	/* One day of lead-in is enough to find the round a feed after the Day Start
	   joined, and spares the header the whole log on every tick. */
	const from = dayStartInstant(today, dayStart, zone) - MS.day;
	const recent = mine.filter((e) => e.occurred_at >= from);
	const intake: HeaderState['intake'] = { volumeMl: null, feeds: 0, meals: 0 };
	for (const round of feedRoundTotals(recent, dayStart, zone)) {
		if (round.key !== today) continue;
		intake.feeds += 1;
		if (round.volumeMl != null) intake.volumeMl = (intake.volumeMl ?? 0) + round.volumeMl;
	}
	for (const e of recent) {
		if (e.type === 'meal' && dayBucketOf(e.occurred_at, dayStart, zone) === today) intake.meals += 1;
	}

	/* --- nappies: counted, and deliberately no target -------------------- */
	let pee = 0;
	let poop = 0;
	let lastPoopAt: number | null = null;
	for (const e of mine) {
		if (e.type !== 'nappy') continue;
		const p = e.payload as NappyPayload;
		if (p.poop && (lastPoopAt == null || e.occurred_at > lastPoopAt)) lastPoopAt = e.occurred_at;
		if (dayBucketOf(e.occurred_at, dayStart, zone) !== today) continue;
		if (p.pee) pee += 1;
		if (p.poop) poop += 1;
	}

	return { feed, sleep, intake, nappies: { pee, poop, lastPoopAt } };
}

export { MS };
