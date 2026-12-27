import { describe, expect, it } from 'vitest';
import {
	addDays,
	crossesDayStart,
	dayBucketOf,
	dayStartInstant,
	elapsed,
	instantOnDate,
	loggedAt,
	offsetMinutes,
	pastNight,
	reachesNight,
	sameClock,
	sameMinute,
	splitDuration,
	wallPartsOf,
	wallTimeAtOrAfter,
	wallTimeAtOrBefore,
	wallToInstant,
	withinNight
} from './time';

const BERLIN = 'Europe/Berlin';
const BUCHAREST = 'Europe/Bucharest';
const iso = (s: string) => Date.parse(s);

describe('offsetMinutes', () => {
	it('reads the zone, not a stored number', () => {
		expect(offsetMinutes(iso('2026-01-15T12:00:00Z'), BERLIN)).toBe(60);
		expect(offsetMinutes(iso('2026-08-15T12:00:00Z'), BERLIN)).toBe(120);
		expect(offsetMinutes(iso('2026-08-15T12:00:00Z'), 'UTC')).toBe(0);
	});
});

describe('sameClock', () => {
	it('holds for two cities of one time zone', () => {
		expect(sameClock(BERLIN, 'Europe/Vienna', iso('2026-08-15T12:00:00Z'))).toBe(true);
	});

	it('fails for two zones an hour apart', () => {
		expect(sameClock(BERLIN, BUCHAREST, iso('2026-08-15T12:00:00Z'))).toBe(false);
	});

	it('is read at the instant: Lagos keeps no summer time, Berlin does', () => {
		expect(sameClock(BERLIN, 'Africa/Lagos', iso('2026-01-15T12:00:00Z'))).toBe(true);
		expect(sameClock(BERLIN, 'Africa/Lagos', iso('2026-08-15T12:00:00Z'))).toBe(false);
	});

	it('takes a zone id this runtime does not know as another clock', () => {
		expect(sameClock(BERLIN, 'Mars/Olympus_Mons', iso('2026-08-15T12:00:00Z'))).toBe(false);
		expect(sameClock('Mars/Olympus_Mons', 'Mars/Olympus_Mons', iso('2026-08-15T12:00:00Z'))).toBe(true);
	});
});

describe('dayStartInstant', () => {
	it('turns the Day Start hour into an instant in the Household Zone', () => {
		expect(dayStartInstant('2026-08-17', '05:00', BERLIN)).toBe(iso('2026-08-17T03:00:00Z'));
		expect(dayStartInstant('2026-01-17', '05:00', BERLIN)).toBe(iso('2026-01-17T04:00:00Z'));
	});

	it('reads the same hour differently in a different zone — one hour, two lenses', () => {
		expect(dayStartInstant('2026-08-17', '05:00', BUCHAREST)).toBe(iso('2026-08-17T02:00:00Z'));
	});

	it('resolves a skipped hour to the instant the clock jumps to', () => {
		// Berlin springs forward 2026-03-29 at 02:00 → 03:00. A Household with
		// Day Start 02:30 has no such wall time that morning; the boundary is
		// the transition, so it stays monotone (spec §7.5).
		expect(dayStartInstant('2026-03-29', '02:30', BERLIN)).toBe(iso('2026-03-29T01:00:00Z'));
	});

	it('resolves a repeated hour to the first occurrence', () => {
		// Berlin falls back 2026-10-25 at 03:00 → 02:00, so 02:30 happens twice.
		expect(dayStartInstant('2026-10-25', '02:30', BERLIN)).toBe(iso('2026-10-25T00:30:00Z'));
	});

	it('keeps the boundary strictly increasing day over day', () => {
		let previous = -Infinity;
		for (let d = 26; d <= 31; d++) {
			const t = dayStartInstant(`2026-03-${d}`, '02:30', BERLIN);
			expect(t).toBeGreaterThan(previous);
			previous = t;
		}
	});
});

describe('dayBucketOf', () => {
	it('files a 01:30 Feed under the night before', () => {
		// The whole job of the Day Start (spec §7.1).
		expect(dayBucketOf(iso('2026-08-17T23:30:00Z'), '05:00', BERLIN)).toBe('2026-08-17'); // 01:30 local, on the 18th
		expect(dayBucketOf(iso('2026-08-18T03:30:00Z'), '05:00', BERLIN)).toBe('2026-08-18'); // 05:30 local
	});

	it('puts the instant exactly at the Day Start in the new day', () => {
		expect(dayBucketOf(dayStartInstant('2026-08-18', '05:00', BERLIN), '05:00', BERLIN)).toBe(
			'2026-08-18'
		);
		expect(dayBucketOf(dayStartInstant('2026-08-18', '05:00', BERLIN) - 1, '05:00', BERLIN)).toBe(
			'2026-08-17'
		);
	});

	it('re-buckets the past when the Household Zone changes, by construction', () => {
		// Same instant, two lenses. Nothing is stamped at write time, which is
		// what makes changing the setting a re-read rather than a migration.
		const midnightish = iso('2026-08-18T02:30:00Z');
		expect(dayBucketOf(midnightish, '05:00', BERLIN)).toBe('2026-08-17'); // 04:30 Berlin
		expect(dayBucketOf(midnightish, '05:00', BUCHAREST)).toBe('2026-08-18'); // 05:30 Bucharest
	});
});

