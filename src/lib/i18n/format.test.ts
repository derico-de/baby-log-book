import { afterEach, describe, expect, it } from 'vitest';
import { baseLocale, overwriteGetLocale } from '$lib/paraglide/runtime';
import { duration, zoneName, zoneNames } from './format';

describe('a duration in German', () => {
	afterEach(() => overwriteGetLocale(() => baseLocale));

	it('reads as an h:mm figure with its unit once it runs past an hour', () => {
		overwriteGetLocale(() => 'de');
		expect(duration((60 + 34) * 60_000)).toBe('1:34 Std');
		expect(duration((120 + 5) * 60_000)).toBe('2:05 Std');
	});
});

describe('the name of a zone', () => {
	afterEach(() => overwriteGetLocale(() => baseLocale));

	it('is the time zone, not the city its id is filed under', () => {
		expect(zoneName('Europe/Bucharest')).toBe('Eastern European Time');
		expect(zoneName('Europe/Vienna')).toBe(zoneName('Europe/Berlin'));
	});

	it('is said in the Member\'s language', () => {
		overwriteGetLocale(() => 'de');
		expect(zoneName('Europe/Berlin')).toBe('Mitteleuropäische Zeit');
	});

	it('falls back to the place for an id this runtime does not know', () => {
		expect(zoneName('Mars/Olympus_Mons')).toBe('Olympus Mons');
	});
});

describe('the names of two zones side by side', () => {
	const SPRING = Date.parse('2026-04-10T12:00:00Z');

	it('are the plain names when those already differ', () => {
		expect(zoneNames('Europe/Rome', 'Europe/Bucharest', SPRING)).toEqual([
			'Central European Time',
			'Eastern European Time'
		]);
	});

	/* Cairo and Bucharest share a name and change their clocks weeks apart. */
	it('carry their offsets when one name covers both clocks', () => {
		expect(zoneNames('Africa/Cairo', 'Europe/Bucharest', SPRING)).toEqual([
			'Eastern European Time (GMT+2)',
			'Eastern European Time (GMT+3)'
		]);
	});
});
