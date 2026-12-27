/* Does it actually draw?

   These are deliberately shallow: they mount the components that carry the most
   logic and assert the sentences a Member would read. The point is to catch a
   template that throws or a figure that comes out wrong, not to re-test the
   domain — the folds have their own suite. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { app } from '$client/state.svelte';
import { ReplicaDb } from '$client/db';
import type { Baby, BottleContents, Entry, Household, MemberRecord, Target } from '$domain/types';
import FilterHeader from './FilterHeader.svelte';
import LiveHeader from './LiveHeader.svelte';
import TimelineRow from './TimelineRow.svelte';
import TimeSheet from './TimeSheet.svelte';
import StatCard from './StatCard.svelte';
import DayGrid from './DayGrid.svelte';
import GrowthCard from './GrowthCard.svelte';
import Fan from './Fan.svelte';
import StaleBanner from './StaleBanner.svelte';
import ZoneBanner from './ZoneBanner.svelte';
import { deviceZone } from '$client/device';
import { statsFor } from '$domain/stats';
import { growthFor } from '$domain/growth';

const BERLIN = 'Europe/Berlin';
const NOW = Date.parse('2026-08-17T14:00:00Z'); /* 16:00 Berlin */

const household: Household = { id: 'h1', name: 'Zuhause', day_start: '05:00', zone: BERLIN, night_start: null, feed_notice_s: 0, sleep_notice_s: 0, caregiving: true };
const baby: Baby = { id: 'b1', household_id: 'h1', name: 'Lina', birth_date: '2026-02-17', deleted_at: null };
const oma: MemberRecord = {
	id: 'oma',
	household_id: 'h1',
	display_name: 'Oma',
	role: 'caregiver',
	kind: 'person',
	removed_at: null,
	locale: 'en'
};
const feedTarget: Target = {
	id: 't1',
	household_id: 'h1',
	baby_id: 'b1',
	activity: 'feed',
	duration_s: 3 * 3600,
	anchor: 'feed_start',
	deleted_at: null
};
const sleepTarget: Target = { ...feedTarget, id: 't2', activity: 'sleep', duration_s: 2 * 3600, anchor: 'sleep_end' };
const bottleTarget: Target = { ...feedTarget, id: 't3', activity: 'bottle', duration_s: 3600, anchor: 'bottle_start' };

let seq = 0;
function entry(p: Partial<Entry> & { type: Entry['type']; occurred_at: number }): Entry {
	seq += 1;
	return {
		id: `e${seq}`,
		household_id: 'h1',
		baby_id: 'b1',
		ended_at: null,
		recording_zone: BERLIN,
		note: null,
		payload: {} as never,
		logged_by: 'oma',
		logged_at: p.occurred_at,
		edited_by: null,
		edited_at: null,
		deleted_at: null,
		merged_into: null,
		...p
	} as Entry;
}

let host: HTMLElement;
let mounted: Record<string, unknown> | null = null;

function draw<T extends Record<string, unknown>>(component: unknown, props: T): string {
	mounted = mount(component as never, { target: host, props }) as Record<string, unknown>;
	return host.textContent ?? '';
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	app.household = household;
	app.babies = [baby];
	app.members = [oma];
	app.foods = [];
	app.targets = [feedTarget, sleepTarget, bottleTarget];
	app.entries = [];
	app.now = NOW;
	app.identity = { memberId: 'oma', householdId: 'h1', role: 'caregiver', displayName: 'Oma' };
	app.selectedBabyId = 'b1';
	app.filter = { types: [], foodId: null, memberId: null, text: '', period: 'anytime' };
	app.filterOpen = false;
});

afterEach(() => {
	if (mounted) unmount(mounted as never, { outro: false });
	mounted = null;
	host.remove();
});