describe('elapsed', () => {
	it('is real time, never a wall-clock subtraction', () => {
		// A Sleep from 23:00 to 07:00 across spring-forward is 7 hours, because
		// the Baby slept 7 hours (spec §7.5).
		const down = wallToInstant({ y: 2026, m: 3, d: 28, h: 23, mi: 0 }, BERLIN);
		const up = wallToInstant({ y: 2026, m: 3, d: 29, h: 7, mi: 0 }, BERLIN);
		expect(elapsed(down, up)).toBe(7 * 3600_000);
	});

	it('is eight hours on an ordinary night', () => {
		const down = wallToInstant({ y: 2026, m: 3, d: 21, h: 23, mi: 0 }, BERLIN);
		const up = wallToInstant({ y: 2026, m: 3, d: 22, h: 7, mi: 0 }, BERLIN);
		expect(elapsed(down, up)).toBe(8 * 3600_000);
	});
});

describe('splitDuration', () => {
	it('splits into the hours and minutes a header prints', () => {
		expect(splitDuration(2 * 3600_000 + 10 * 60_000)).toEqual({ hours: 2, minutes: 10 });
		expect(splitDuration(50 * 60_000)).toEqual({ hours: 0, minutes: 50 });
		expect(splitDuration(-30_000)).toEqual({ hours: 0, minutes: 0 });
	});

	it('floors rather than rounds, so a figure never reads ahead of itself', () => {
		expect(splitDuration(119_000)).toEqual({ hours: 0, minutes: 1 });
	});
});

describe('sameMinute', () => {
	it('reads a stamped instant and a restated one as the same time', () => {
		expect(sameMinute(iso('2026-09-16T17:20:00Z'), iso('2026-09-16T17:20:34.812Z'))).toBe(true);
	});

	it('separates neighbouring minutes, however close', () => {
		expect(sameMinute(iso('2026-09-16T17:20:59.999Z'), iso('2026-09-16T17:21:00Z'))).toBe(false);
	});

	it('treats a missing instant as a value, so an end that was never set is not the end that is', () => {
		expect(sameMinute(null, null)).toBe(true);
		expect(sameMinute(null, iso('2026-09-16T17:20:00Z'))).toBe(false);
		expect(sameMinute(iso('2026-09-16T17:20:00Z'), null)).toBe(false);
	});
});

describe('crossesDayStart', () => {
	it('is what makes a Sleep a Night Sleep', () => {
		// The Night Sleep is the one that crosses the Day Start; every other
		// Sleep is a Nap (spec §7.2).
		const down = wallToInstant({ y: 2026, m: 8, d: 17, h: 20, mi: 0 }, BERLIN);
		const up = wallToInstant({ y: 2026, m: 8, d: 18, h: 6, mi: 30 }, BERLIN);
		expect(crossesDayStart(down, up, '05:00', BERLIN)).toBe(true);
	});

	it('leaves an afternoon nap a nap', () => {
		const down = wallToInstant({ y: 2026, m: 8, d: 17, h: 14, mi: 0 }, BERLIN);
		const up = wallToInstant({ y: 2026, m: 8, d: 17, h: 15, mi: 30 }, BERLIN);
		expect(crossesDayStart(down, up, '05:00', BERLIN)).toBe(false);
	});

	it('accepts the cost: a 19:00 bedtime that collapses at 23:00 is a Nap', () => {
		const down = wallToInstant({ y: 2026, m: 8, d: 17, h: 19, mi: 0 }, BERLIN);
		const up = wallToInstant({ y: 2026, m: 8, d: 17, h: 23, mi: 0 }, BERLIN);
		expect(crossesDayStart(down, up, '05:00', BERLIN)).toBe(false);
	});
});

