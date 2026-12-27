/* Stats — a trend screen and only that. Spec §9.1.

   The home screen already answers *when did she last eat*; the timeline already
   answers *what happened yesterday*. The only question left is *is this getting
   better* — reassurance, not reporting and not handover.

   Eight bars, seven of which count. Today is drawn as an eighth, visibly
   in-progress bar and is excluded from the delta: including a half-finished day
   would tell you every single morning that things are getting worse. One rule
   covers both today and a running Sleep — show the truth so far, keep it out of
   the comparison. The same honesty governs gaps: a day nobody logged anything
   on is excluded from every average and delta, because an untracked day is not
   a day of zeros.

   Computed client-side over the local replica, nothing cached. A year is ~7,300
   entries and under 2 MB, which folds in milliseconds. */

import { addDays, dayBucketOf, MS } from './time';
import type { NightPeriod } from './time';
import { classifySleep } from './sleep';
import type { BottleFeedPayload, Entry, MealPayload, NappyPayload } from './types';
import { isFeed, intakeMl } from './entries';

export const WINDOW_DAYS = 7;

/** Feeds closer together than this are one round of feeding: the breast feed
    and the formula topped up right after are one answer to *has she eaten*,
    not two. Measured from the end of one feed to the start of the next. */
export const FEED_ROUND_GAP_MS = 15 * MS.minute;

/** Naps closer together than this are one nap: the ten minutes she was awake
    between two forty-minute stretches are a stir, not the end of the nap.
    Measured from the end of one Nap to the start of the next, and only between
    Naps — a Night Sleep never absorbs the nap that follows it. */
export const NAP_GAP_MS = 30 * MS.minute;

/** One round of feeding: the day it began on, and the Intake of its bottles
    together. Null when no bottle in it states one. */
export interface FeedRound {
	key: string;
	volumeMl: number | null;
}

/** Feeds are counted as rounds, not rows: a feed starting within
    FEED_ROUND_GAP_MS of the previous feed's end joins its round. The round
    counts once, on the day it began, and its volume is the sum of its bottles,
    so breast-then-formula is one feed with one total. The header and the Feeds
    card both read this, so their figures for today agree. */
export function feedRoundTotals(entries: Entry[], dayStart: string, zone: string): FeedRound[] {
	const feeds = entries.filter((e) => isFeed(e.type)).sort((a, b) => a.occurred_at - b.occurred_at);
	const rounds: FeedRound[] = [];
	let edge = -Infinity;
	for (const e of feeds) {
		if (e.occurred_at - edge >= FEED_ROUND_GAP_MS) {
			rounds.push({ key: dayBucketOf(e.occurred_at, dayStart, zone), volumeMl: null });
		}
		edge = Math.max(edge, e.ended_at ?? e.occurred_at);
		if (e.type !== 'bottle_feed') continue;
		/* The Intake — what she drank (ADR-0018). A legacy bottle she left 30 ml
		   of did not put 180 ml into her. */
		const volume = intakeMl(e.payload as BottleFeedPayload);
		const round = rounds[rounds.length - 1];
		if (volume != null) round.volumeMl = (round.volumeMl ?? 0) + volume;
	}
	return rounds;
}

export type CardKind = 'feeds' | 'sleep' | 'nappies' | 'solids' | 'tummy';

export interface DayBar {
	key: string;
	value: number;
	isToday: boolean;
	/** What she drank that day — Feeds card only, and only once a bottle
	    exists in the window; a breastfed week has no millilitres to state. */
	volumeMl?: number;
	/** The day's Sleep split into its two faces — Sleep card only. They sum to
	    `value`, so the bar can be drawn as the two parts it already is rather
	    than as one column that hides which half moved (ADR-0033). */
	nightMs?: number;
	napMs?: number;
}