describe('the sticky header', () => {
	it('prints the elapsed figure and when the next feed is due', () => {
		app.entries = [entry({ type: 'bottle_feed', occurred_at: NOW - 2 * 3600_000 - 10 * 60_000 })];
		const text = draw(LiveHeader, { onFilter: () => {} });
		/* The columns are named for what they report, not for the state they are
		   in — the state word lives on the line below. */
		expect([...host.querySelectorAll('.live-title')].map((e) => e.textContent)).toEqual(['Sleep', 'Feed']);
		expect(text).toContain('since last feed');
		expect(text).toContain('2h10');
		/* The due word over the bar, and in the bar the countdown at its near
		   end and the clock face it lands on at its far end, the joiner read
		   but not seen. */
		expect(host.querySelector('.live-due')?.textContent).toBe('due:');
		const bar = host.querySelector<HTMLElement>('.live-bar');
		expect(bar?.querySelector('.live-bar-text')?.textContent).toBe('50m at → 16:50');
		expect(bar?.querySelector('.live-bar-text .live-at')?.textContent).toBe('→ 16:50');
		/* 2h10 of the 3h interval has run, so the fill stands at that share. */
		expect(Number(bar?.style.getPropertyValue('--p'))).toBeCloseTo(130 / 180);
		expect(bar?.getAttribute('data-over')).toBe('0');
	});

	it('says nothing about a due instant before anything has been logged', () => {
		const text = draw(LiveHeader, { onFilter: () => {} });
		expect(text).toContain('no feed logged yet');
		expect(host.querySelector('.live-bar')).toBeNull();
	});

	it('fills the bar and says overdue once the feed is overdue — the one shift', () => {
		/* Fed at 11:50 on a 3h interval, read at 16:00: 1h10 past 14:50. */
		app.entries = [entry({ type: 'bottle_feed', occurred_at: NOW - 4 * 3600_000 - 10 * 60_000 })];
		draw(LiveHeader, { onFilter: () => {} });
		/* The word stands over the bar; the figures are in it. */
		expect(host.querySelector('.live-due .live-word')?.textContent).toBe('overdue:');
		expect(host.querySelector('.live-bar-text')?.textContent).toBe('1h10 at → 14:50');
		expect(host.querySelector('.live-bar-text .live-count')?.textContent).toBe('1h10');
		const bar = host.querySelector<HTMLElement>('.live-bar');
		expect(bar?.getAttribute('data-over')).toBe('1');
		expect(Number(bar?.style.getPropertyValue('--p'))).toBe(1);
	});

	it('shows asleep instead of a Wake Window while a Sleep runs, the bar filling toward the Nap Length', () => {
		app.entries = [
			entry({ type: 'bottle_feed', occurred_at: NOW - 3600_000 }),
			entry({ type: 'sleep', occurred_at: NOW - 65 * 60_000 })
		];
		const text = draw(LiveHeader, { onFilter: () => {} });
		expect(text).toContain('asleep');
		expect(text).toContain('1h05');
		expect(text).not.toContain('awake');
		/* No Wake Window while she sleeps: the sleep column's bar fills from
		   the instant she went down toward the seeded hour and a half, and
		   prints the instant that lands on (ADR-0046). Her allowance is not a
		   due, so the bar says when she wakes rather than what is due. */
		const sleepCell = host.querySelector<HTMLElement>('.live-cell[data-t="sleep"]');
		const sleepBar = sleepCell?.querySelector<HTMLElement>('.live-bar');
		expect(sleepCell?.querySelector('.live-due')?.textContent).toBe('wake up in:');
		expect(sleepBar?.querySelector('.live-bar-text')?.textContent).toBe('25m at → 16:25');
		expect(Number(sleepBar?.style.getPropertyValue('--p'))).toBeCloseTo(65 / 90);
		expect(sleepBar?.getAttribute('data-over')).toBe('0');
		/* The feed column still counts down to its own instant and keeps the
		   next-due marker: a sleeping Baby's allowance is not a due. */
		expect(host.querySelector('.live-cell[data-t="feed"] .live-bar-text .live-at')?.textContent).toBe('→ 18:00');
		expect(host.querySelector('.live-cell[data-t="feed"]')?.getAttribute('data-live')).toBe('1');
	});

	it('flips the sleep bar once she has slept past the Nap Length — the same one shift', () => {
		/* Down at 14:00 on the seeded hour and a half, read at 16:00. */
		app.entries = [entry({ type: 'sleep', occurred_at: NOW - 2 * 3600_000 })];
		draw(LiveHeader, { onFilter: () => {} });
		const sleepCell = host.querySelector<HTMLElement>('.live-cell[data-t="sleep"]');
		const sleepBar = sleepCell?.querySelector<HTMLElement>('.live-bar');
		/* `ago` rides with the figure, inside the bar. */
		expect(sleepCell?.querySelector('.live-due .live-word')?.textContent).toBe('woke up due:');
		expect(sleepBar?.querySelector('.live-bar-text')?.textContent).toBe('30m ago at → 15:30');
		expect(sleepBar?.querySelector('.live-bar-text .live-count')?.textContent).toBe('30m ago');
		expect(sleepBar?.getAttribute('data-over')).toBe('1');
		expect(Number(sleepBar?.style.getPropertyValue('--p'))).toBe(1);
	});

	it('shows the awake time and when the nap is due once she is up', () => {
		app.entries = [
			entry({ type: 'sleep', occurred_at: NOW - 3 * 3600_000, ended_at: NOW - 30 * 60_000 })
		];
		const text = draw(LiveHeader, { onFilter: () => {} });
		expect(text).toContain('awake');
		expect(text).toContain('30m');
		expect(host.querySelector('.live-cell[data-t="sleep"] .live-due')?.textContent).toBe('due:');
		expect(host.querySelector('.live-cell[data-t="sleep"] .live-bar-text')?.textContent).toBe('1h30 at → 17:30');
		/* 30 of the Wake Window's 120 minutes have run. */
		const bar = host.querySelector<HTMLElement>('.live-cell[data-t="sleep"] .live-bar');
		expect(Number(bar?.style.getPropertyValue('--p'))).toBeCloseTo(30 / 120);
	});

	it('states what she has taken in today: the bottles in millilitres, the meals by count', () => {
		const bottle = (hoursAgo: number, volume_ml: number) =>
			entry({
				type: 'bottle_feed',
				occurred_at: NOW - hoursAgo * 3600_000,
				ended_at: NOW - hoursAgo * 3600_000 + 10 * 60_000,
				payload: { volume_ml, contents: 'formula', leftover_ml: null }
			});
		app.entries = [
			bottle(2, 150),
			bottle(5, 170),
			/* yesterday's */
			bottle(20, 200),
			entry({ type: 'meal', occurred_at: NOW - 3600_000, payload: { foods: [] } }),
			entry({ type: 'meal', occurred_at: NOW - 4 * 3600_000, payload: { foods: [] } })
		];
		draw(LiveHeader, { onFilter: () => {} });
		expect(host.querySelector('.due-quiet span')?.textContent).toBe('320 ml · 2 meals');
	});

	it('says today beside a single figure, which could be the last bottle otherwise', () => {
		app.entries = [
			entry({ type: 'bottle_feed', occurred_at: NOW - 3600_000, payload: { volume_ml: 150, contents: 'formula', leftover_ml: null } })
		];
		draw(LiveHeader, { onFilter: () => {} });
		expect(host.querySelector('.due-quiet span')?.textContent).toBe('150 ml today');
	});

	it('counts the feeds of a day without a bottle, and says so before the first one', () => {
		draw(LiveHeader, { onFilter: () => {} });
		expect(host.querySelector('.due-quiet span')?.textContent).toBe('0 feeds today');
		app.entries = [
			entry({ type: 'breast_feed', occurred_at: NOW - 3600_000, ended_at: NOW - 50 * 60_000, payload: { side: 'left' } })
		];
		flushSync();
		expect(host.querySelector('.due-quiet span')?.textContent).toBe('1 feed today');
	});

	it('states the last poop, and no nappy count', () => {
		app.entries = [
			entry({ type: 'nappy', occurred_at: NOW - 3600_000, payload: { pee: true, poop: false, consistency: null, where: null } }),
			entry({ type: 'nappy', occurred_at: NOW - 7200_000, payload: { pee: true, poop: true, consistency: null, where: null } })
		];
		const text = draw(LiveHeader, { onFilter: () => {} });
		expect(text).not.toContain('nappies');
		expect(text).toContain('last poop today');
	});

	it('points the last poop at yesterday when today has none', () => {
		app.entries = [
			entry({ type: 'nappy', occurred_at: NOW - 26 * 3600_000, payload: { pee: false, poop: true, consistency: null, where: null } })
		];
		expect(draw(LiveHeader, { onFilter: () => {} })).toContain('last poop yesterday');
	});

	it('carries the age along with the name', () => {
		expect(draw(LiveHeader, { onFilter: () => {} })).toContain('Lina · 6 months');
	});

	it('marks both columns live while their sessions run — the bar, no extra word', () => {
		app.entries = [
			entry({ type: 'breast_feed', occurred_at: NOW - 10 * 60_000 }),
			entry({ type: 'sleep', occurred_at: NOW - 30 * 60_000 })
		];
		const text = draw(LiveHeader, { onFilter: () => {} });
		expect(text).not.toContain('running');
		expect(host.querySelectorAll('.live-cell[data-live="1"]')).toHaveLength(2);
	});

	it('hands the marker to the column that is next due once no session runs', () => {
		/* Feed due at 18:00, nap due at 17:30 — the nearer instant wins. */
		app.entries = [
			entry({ type: 'bottle_feed', occurred_at: NOW - 3600_000, ended_at: NOW - 50 * 60_000 }),
			entry({ type: 'sleep', occurred_at: NOW - 3 * 3600_000, ended_at: NOW - 30 * 60_000 })
		];
		draw(LiveHeader, { onFilter: () => {} });
		expect(host.querySelector('.live-cell[data-t="sleep"]')?.getAttribute('data-live')).toBe('1');
		expect(host.querySelector('.live-cell[data-t="feed"]')?.getAttribute('data-live')).toBe('0');
	});

	it('moves the marker to Feeding when the feed is the closer of the two', () => {
		/* Feed due at 16:20, nap due at 17:00. */
		app.entries = [
			entry({ type: 'bottle_feed', occurred_at: NOW - 2 * 3600_000 - 40 * 60_000, ended_at: NOW - 2 * 3600_000 }),
			entry({ type: 'sleep', occurred_at: NOW - 2 * 3600_000, ended_at: NOW - 3600_000 })
		];
		draw(LiveHeader, { onFilter: () => {} });
		expect(host.querySelector('.live-cell[data-t="feed"]')?.getAttribute('data-live')).toBe('1');
		expect(host.querySelector('.live-cell[data-t="sleep"]')?.getAttribute('data-live')).toBe('0');
	});
});