describe('instantOnDate', () => {
	it('names the day as well as the hour, which a time input alone cannot', () => {
		// Past midnight, a Sleep that started at 22:30 started yesterday. The
		// date input is the only thing that can say so.
		expect(instantOnDate('2026-08-17', '22:30', BERLIN)).toBe(iso('2026-08-17T20:30:00Z'));
		expect(instantOnDate('2026-08-18', '22:30', BERLIN)).toBe(iso('2026-08-18T20:30:00Z'));
	});

	it('refuses a value that is not a time, so a cleared field is not midnight', () => {
		expect(instantOnDate('2026-08-17', '', BERLIN)).toBeNull();
		expect(instantOnDate('', '22:30', BERLIN)).toBeNull();
	});

	it('resolves a skipped hour the same way the day boundary does', () => {
		expect(instantOnDate('2026-03-29', '02:30', BERLIN)).toBe(iso('2026-03-29T01:00:00Z'));
	});
});

describe('wallTimeAtOrAfter', () => {
	it('ends a cross-midnight Sleep the next morning', () => {
		const down = wallToInstant({ y: 2026, m: 8, d: 17, h: 22, mi: 30 }, BERLIN);
		expect(wallTimeAtOrAfter('06:00', down, BERLIN)).toBe(iso('2026-08-18T04:00:00Z'));
	});

	it('ends a nap the same afternoon', () => {
		const down = wallToInstant({ y: 2026, m: 8, d: 17, h: 13, mi: 0 }, BERLIN);
		expect(wallTimeAtOrAfter('14:30', down, BERLIN)).toBe(iso('2026-08-17T12:30:00Z'));
	});

	it('never ends a session before it began', () => {
		for (const h of [0, 6, 13, 22, 23]) {
			const down = wallToInstant({ y: 2026, m: 8, d: 17, h: 22, mi: 30 }, BERLIN);
			const up = wallTimeAtOrAfter(`${String(h).padStart(2, '0')}:00`, down, BERLIN);
			expect(up).not.toBeNull();
			expect(up!).toBeGreaterThanOrEqual(down);
		}
	});
});

describe('wallTimeAtOrBefore', () => {
	it('files a feed typed after midnight on the night it happened', () => {
		const now = wallToInstant({ y: 2026, m: 8, d: 18, h: 0, mi: 20 }, BERLIN);
		expect(wallTimeAtOrBefore('23:45', now, BERLIN)).toBe(iso('2026-08-17T21:45:00Z'));
	});

	it('keeps an ordinary back-dated time on today', () => {
		const now = wallToInstant({ y: 2026, m: 8, d: 18, h: 14, mi: 0 }, BERLIN);
		expect(wallTimeAtOrBefore('09:15', now, BERLIN)).toBe(iso('2026-08-18T07:15:00Z'));
	});

	it('reads a minute of overshoot as a typo, not as yesterday', () => {
		// The same ~5 minutes the skew guard allows (spec §5.2).
		const now = wallToInstant({ y: 2026, m: 8, d: 18, h: 14, mi: 0 }, BERLIN);
		expect(wallTimeAtOrBefore('14:01', now, BERLIN)).toBe(iso('2026-08-18T12:01:00Z'));
		expect(wallTimeAtOrBefore('14:30', now, BERLIN)).toBe(iso('2026-08-17T12:30:00Z'));
	});
});

describe('loggedAt', () => {
	const now = wallToInstant({ y: 2026, m: 8, d: 18, h: 0, mi: 20 }, BERLIN);

	it('reads the time backwards from now while no date is stated', () => {
		expect(loggedAt('23:45', null, now, BERLIN)).toBe(iso('2026-08-17T21:45:00Z'));
	});

	it('takes a stated date at its word', () => {
		expect(loggedAt('23:45', '2026-08-15', now, BERLIN)).toBe(iso('2026-08-15T21:45:00Z'));
		expect(loggedAt('00:10', '2026-08-18', now, BERLIN)).toBe(iso('2026-08-17T22:10:00Z'));
	});

	it('reads a cleared date as no date, not as a time that names nothing', () => {
		expect(loggedAt('23:45', '', now, BERLIN)).toBe(iso('2026-08-17T21:45:00Z'));
	});

	it('names nothing without a time', () => {
		expect(loggedAt('', '2026-08-15', now, BERLIN)).toBeNull();
	});
});

describe('wallPartsOf and addDays', () => {
	it('projects an instant through the lens', () => {
		expect(wallPartsOf(iso('2026-08-17T03:05:00Z'), BERLIN)).toEqual({
			y: 2026,
			m: 8,
			d: 17,
			h: 5,
			mi: 5,
			s: 0
		});
	});

	it('walks calendar dates without touching a zone', () => {
		expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
		expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
		expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
	});
});