export interface SleepSecondary {
	longestMs: number;
	/** Night and Nap as a daily average over the complete logged days. The
	    window totals they replaced read like one night's sleep and were seven
	    of them; an average is the figure somebody can compare a day against.
	    Null before a complete logged day exists — the same rule the card's
	    average follows. */
	nightAvgMs: number | null;
	napAvgMs: number | null;
	/** Today's split, the truth so far. Stated beside the averages because a
	    day that is all naps and a day that is all night add up to the same
	    hero figure and are not the same day. */
	nightTodayMs: number;
	napTodayMs: number;
}
export interface FeedsSecondary {
	/** Volume cannot be the primary bar: a breastfed Baby has no millilitres.
	    Null when no bottles exist in the window. */
	volumeMlToday: number | null;
	volumeMlAverage: number | null;
}
export interface NappiesSecondary {
	peeToday: number;
	poopToday: number;
}
export interface SolidsSecondary {
	/** "3 new Foods this week", derived from first exposure. */
	newFoods: number;
}
export interface TummySecondary {
	/** How many stretches today, and the longest of them — the two figures a
	    daily total hides: 30 minutes in one go is not 30 minutes in six. */
	sessionsToday: number;
	longestTodayMs: number;
}

export interface StatsCard {
	kind: CardKind;
	/** Eight bars: the seven complete days, then today in progress. */
	bars: DayBar[];
	/** Today so far. */
	today: number;
	/** The mean over the complete days somebody logged on. A day with no
	    Entries at all is a day nobody tracked, not a day of zeros — counting
	    it would drag every average down whenever the log has a gap. A logged
	    day without this card's type still counts as zero: that zero is real.
	    Null when no complete day in the window was logged at all. */
	average: number | null;
	/** Complete seven against the seven before. Null when there is nothing
	    before to compare with — a delta against zero history is not a trend. */
	delta: number | null;
	secondary: SleepSecondary | FeedsSecondary | NappiesSecondary | SolidsSecondary | TummySecondary;
}

export interface StatsInput {
	entries: Entry[];
	babyId: string;
	now: number;
	dayStart: string;
	zone: string;
	/** The Household's Night Period, or null — read for one thing only, the
	    Night-versus-Nap split on the Sleep card (ADR-0033). */
	night: NightPeriod | null;
}

const live = (e: Entry) => e.deleted_at == null && e.merged_into == null;

function dayKeys(today: string, count: number, endingAt = 0): string[] {
	const keys: string[] = [];
	for (let i = count - 1 + endingAt; i >= endingAt; i--) keys.push(addDays(today, -i));
	return keys;
}

/** A session is attributed to the bucket its start falls in — the same rule
    every other Entry follows, so "she slept eleven hours last night" lands on
    the night it began rather than being split across a boundary. A running one
    counts as far as it has got: the truth so far, kept out of the delta. */
function elapsedMs(e: Entry, now: number): number {
	const end = e.ended_at ?? now;
	return Math.max(0, end - e.occurred_at);
}

function mean(values: number[]): number {
	if (values.length === 0) return 0;
	return values.reduce((a, b) => a + b, 0) / values.length;
}

/** The five cards, in the order the screen draws them — Feeds first, then Sleep.
    A card appears only when its entry type has data in the window, which makes
    age-appropriateness free: a newborn's screen has no Solids card, and no age
    logic exists anywhere. */