describe('the filter header', () => {
	it('stands open but unarmed with the teaching line, before any facet is on', () => {
		app.openFilter();
		const text = draw(FilterHeader, { onMore: () => {} });
		expect(text).toContain('Filter the log');
		expect(text).toContain('Everything');
		expect(text).toContain('pick a kind of entry, or search');
	});

	it('counts hits against the whole log once armed', () => {
		app.entries = [
			entry({ type: 'nappy', occurred_at: NOW - 3600_000, payload: { pee: true, poop: false, consistency: null, where: null } }),
			entry({ type: 'sleep', occurred_at: NOW - 7200_000, ended_at: NOW - 5400_000 })
		];
		app.openFilter({ types: ['nappy'], foodId: null, memberId: null, text: '', period: 'anytime' });
		const text = draw(FilterHeader, { onMore: () => {} });
		expect(text).toContain('Filtered');
		expect(text).toContain('Pee & poop');
		expect(text).toContain('1 of 2 entries');
	});

	it('clears the filter and closes when Clear is pressed', () => {
		app.openFilter({ types: ['nappy'], foodId: null, memberId: null, text: '', period: 'anytime' });
		draw(FilterHeader, { onMore: () => {} });
		(host.querySelector('.clear-btn') as HTMLButtonElement).click();
		flushSync();
		expect(app.filtered).toBe(false);
		expect(app.filterHeaderShown).toBe(false);
	});
});