describe('the Night Period', () => {
	// The shape a Household states: the night begins at 21:00 and ends at the
	// Day Start, which is 07:00 here (ADR-0032).
	const NIGHT = { start: '21:00', end: '07:00' };
	const at = (d: number, h: number, mi = 0) =>
		wallToInstant({ y: 2026, m: 8, d, h, mi }, BERLIN);

	it('reads the clock face, and wraps past midnight', () => {
		expect(withinNight(at(17, 20, 59), NIGHT, BERLIN)).toBe(false);
		expect(withinNight(at(17, 21), NIGHT, BERLIN)).toBe(true);
		expect(withinNight(at(18, 1, 30), NIGHT, BERLIN)).toBe(true);
		expect(withinNight(at(18, 6, 59), NIGHT, BERLIN)).toBe(true);
		// Open at the end: an instant that lands on the Day Start is morning.
		expect(withinNight(at(18, 7), NIGHT, BERLIN)).toBe(false);
		expect(withinNight(at(18, 12), NIGHT, BERLIN)).toBe(false);
	});

	it('holds a night that does not wrap, for a Household that states one', () => {
		const early = { start: '01:00', end: '07:00' };
		expect(withinNight(at(17, 23), early, BERLIN)).toBe(false);
		expect(withinNight(at(18, 2), early, BERLIN)).toBe(true);
	});

	it('is no Night at all when its two hours are the same', () => {
		expect(withinNight(at(18, 2), { start: '07:00', end: '07:00' }, BERLIN)).toBe(false);
	});

	it('is reached by a span with either end inside it, and by one that steps over its start', () => {
		// The bedtime that collapses: 19:00 to 23:00, into the night and not out
		// the other side (ADR-0033).
		expect(reachesNight(at(17, 19), at(17, 23), NIGHT, BERLIN)).toBe(true);
		// Ends in the morning, having begun in the night.
		expect(reachesNight(at(18, 3), at(18, 9), NIGHT, BERLIN)).toBe(true);
		// The afternoon nap.
		expect(reachesNight(at(17, 14), at(17, 15, 30), NIGHT, BERLIN)).toBe(false);
		// Neither instant reads as night, and the night is in between.
		expect(reachesNight(at(17, 19), at(18, 9), NIGHT, BERLIN)).toBe(true);
	});

	it('is reached by nothing at all when the Household keeps no Night Period', () => {
		expect(reachesNight(at(17, 19), at(17, 23), null, BERLIN)).toBe(false);
	});

	it('moves an instant inside it to the Day Start, and only forward', () => {
		// The case the setting exists for: a 21:00 feed on a three-hour interval
		// would come due at midnight, and comes due at 07:00 instead.
		expect(pastNight(at(18, 0), NIGHT, BERLIN, at(17, 22))).toBe(at(18, 7));
		// Late evening, so the morning it lands on is the next one.
		expect(pastNight(at(17, 23), NIGHT, BERLIN, at(17, 21, 30))).toBe(at(18, 7));
		// A 03:00 waking's next feed is still the morning of the same night.
		expect(pastNight(at(18, 6), NIGHT, BERLIN, at(18, 3))).toBe(at(18, 7));
	});

	it('does not move it before its night has begun — the bedtime feed is still to come', () => {
		// Fed in the afternoon, due at 22:03: read at 18:43 the due stands, and
		// only once the clock passes 21:00 does it belong to the morning
		// (ADR-0040).
		expect(pastNight(at(17, 22, 3), NIGHT, BERLIN, at(17, 18, 43))).toBe(at(17, 22, 3));
		expect(pastNight(at(17, 22, 3), NIGHT, BERLIN, at(17, 21))).toBe(at(18, 7));
		// A due past midnight belongs to the night that began the evening
		// before, so an evening `now` is already inside it.
		expect(pastNight(at(18, 0, 20), NIGHT, BERLIN, at(17, 21, 5))).toBe(at(18, 7));
	});

	it('leaves a daytime instant exactly where it is', () => {
		expect(pastNight(at(18, 12), NIGHT, BERLIN, at(18, 11))).toBe(at(18, 12));
		expect(pastNight(at(18, 7), NIGHT, BERLIN, at(18, 6))).toBe(at(18, 7));
	});

	it('does nothing at all for a Household that keeps no Night Period', () => {
		expect(pastNight(at(18, 1), null, BERLIN, at(17, 23))).toBe(at(18, 1));
	});

	it('lands on the wall clock across a DST boundary, not on a fixed offset', () => {
		// Berlin goes back an hour in the small hours of 25 October 2026, so the
		// eight hours the clock reads are nine real ones. The Day Start is the
		// hour, always.
		const night = wallToInstant({ y: 2026, m: 10, d: 24, h: 23, mi: 0 }, BERLIN);
		const morning = wallToInstant({ y: 2026, m: 10, d: 25, h: 7, mi: 0 }, BERLIN);
		expect(pastNight(night, NIGHT, BERLIN, night)).toBe(morning);
		expect(morning - night).toBe(9 * 3_600_000);
	});
});