export function statsFor(input: StatsInput): StatsCard[] {
	const { babyId, now, dayStart, zone, night } = input;
	const today = dayBucketOf(now, dayStart, zone);
	const windowKeys = [...dayKeys(today, WINDOW_DAYS, 1), today];
	const previousKeys = dayKeys(today, WINDOW_DAYS, WINDOW_DAYS + 1);
	const inWindow = new Set(windowKeys);
	const inPrevious = new Set(previousKeys);

	const mine = input.entries.filter((e) => live(e) && e.baby_id === babyId);

	/* One pass, bucketing every Entry once. */
	type Acc = {
		sleepMs: Map<string, number>;
		feeds: Map<string, number>;
		nappies: Map<string, number>;
		meals: Map<string, number>;
		volume: Map<string, number>;
		tummyMs: Map<string, number>;
	};
	const empty = (): Acc => ({
		sleepMs: new Map(),
		feeds: new Map(),
		nappies: new Map(),
		meals: new Map(),
		volume: new Map(),
		tummyMs: new Map()
	});
	const acc = empty();
	const previous = empty();

	let hasSleep = false;
	let hasFeed = false;
	let hasNappy = false;
	let hasMeal = false;
	let hasBottle = false;
	let hasTummy = false;
	let longestMs = 0;
	/* Night and Nap per day, so the card can state an average rather than a
	   seven-day total. */
	const nightByDay = new Map<string, number>();
	const napByDay = new Map<string, number>();
	let peeToday = 0;
	let poopToday = 0;
	let tummySessionsToday = 0;
	let tummyLongestTodayMs = 0;
	const firstSeen = new Map<string, number>();
	/* The days somebody logged *anything* on. Averages stand on these days
	   alone, so a gap in the log — the week before the app was adopted, a
	   holiday nobody tracked — never masquerades as a day of zeros. */
	const loggedDays = new Set<string>();

	const bump = (map: Map<string, number>, key: string, by: number) =>
		map.set(key, (map.get(key) ?? 0) + by);

	for (const e of mine) {
		const key = dayBucketOf(e.occurred_at, dayStart, zone);
		const current = inWindow.has(key);
		const earlier = inPrevious.has(key);
		const target = current ? acc : earlier ? previous : null;
		if (target) loggedDays.add(key);

		if (e.type === 'meal') {
			/* First exposure is derived, so the Solids secondary reads the whole
			   log rather than the window: a Food is only new if it is new. */
			for (const f of (e.payload as MealPayload).foods) {
				const at = firstSeen.get(f.food_id);
				if (at == null || e.occurred_at < at) firstSeen.set(f.food_id, e.occurred_at);
			}
		}

		if (!target) continue;

		switch (e.type) {
			case 'nappy': {
				bump(target.nappies, key, 1);
				if (current) {
					hasNappy = true;
					if (key === today) {
						const p = e.payload as NappyPayload;
						if (p.pee) peeToday += 1;
						if (p.poop) poopToday += 1;
					}
				}
				break;
			}
			case 'meal':
				bump(target.meals, key, 1);
				if (current) hasMeal = true;
				break;
			case 'tummy_time': {
				const ms = elapsedMs(e, now);
				bump(target.tummyMs, key, ms);
				if (current) {
					hasTummy = true;
					if (key === today) {
						tummySessionsToday += 1;
						if (ms > tummyLongestTodayMs) tummyLongestTodayMs = ms;
					}
				}
				break;
			}
		}
	}

	for (const round of feedRoundTotals(mine, dayStart, zone)) {
		const target = inWindow.has(round.key) ? acc : inPrevious.has(round.key) ? previous : null;
		if (!target) continue;
		bump(target.feeds, round.key, 1);
		if (target === acc) hasFeed = true;
		if (round.volumeMl != null) {
			bump(target.volume, round.key, round.volumeMl);
			if (target === acc) hasBottle = true;
		}
	}

	/* Sleep, like Feeds, is counted in stretches rather than rows: a Nap
	   starting within NAP_GAP_MS of the previous Nap's end is the same nap. She
	   stirred, somebody stopped the timer, and she was back under ten minutes
	   later — two rows, one nap, and calling it two halves the longest stretch
	   this card exists to report.

	   Only the minutes she slept are summed; the gap she was awake for is not
	   sleep and is not added, so the day's total is exactly what it was. The
	   stretch counts on the day it began, and a Night Sleep is never part of
	   one — it stands alone, and the nap after it starts a fresh stretch. */
	const sleeps = mine.filter((e) => e.type === 'sleep').sort((a, b) => a.occurred_at - b.occurred_at);
	let sleepKey = '';
	let sleepEdge = -Infinity;
	let afterNap = false;
	let stretchMs = 0;
	for (const e of sleeps) {
		const kind = classifySleep(e, { dayStart, zone, night }, now);
		const joins = kind === 'nap' && afterNap && e.occurred_at - sleepEdge < NAP_GAP_MS;
		if (!joins) {
			sleepKey = dayBucketOf(e.occurred_at, dayStart, zone);
			stretchMs = 0;
		}
		const ms = elapsedMs(e, now);
		stretchMs += ms;
		sleepEdge = Math.max(sleepEdge, e.ended_at ?? now);
		afterNap = kind === 'nap';

		const target = inWindow.has(sleepKey) ? acc : inPrevious.has(sleepKey) ? previous : null;
		if (!target) continue;
		bump(target.sleepMs, sleepKey, ms);
		if (target !== acc) continue;
		hasSleep = true;
		/* The longest stretch is the whole nap, not its longest half. */
		if (stretchMs > longestMs) longestMs = stretchMs;
		/* Bucketed per day, today included: today is the truth so far, and the
		   average that reads these maps leaves it out the same way the delta
		   does. */
		bump(kind === 'night' ? nightByDay : napByDay, sleepKey, ms);
	}

	const bars = (map: Map<string, number>): DayBar[] =>
		windowKeys.map((key) => ({ key, value: map.get(key) ?? 0, isToday: key === today }));

	/* Only the days somebody logged on carry weight. An unlogged day is absent
	   from the mean entirely — on the first day of use there is no complete
	   logged day yet, and the average is null rather than a fabricated zero. */
	const completeDays = windowKeys.filter((k) => k !== today && loggedDays.has(k));
	const previousDays = previousKeys.filter((k) => loggedDays.has(k));

	const completeAverage = (map: Map<string, number>): number | null =>
		completeDays.length === 0 ? null : mean(completeDays.map((k) => map.get(k) ?? 0));

	const deltaOf = (current: Map<string, number>, before: Map<string, number>): number | null => {
		/* No delta without ground on both sides: unlogged days cannot vote, and
		   a previous week that never saw this type is no history to compare
		   with. */
		if (completeDays.length === 0 || previousDays.length === 0 || before.size === 0) return null;
		return (completeAverage(current) ?? 0) - mean(previousDays.map((k) => before.get(k) ?? 0));
	};

	const cards: StatsCard[] = [];

	if (hasFeed) {
		cards.push({
			kind: 'feeds',
			bars: hasBottle
				? bars(acc.feeds).map((b) => ({ ...b, volumeMl: acc.volume.get(b.key) ?? 0 }))
				: bars(acc.feeds),
			today: acc.feeds.get(today) ?? 0,
			average: completeAverage(acc.feeds),
			delta: deltaOf(acc.feeds, previous.feeds),
			secondary: {
				volumeMlToday: hasBottle ? (acc.volume.get(today) ?? 0) : null,
				volumeMlAverage: hasBottle ? completeAverage(acc.volume) : null
			} satisfies FeedsSecondary
		});
	}

	if (hasSleep) {
		cards.push({
			kind: 'sleep',
			bars: bars(acc.sleepMs).map((b) => ({
				...b,
				nightMs: nightByDay.get(b.key) ?? 0,
				napMs: napByDay.get(b.key) ?? 0
			})),
			today: acc.sleepMs.get(today) ?? 0,
			average: completeAverage(acc.sleepMs),
			delta: deltaOf(acc.sleepMs, previous.sleepMs),
			secondary: {
				longestMs,
				nightAvgMs: completeAverage(nightByDay),
				napAvgMs: completeAverage(napByDay),
				nightTodayMs: nightByDay.get(today) ?? 0,
				napTodayMs: napByDay.get(today) ?? 0
			} satisfies SleepSecondary
		});
	}

	if (hasNappy) {
		cards.push({
			kind: 'nappies',
			bars: bars(acc.nappies),
			today: acc.nappies.get(today) ?? 0,
			average: completeAverage(acc.nappies),
			delta: deltaOf(acc.nappies, previous.nappies),
			secondary: { peeToday, poopToday } satisfies NappiesSecondary
		});
	}

	if (hasMeal) {
		const from = windowKeys[0];
		let newFoods = 0;
		for (const at of firstSeen.values()) {
			const key = dayBucketOf(at, dayStart, zone);
			if (key >= from && key <= today) newFoods += 1;
		}
		cards.push({
			kind: 'solids',
			bars: bars(acc.meals),
			today: acc.meals.get(today) ?? 0,
			average: completeAverage(acc.meals),
			delta: deltaOf(acc.meals, previous.meals),
			secondary: { newFoods } satisfies SolidsSecondary
		});
	}

	/* Last card, and a duration one: tummy time is the newest type and the least
	   urgent read of the five. Same admission rule as its siblings — it appears
	   when there is tummy time in the window and never otherwise, so a Household
	   that does not track it never sees an empty card. */
	if (hasTummy) {
		cards.push({
			kind: 'tummy',
			bars: bars(acc.tummyMs),
			today: acc.tummyMs.get(today) ?? 0,
			average: completeAverage(acc.tummyMs),
			delta: deltaOf(acc.tummyMs, previous.tummyMs),
			secondary: {
				sessionsToday: tummySessionsToday,
				longestTodayMs: tummyLongestTodayMs
			} satisfies TummySecondary
		});
	}

	return cards;
}

export { MS };