describe('a timeline row', () => {
	it('reads a bottle feed with its volume, its milk and who logged it', () => {
		const row = entry({
			type: 'bottle_feed',
			occurred_at: NOW - 3600_000,
			payload: { volume_ml: 120, leftover_ml: null, contents: 'formula' }
		});
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('120 ml');
		expect(text).toContain('Formula');
		expect(text).toContain('Oma');
		expect(text).toContain('15:00');
	});

	it('reads a legacy bottle with a leftover as its intake alone — the "of" form is retired', () => {
		const row = entry({
			type: 'bottle_feed',
			occurred_at: NOW - 3600_000,
			payload: { volume_ml: 180, leftover_ml: 30, contents: 'breast_milk' }
		});
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('150 ml');
		expect(text).toContain('Breast milk');
		expect(text).not.toContain('of 180');
		expect(text).not.toContain('180 ml');
	});

	it('counts a started bottle down beside its Stop button', () => {
		const row = entry({
			type: 'bottle_feed',
			occurred_at: NOW - 20 * 60_000,
			payload: { volume_ml: 120, leftover_ml: null, contents: 'formula' }
		});
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('bottle 40m left');
		expect(text).toContain('Stop');
	});

	it('keeps counting past the stated hour rather than going quiet', () => {
		const row = entry({
			type: 'bottle_feed',
			occurred_at: NOW - 80 * 60_000,
			payload: { volume_ml: 120, leftover_ml: null, contents: 'formula' }
		});
		app.entries = [row];
		expect(draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} })).toContain('bottle 20m past');
	});

	it('draws no countdown on a bottle that has been stopped, or on a running breast feed', () => {
		const done = entry({
			type: 'bottle_feed',
			occurred_at: NOW - 20 * 60_000,
			ended_at: NOW - 5 * 60_000,
			payload: { volume_ml: 120, leftover_ml: null, contents: 'formula' }
		});
		app.entries = [done];
		expect(draw(TimelineRow, { entry: done, onopen: () => {}, onstop: () => {}, onawake: () => {} })).not.toMatch(/bottle \d+\w* (left|past)/);

		if (mounted) unmount(mounted as never, { outro: false });
		mounted = null;
		const breast = entry({ type: 'breast_feed', occurred_at: NOW - 20 * 60_000, payload: { side: 'left' } });
		app.entries = [breast];
		expect(draw(TimelineRow, { entry: breast, onopen: () => {}, onstop: () => {}, onawake: () => {} })).not.toMatch(/bottle \d+\w* (left|past)/);
	});

	it('offers She s awake on a running Sleep, not a bare Stop and no feed action', () => {
		const row = entry({ type: 'sleep', occurred_at: NOW - 6 * 3600_000 });
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('running');
		expect(text).toContain("She's awake");
		expect(text).not.toContain('Feed');
		expect(text).not.toContain('Stop');
		expect(host.querySelectorAll('.row-live-actions button')).toHaveLength(1);
	});

	it('counts a running Sleep up under its start time', () => {
		const row = entry({ type: 'sleep', occurred_at: NOW - 65 * 60_000 });
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('14:55');
		expect(host.querySelector('.row-dur')?.textContent).toBe('1h05');
	});

	it('leaves a running Feed without an elapsed figure — nothing depends on when it ended', () => {
		const row = entry({ type: 'breast_feed', occurred_at: NOW - 65 * 60_000, payload: { side: 'left' } });
		app.entries = [row];
		draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(host.querySelector('.row-dur')).toBeNull();
	});

	it('states both ends of a finished Sleep, with the duration underneath', () => {
		const row = entry({
			type: 'sleep',
			occurred_at: Date.parse('2026-08-17T11:45:00Z') /* 13:45 Berlin */,
			ended_at: Date.parse('2026-08-17T12:05:00Z') /* 14:05 Berlin */
		});
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('13:45 – 14:05');
		expect(host.querySelector('.row-dur')?.textContent).toBe('20m');
	});

	it('keeps the single clock time on a finished feed — only a Sleep states its end', () => {
		const row = entry({
			type: 'breast_feed',
			occurred_at: NOW - 3600_000 /* 15:00 Berlin */,
			ended_at: NOW - 40 * 60_000,
			payload: { side: 'left' }
		});
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('15:00');
		expect(text).not.toContain('–');
	});

	it('gives a Milestone an em dash where the clock time would be', () => {
		const row = entry({ type: 'milestone', occurred_at: NOW - 86_400_000, payload: { name: 'First tooth' } });
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('First tooth');
		expect(text).toContain('—');
		expect(text).not.toMatch(/\d\d:\d\d/);
	});

	it('says sleep feed on a Feed that overlaps a Sleep', () => {
		const sleep = entry({ type: 'sleep', occurred_at: NOW - 4 * 3600_000 });
		const feed = entry({ type: 'breast_feed', occurred_at: NOW - 2 * 3600_000, payload: { side: 'left' } });
		app.entries = [sleep, feed];
		expect(draw(TimelineRow, { entry: feed, onopen: () => {}, onstop: () => {}, onawake: () => {} })).toContain('sleep feed');
	});

	it('writes the Note out under the row while a filter is armed, and keeps it behind the icon otherwise', () => {
		const row = entry({
			type: 'nappy',
			occurred_at: NOW - 3600_000,
			note: 'a little red',
			payload: { pee: true, poop: false, consistency: null, where: null }
		});
		app.entries = [row];
		expect(draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} })).not.toContain('a little red');

		if (mounted) unmount(mounted as never, { outro: false });
		mounted = null;
		app.filter = { ...app.filter, types: ['nappy'] };
		expect(draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} })).toContain('a little red');
	});

	it('says how much of each Food she ate', () => {
		app.foods = [
			{ id: 'carrot', household_id: 'h1', name: 'Carrot', deleted_at: null },
			{ id: 'pear', household_id: 'h1', name: 'Pear', deleted_at: null },
			{ id: 'rice', household_id: 'h1', name: 'Rice', deleted_at: null }
		];
		const row = entry({
			type: 'meal',
			occurred_at: NOW - 3600_000,
			payload: {
				foods: [
					{ food_id: 'carrot', amount: 'lots', reaction: null },
					{ food_id: 'pear', amount: 'tasted', reaction: null },
					{ food_id: 'rice', amount: null, reaction: null }
				]
			}
		});
		app.entries = [row];
		draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(host.querySelector('.row-title')?.textContent?.trim()).toBe('Carrot (lots), Pear (tasted), Rice');
	});

	it('marks the free-text hit in the note that carries it', () => {
		const row = entry({
			type: 'nappy',
			occurred_at: NOW - 3600_000,
			note: 'blotches on her cheek',
			payload: { pee: true, poop: false, consistency: null, where: null }
		});
		app.entries = [row];
		app.filter = { ...app.filter, text: 'blotches' };
		draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(host.querySelector('mark')?.textContent).toBe('blotches');
	});
});

describe('a pee & poop row', () => {
	it('says the potty on the meta line, and stays silent about a nappy', () => {
		const potty = entry({
			type: 'nappy',
			occurred_at: NOW - 3600_000,
			payload: { pee: true, poop: false, consistency: null, where: 'potty' }
		});
		app.entries = [potty];
		let text = draw(TimelineRow, { entry: potty, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('Potty');

		if (mounted) unmount(mounted as never, { outro: false });
		mounted = null;
		host.innerHTML = '';

		/* The receptacle is the detail: a nappy on every row of a Household that
		   has never seen a potty is a word doing no work. */
		const nappy = entry({
			type: 'nappy',
			occurred_at: NOW - 3600_000,
			payload: { pee: true, poop: false, consistency: null, where: 'nappy' }
		});
		app.entries = [nappy];
		text = draw(TimelineRow, { entry: nappy, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).not.toContain('Nappy');
	});
});

describe('a tummy time row', () => {
	it('runs as a Live Session with a Stop button', () => {
		const row = entry({ type: 'tummy_time', occurred_at: NOW - 8 * 60_000 });
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('Tummy time');
		expect(text).toContain('running');
		expect(text).toContain('Stop');
		/* Not a Sleep: the Sleep row's two statements belong to a Sleep. */
		expect(text).not.toContain("She's awake");
	});

	it('states both ends and the duration once it is over', () => {
		const row = entry({
			type: 'tummy_time',
			occurred_at: NOW - 30 * 60_000,
			ended_at: NOW - 18 * 60_000
		});
		app.entries = [row];
		const text = draw(TimelineRow, { entry: row, onopen: () => {}, onstop: () => {}, onawake: () => {} });
		expect(text).toContain('15:30');
		expect(text).toContain('15:42');
		expect(text).toContain('12m');
		expect(text).not.toContain('running');
	});
});

describe('the fan', () => {
	const handlers = {
		onNappy: () => {},
		onSleep: () => {},
		onFeed: () => {},
		onMeasurement: () => {},
		onMilestone: () => {},
		onAwake: () => {},
		onTummyStart: () => {},
		onTummyEnd: () => {}
	};

	/* The fan's ceiling, in rows. jsdom does no layout, so this is arithmetic
	   over the constants in components.css rather than a measurement — which
	   is what makes it a trip-wire rather than a snapshot: it goes red when a
	   row is added, not when a pixel moves.

	   Measured in Chrome at 360x780 — a Galaxy S22, installed so there is no
	   browser chrome, the smallest screen the fan is known to work on
	   (issue 27):

	     .head ends at y=194; the bottom row ends at y=704
	     n * 54 + (n - 1) * 8 <= 510   ->   n <= 8, with 22px to spare

	   It was 6 before, and the two things that bought the other two rows were
	   the arc (74px, by opening in the FAB's band instead of above it) and
	   deleting Pico's inherited 16px button margin (80px across six rows). */
	const FAN_CEILING = 8;

	it('opens into six rows — one per form, not one per entry type (ADR-0035)', () => {
		draw(Fan, { asleep: false, tummyRunning: false, ...handlers });
		flushSync(() => (host.querySelector('.fab') as HTMLButtonElement).click());
		const items = [...host.querySelectorAll('.fan button')].map((b) => b.textContent?.trim() ?? '');
		/* Six rows carrying eight entry types: breast, bottle and meal all sit
		   behind the one *Feed* row. */
		expect(items).toHaveLength(6);
		expect(items.join(' ')).toContain('Pee & poop');
		expect(items.join(' ')).toContain('Sleep');
		expect(items.join(' ')).toContain('Feed');
		expect(items.join(' ')).toContain('Tummy time');
		/* Pee and Poop are fields on the nappy form now, not rows (ADR-0028). */
		const labels = [...host.querySelectorAll('.fan .fan-main')].map((el) => el.textContent?.trim() ?? '');
		expect(labels).not.toContain('Pee');
		expect(labels).not.toContain('Poop');
	});

	it('hands the nappy row to the form and closes, like every other writing row', () => {
		let opened = false;
		draw(Fan, { asleep: false, tummyRunning: false, ...handlers, onNappy: () => (opened = true) });
		flushSync(() => (host.querySelector('.fab') as HTMLButtonElement).click());
		flushSync(() =>
			[...host.querySelectorAll<HTMLButtonElement>('.fan button')]
				.find((b) => b.textContent?.includes('Pee & poop'))
				?.click()
		);
		expect(opened).toBe(true);
		expect(host.querySelector('.fan')).toBeNull();
	});

	it('offers to end the stretch instead of starting one while tummy time runs', () => {
		draw(Fan, { asleep: false, tummyRunning: true, ...handlers });
		flushSync(() => (host.querySelector('.fab') as HTMLButtonElement).click());
		const labels = [...host.querySelectorAll('.fan .fan-main')].map((el) => el.textContent?.trim() ?? '');
		expect(labels).toContain('Off her tummy');
		expect(labels).not.toContain('Tummy time');
	});

	it('reflows while a Sleep runs: She s awake takes the Sleep row and Feed stays plain', () => {
		draw(Fan, { asleep: true, tummyRunning: false, ...handlers });
		flushSync(() => (host.querySelector('.fab') as HTMLButtonElement).click());
		const labels = [...host.querySelectorAll('.fan .fan-main')].map((el) => el.textContent?.trim() ?? '');
		expect(labels).toContain("She's awake");
		expect(labels).toContain('Feed');
		/* No "Sleep" to start twice, and no second feed wording: a Feed logged
		   inside a Sleep is a Sleep Feed on the timeline, nothing more to pick. */
		expect(labels).not.toContain('Sleep');
		expect(labels).toHaveLength(6);
	});

	it.each([
		['idle', { asleep: false, tummyRunning: false }],
		['asleep', { asleep: true, tummyRunning: false }],
		['on her tummy', { asleep: false, tummyRunning: true }],
		['asleep and on her tummy', { asleep: true, tummyRunning: true }]
	])('stays inside the fan ceiling while %s', (_what, state) => {
		draw(Fan, { ...state, ...handlers });
		flushSync(() => (host.querySelector('.fab') as HTMLButtonElement).click());
		const rows = host.querySelectorAll('.fan button').length;
		expect(rows).toBeLessThanOrEqual(FAN_CEILING);
	});

	it('curves around the FAB: the row at the thumb swings clear, the top row sits flush', () => {
		draw(Fan, { asleep: false, tummyRunning: false, ...handlers });
		flushSync(() => (host.querySelector('.fab') as HTMLButtonElement).click());
		/* DOM order is top-to-bottom, so the offsets run from flush-right down
		   to fully swung-out — strictly, or the curve has a kink in it. */
		const dx = [...host.querySelectorAll<HTMLElement>('.fan button')].map((b) =>
			parseFloat(b.style.getPropertyValue('--dx'))
		);
		expect(dx).toHaveLength(6);
		expect(dx[0]).toBe(0);
		expect(dx.at(-1)).toBe(-74);
		/* Clears the 62px button with room to spare, or the bottom row lands
		   on top of the thing that opened it. */
		expect(Math.abs(dx.at(-1) as number)).toBeGreaterThan(62);
		for (let i = 1; i < dx.length; i += 1) expect(dx[i]).toBeLessThan(dx[i - 1]);
	});
});

describe('the time sheet', () => {
	it('opens prefilled with the current wall time in the Household Zone', () => {
		draw(TimeSheet, { title: 'Fell asleep', onsave: () => {}, onclose: () => {} });
		expect(host.querySelector<HTMLInputElement>('input[type="time"]')?.value).toBe('16:00');
	});

	it('hands the typed wall time back on save — the caller decides what instant it means', () => {
		let saved: string | null = null;
		draw(TimeSheet, { title: "She's awake", onsave: (t: string) => (saved = t), onclose: () => {} });
		const input = host.querySelector<HTMLInputElement>('input[type="time"]');
		if (!input) throw new Error('no time input');
		input.value = '15:40';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync(() => host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click());
		expect(saved).toBe('15:40');
	});

	it('offers a start the date behind a chip, and hands it back', () => {
		let saved: [string, string | null] | null = null;
		draw(TimeSheet, { title: 'Fell asleep', dated: true, onsave: (t: string, d: string | null) => (saved = [t, d]), onclose: () => {} });
		flushSync();
		const chip = host.querySelector<HTMLButtonElement>('button[aria-label="Add a date"]');
		if (!chip) throw new Error('no date chip');
		flushSync(() => chip.click());
		const input = host.querySelector<HTMLInputElement>('input[type="date"]');
		expect(input?.value).toBe('2026-08-17');
		if (!input) throw new Error('no date input');
		input.value = '2026-08-15';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync(() => host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click());
		expect(saved).toEqual(['16:00', '2026-08-15']);
	});

	it('asks an end for no date: it follows from the start', () => {
		draw(TimeSheet, { title: "She's awake", onsave: () => {}, onclose: () => {} });
		flushSync();
		expect(host.querySelector('button[aria-label="Add a date"]')).toBeNull();
	});

	/* The test Device runs on UTC, the Household on Berlin (ADR-0048). */
	it('names the clock a time is read on while the Device is elsewhere', () => {
		const text = draw(TimeSheet, { title: 'Fell asleep', onsave: () => {}, onclose: () => {} });
		expect(text).toContain('Time (Central European Time)');
	});

	it('names no clock while the Device is where the Household is', () => {
		app.household = { ...household, zone: deviceZone() };
		const text = draw(TimeSheet, { title: 'Fell asleep', onsave: () => {}, onclose: () => {} });
		expect(text).toContain('Time');
		expect(text).not.toContain('Time (');
	});
});

describe('the zone banner', () => {
	it('asks to switch caretaking to a time zone, and says whose clock the times are on until then', () => {
		const text = draw(ZoneBanner, { zone: 'Europe/Bucharest' });
		expect(text).toContain('Switch caretaking to Eastern European Time?');
		expect(text).toContain('every time is shown and typed in Central European Time');
		expect(text).toContain('Keep Central European Time');
	});
});

describe('the stale-Sleep banner', () => {
	it('asks once, and offers a wake time rather than acting on its own', () => {
		const sleep = entry({ type: 'sleep', occurred_at: NOW - 15 * 3600_000 });
		app.entries = [sleep];
		const text = draw(StaleBanner, { sleep });
		expect(text).toContain('Is she still asleep?');
		expect(text).toContain('She woke at');
		expect(text).toContain('Still asleep');
	});
});

describe('a stats card', () => {
	it('states its numbers as text, with the bars as the secondary read', () => {
		const entries = [
			entry({ type: 'nappy', occurred_at: NOW - 86_400_000, payload: { pee: true, poop: false, consistency: null, where: null } }),
			entry({ type: 'nappy', occurred_at: NOW - 3600_000, payload: { pee: true, poop: true, consistency: null, where: null } })
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		const text = draw(StatCard, { card });
		expect(text).toContain('Pee & poop');
		expect(text).toContain('1 pee · 1 poop');
		/* Every day is a tap target, but only the days with something on them
		   draw a bar: a stub on an empty day reads as a nappy she did not have. */
		expect(host.querySelectorAll('.bar-hit')).toHaveLength(8);
		expect(host.querySelectorAll('.bar')).toHaveLength(2);
		expect(host.querySelector('.bar[data-today="1"]')).not.toBeNull();
	});

	it('draws Feeds as what she drank once a bottle exists, and averages the same', () => {
		const entries = [
			entry({
				type: 'bottle_feed',
				occurred_at: NOW - 3600_000,
				payload: { volume_ml: 150, leftover_ml: null, contents: 'formula' }
			}),
			entry({
				type: 'bottle_feed',
				occurred_at: NOW - 86_400_000,
				payload: { volume_ml: 100, leftover_ml: null, contents: 'formula' }
			})
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		const text = draw(StatCard, { card });
		/* The axis is millilitres, not feeds: the ceiling is the next even 50 ml
		   above the tallest day. */
		expect(text).toContain('200 ml');
		const today = host.querySelector<HTMLElement>('.bar[data-today="1"]');
		expect(today?.style.height).toBe('75%');
		/* The average is millilitres too — how many times she fed on an average
		   day is not a fact anybody acts on. */
		expect(text).toContain('150 ml today · 100 ml avg');
		expect(text).not.toContain('avg feeds');
		expect(text).not.toContain('1 avg');
	});

	it('labels the axis with an even ceiling and its half', () => {
		const entries = [
			entry({ type: 'nappy', occurred_at: NOW - 3600_000, payload: { pee: true, poop: false, consistency: null, where: null } }),
			entry({ type: 'nappy', occurred_at: NOW - 7200_000, payload: { pee: true, poop: false, consistency: null, where: null } }),
			entry({ type: 'nappy', occurred_at: NOW - 10_800_000, payload: { pee: true, poop: false, consistency: null, where: null } })
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		draw(StatCard, { card });
		/* Three nappies today: the ceiling rounds up to 4 so the half tick is
		   a whole number. */
		const ticks = [...host.querySelectorAll('.gridline span')].map((s) => s.textContent);
		expect(ticks).toEqual(['4', '2']);
	});

	it('reads a tapped day back as a sentence, and lets go on the second tap', () => {
		const entries = [
			entry({ type: 'nappy', occurred_at: NOW - 86_400_000, payload: { pee: true, poop: false, consistency: null, where: null } }),
			entry({ type: 'nappy', occurred_at: NOW - 3600_000, payload: { pee: true, poop: true, consistency: null, where: null } })
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		draw(StatCard, { card });
		const hits = host.querySelectorAll<HTMLButtonElement>('.bar-hit');
		expect(hits).toHaveLength(8);
		flushSync(() => hits[6]?.click()); /* yesterday, 16 Aug */
		const detail = host.querySelector('.bar-detail');
		expect(detail?.textContent).toContain('Aug');
		expect(detail?.textContent).toContain(': 1');
		flushSync(() => hits[6]?.click());
		expect(host.querySelector('.bar-detail')).toBeNull();
	});

	it('draws a Sleep day as the two things it is, and names both', () => {
		const entries = [
			entry({ type: 'sleep', occurred_at: NOW - 3 * 3600_000, ended_at: NOW - 3600_000 }) /* nap, 2h */
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		const text = draw(StatCard, { card });
		/* Today's split in words, and the key that names the two hues. */
		expect(text).toContain('0m night · 2h naps today');
		expect(host.querySelectorAll('.bar-key span')).toHaveLength(2);
		/* One column, drawn as its one part: an empty half draws nothing. */
		const parts = host.querySelectorAll<HTMLElement>('.bar-stack .bar-part');
		expect(parts).toHaveLength(1);
		expect(parts[0].dataset.t).toBe('nap');
	});

	it('reads a tapped Sleep day back with its split', () => {
		const entries = [
			entry({ type: 'sleep', occurred_at: NOW - 3 * 3600_000, ended_at: NOW - 3600_000 })
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		draw(StatCard, { card });
		flushSync(() => host.querySelectorAll<HTMLButtonElement>('.bar-hit')[7]?.click()); /* today */
		expect(host.querySelector('.bar-detail')?.textContent).toBe('Today: 2h · 0m night · 2h naps');
	});

	it('states a tapped Feeds day with what she drank', () => {
		const entries = [
			entry({
				type: 'bottle_feed',
				occurred_at: NOW - 3600_000,
				payload: { volume_ml: 120, leftover_ml: null, contents: 'formula' }
			}),
			entry({
				type: 'bottle_feed',
				occurred_at: NOW - 7200_000,
				payload: { volume_ml: 90, leftover_ml: null, contents: 'formula' }
			})
		];
		const [card] = statsFor({ entries, babyId: 'b1', now: NOW, dayStart: '05:00', zone: BERLIN, night: null });
		draw(StatCard, { card });
		flushSync(() => host.querySelectorAll<HTMLButtonElement>('.bar-hit')[7]?.click()); /* today */
		expect(host.querySelector('.bar-detail')?.textContent).toBe('Today: 2 · 210 ml');
	});
});

describe('a growth card', () => {
	const measure = (at: number, weight_g: number | null, height_mm: number | null = null) =>
		entry({ type: 'measurement', occurred_at: at, payload: { weight_g, height_mm, head_mm: null } });

	it('states the latest measurement, the gain, and every point behind it', () => {
		app.entries = [
			measure(Date.parse('2026-02-17T09:00:00Z'), 3400, 510),
			measure(Date.parse('2026-08-10T09:00:00Z'), 8000, 690)
		];
		const [weightSeries, heightSeries] = growthFor({ entries: app.entries, babyId: 'b1' });
		const text = draw(GrowthCard, { series: weightSeries });
		expect(text).toContain('8.00 kg');
		expect(text).toContain('+4.60 kg since');
		/* The whole series is readable, not only the drawing. */
		expect(host.querySelectorAll('ul.sr-only li')).toHaveLength(2);
		expect(heightSeries.kind).toBe('height');
	});

	it('names the head circumference card', () => {
		app.entries = [
			entry({ type: 'measurement', occurred_at: Date.parse('2026-08-10T09:00:00Z'), payload: { weight_g: null, height_mm: null, head_mm: 412 } })
		];
		const [series] = growthFor({ entries: app.entries, babyId: 'b1' });
		const text = draw(GrowthCard, { series });
		expect(text).toContain('Head');
		expect(text).toContain('41.2 cm');
	});

	it('says nothing about a change when there is only one measurement', () => {
		app.entries = [measure(Date.parse('2026-08-10T09:00:00Z'), 8000)];
		const [series] = growthFor({ entries: app.entries, babyId: 'b1' });
		draw(GrowthCard, { series });
		expect(host.querySelector('.card-delta')).toBeNull();
		expect(host.querySelectorAll('.growth-span span')).toHaveLength(1);
	});
});

describe('the day grid', () => {
	const today = '2026-08-17';
	/* One key is still a legal window — the geometry does not care how many
	   columns it draws, and a single one keeps these assertions about what a
	   column *says* rather than about how a week lays out. */
	const gridProps = (keys = [today]) => ({ keys, view: 'week' as const });
	const bottle = (from: number, to: number, ml: number, contents: BottleContents = 'formula') =>
		entry({
			type: 'bottle_feed',
			occurred_at: from,
			ended_at: to,
			payload: { volume_ml: ml, leftover_ml: null, contents }
		});

	const M = 60_000;
	/* 13:00 Berlin, inside the 2026-08-17 bucket. */
	const noon = Date.parse('2026-08-17T11:00:00Z');

	it('draws a lone bottle as itself', () => {
		app.entries = [bottle(noon, noon + 15 * M, 120)];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Bottle · Formula · 120 ml');
	});

	it('sums two bottles of the same milk into one bigger feeding', () => {
		app.entries = [bottle(noon, noon + 10 * M, 60), bottle(noon + 15 * M, noon + 25 * M, 80)];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Bottle · Formula · 140 ml');
		/* One figure, not two joined by a plus. */
		expect(text).not.toContain('60 ml');
		expect(text).not.toContain('+');
		expect(host.querySelectorAll('.daygrid-over .block')).toHaveLength(1);
	});

	it('says Bottle once across a stretch of bottles', () => {
		app.entries = [bottle(noon, noon + 10 * M, 60, 'breast_milk'), bottle(noon + 15 * M, noon + 25 * M, 80)];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Bottle · Breast milk · 60 ml + Formula · 80 ml');
	});

	it('says Breast once across a stretch of breasts', () => {
		app.entries = [
			entry({ type: 'breast_feed', occurred_at: noon, ended_at: noon + 8 * M, payload: { side: 'left' } }),
			entry({ type: 'breast_feed', occurred_at: noon + 13 * M, ended_at: noon + 22 * M, payload: { side: 'right' } })
		];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Breast · Left + Right');
	});

	it('says it again when the other kind interrupts', () => {
		app.entries = [
			bottle(noon, noon + 8 * M, 90),
			entry({ type: 'breast_feed', occurred_at: noon + 12 * M, ended_at: noon + 20 * M, payload: { side: 'left' } }),
			bottle(noon + 25 * M, noon + 33 * M, 60, 'breast_milk')
		];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Bottle · Formula · 90 ml + Breast · Left + Bottle · Breast milk · 60 ml');
	});

	it('keeps the word when a bottle has nothing else to call itself by', () => {
		/* A bare "120 ml" after another bottle would read as more of the same
		   milk, which is exactly what nobody recorded. */
		app.entries = [
			bottle(noon, noon + 8 * M, 90),
			entry({
				type: 'bottle_feed',
				occurred_at: noon + 13 * M,
				ended_at: noon + 22 * M,
				payload: { volume_ml: 120, leftover_ml: null, contents: null }
			})
		];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Bottle · Formula · 90 ml + Bottle · 120 ml');
	});

	it('states a genuine Combined Feed as the handover it was', () => {
		app.entries = [
			entry({ type: 'breast_feed', occurred_at: noon, ended_at: noon + 10 * M, payload: { side: 'left' } }),
			bottle(noon + 15 * M, noon + 25 * M, 90)
		];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Breast · Left + Bottle · Formula · 90 ml');
	});

	it('leaves feeds beyond the round gap as separate feedings', () => {
		app.entries = [bottle(noon, noon + 10 * M, 60), bottle(noon + 60 * M, noon + 70 * M, 80)];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('Bottle · Formula · 60 ml');
		expect(text).toContain('Bottle · Formula · 80 ml');
		expect(host.querySelectorAll('.daygrid-over .block')).toHaveLength(2);
	});

	it('names a Sleep by how long it ran, and draws the hour axis', () => {
		app.entries = [entry({ type: 'sleep', occurred_at: noon, ended_at: noon + 95 * M })];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('1h35');
		expect(host.querySelectorAll('.daygrid-hour')).toHaveLength(24);
	});

	it('says which of its two faces a Sleep is, and paints it that way', () => {
		/* Colour is never the only channel: the block wears the Nap hue and the
		   column's hidden list says the word. */
		app.entries = [entry({ type: 'sleep', occurred_at: noon, ended_at: noon + 95 * M })];
		const text = draw(DayGrid, gridProps());
		expect(text).toContain('nap');
		expect(host.querySelector('.daygrid-ground .block')?.getAttribute('data-t')).toBe('nap');
	});

	it('calls the Sleep that crosses the Day Start a night', () => {
		const night = Date.parse('2026-08-16T20:00:00Z'); /* 22:00 Berlin */
		app.entries = [entry({ type: 'sleep', occurred_at: night, ended_at: night + 8 * 60 * M })];
		const text = draw(DayGrid, gridProps(['2026-08-16', today]));
		expect(text).toContain('night');
		expect(host.querySelector('.daygrid-ground .block')?.getAttribute('data-t')).toBe('sleep');
	});

	it('leaves measurements to the caller — the grid draws what it is given', () => {
		app.entries = [
			entry({ type: 'measurement', occurred_at: noon, payload: { weight_g: 6400, height_mm: 645, head_mm: null } })
		];
		draw(DayGrid, { ...gridProps(), facets: ['feed', 'sleep', 'nappy', 'meal', 'tummy', 'milestone'] as const });
		expect(host.querySelectorAll('.daygrid-marks .mark')).toHaveLength(0);
	});

	it('gives a column a hidden list of everything in it', () => {
		app.entries = [
			bottle(noon, noon + 10 * M, 60),
			entry({ type: 'nappy', occurred_at: noon + 30 * M, payload: { pee: true, poop: false, consistency: null, where: null } })
		];
		draw(DayGrid, gridProps());
		const list = host.querySelector('.daygrid-col ul.sr-only');
		expect(list?.querySelectorAll('li')).toHaveLength(2);
		expect(list?.textContent).toContain('13:00');
	});
});

describe('the replica the components read', () => {
	it('opens on a jsdom IndexedDB, so these tests exercise the real store', async () => {
		const db = new ReplicaDb('render-test');
		await db.open();
		expect(db.isOpen()).toBe(true);
		await db.delete();
	});
});
