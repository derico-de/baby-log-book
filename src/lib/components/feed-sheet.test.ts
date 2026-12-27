/* The feed sheet's bottle behavior: the Device-set opening state (issue 21)
   and the Intake field with its presets and leftover affordance (issue 22,
   ADR-0018). Mounted like the other component tests; interactions are real
   clicks and change events, and the save path writes through a real replica. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { app } from '$client/state.svelte';
import { ReplicaDb } from '$client/db';
import { logBreastFeed, startSleep } from '$client/mutate';
import type { Writer } from '$client/mutate';
import type { Baby, BottleFeedPayload, Entry, Food, Household, MealPayload, MemberRecord } from '$domain/types';
import FeedSheet from './FeedSheet.svelte';
import { landed } from './test-wait';

const BERLIN = 'Europe/Berlin';
const NOW = Date.parse('2026-08-17T14:00:00Z');

const household: Household = { id: 'h1', name: 'Zuhause', day_start: '05:00', zone: BERLIN, night_start: null, feed_notice_s: 0, sleep_notice_s: 0, caregiving: true };
const baby: Baby = { id: 'b1', household_id: 'h1', name: 'Lina', birth_date: '2026-02-17', deleted_at: null };
const mum: MemberRecord = {
	id: 'mum',
	household_id: 'h1',
	display_name: 'Mum',
	role: 'parent',
	kind: 'person',
	removed_at: null,
	locale: 'en'
};

let host: HTMLElement;
let mounted: Record<string, unknown> | null = null;
let closed = 0;

function open(asleep = false): void {
	closed = 0;
	mounted = mount(FeedSheet, {
		target: host,
		props: { asleep, onclose: () => (closed += 1) }
	}) as Record<string, unknown>;
	flushSync();
}

function tab(label: string): HTMLButtonElement {
	const found = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
		(b) => b.textContent?.trim() === label
	);
	if (!found) throw new Error(`no tab labelled ${label}`);
	return found;
}

function fieldInput(labelText: string): HTMLInputElement {
	const label = [...host.querySelectorAll('label')].find((l) => l.textContent?.includes(labelText));
	const input = label?.querySelector('input');
	if (!input) throw new Error(`no field labelled ${labelText}`);
	return input;
}

function presets(): HTMLButtonElement[] {
	return [...host.querySelectorAll<HTMLButtonElement>('.amounts button')];
}

function tapPreset(startsWith: string): void {
	const button = presets().find((b) => (b.textContent?.trim() ?? '').startsWith(startsWith));
	if (!button) throw new Error(`no preset starting with ${startsWith}`);
	button.click();
	flushSync();
}

function confirmLeftover(value: string): void {
	const input = fieldInput('Left in the bottle');
	input.value = value;
	input.dispatchEvent(new Event('change', { bubbles: true }));
	flushSync();
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	localStorage.clear();
	app.household = household;
	app.babies = [baby];
	app.members = [mum];
	app.foods = [];
	app.targets = [];
	app.entries = [];
	app.now = NOW;
	app.identity = { memberId: 'mum', householdId: 'h1', role: 'parent', displayName: 'Mum' };
	app.selectedBabyId = 'b1';
});

afterEach(() => {
	if (mounted) unmount(mounted as never, { outro: false });
	mounted = null;
	host.remove();
});

describe('how the feed sheet opens', () => {
	it('opens on Breast with breast-milk contents when nothing is stored — exactly the old behavior', () => {
		open();
		expect(tab('Breast').getAttribute('aria-selected')).toBe('true');
		tab('Bottle').click();
		flushSync();
		expect(tab('Breast milk').getAttribute('aria-selected')).toBe('true');
		expect(tab('Formula').getAttribute('aria-selected')).toBe('false');
	});

	it('opens on Bottle with Formula preselected when the Device Setting says so', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		open();
		expect(tab('Bottle').getAttribute('aria-selected')).toBe('true');
		expect(tab('Formula').getAttribute('aria-selected')).toBe('true');
	});

	it('opens on Bottle with Breast milk for the third state', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_breast_milk');
		open();
		expect(tab('Bottle').getAttribute('aria-selected')).toBe('true');
		expect(tab('Breast milk').getAttribute('aria-selected')).toBe('true');
	});

	it('treats a different choice in the sheet as session-local — the stored default is untouched', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		open();
		tab('Breast milk').click();
		flushSync();
		expect(tab('Breast milk').getAttribute('aria-selected')).toBe('true');
		expect(localStorage.getItem('blb.feedingDefault')).toBe('bottle_formula');
	});

	it('renders contents as a two-button row, with no select left in the sheet', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_breast_milk');
		open();
		expect(host.querySelector('select')).toBeNull();
		// Other stays a domain value for old entries, but is not offered here.
		expect([...host.querySelectorAll('[role="tab"]')].map((b) => b.textContent?.trim())).not.toContain('Other');
	});
});

describe('the Intake field and its presets (ADR-0018)', () => {
	it('speaks water measures under formula, and tapping one writes the final volume', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		open();
		expect(presets().map((b) => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
			'60 → 70',
			'90 → 100',
			'120 → 135',
			'150 → 170',
			'180 → 200',
			'210 → 235',
			'240 → 270',
			'270 → 305'
		]);
		tapPreset('150');
		expect(fieldInput('Intake').value).toBe('170');
	});

	it('keeps the plain list under breast milk — what is poured is what is drinkable', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_breast_milk');
		open();
		tapPreset('150');
		expect(fieldInput('Intake').value).toBe('150');
	});

	it('subtracts a confirmed leftover from the Intake once, clears itself, and clamps at zero', () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		open();
		tapPreset('150');
		confirmLeftover('40');
		expect(fieldInput('Intake').value).toBe('130');
		expect(fieldInput('Left in the bottle').value).toBe('');
		confirmLeftover('10');
		expect(fieldInput('Intake').value).toBe('120');
		confirmLeftover('500');
		expect(fieldInput('Intake').value).toBe('0');
	});
});

describe('what a save writes', () => {
	let db: ReplicaDb;
	let names = 0;

	beforeEach(async () => {
		names += 1;
		db = new ReplicaDb(`feed-sheet-test-${names}`);
		const writer: Writer = {
			db,
			householdId: 'h1',
			memberId: 'mum',
			mergeAt: () => NOW,
			now: () => NOW,
			kick: () => {}
		};
		app.log = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.log;
	});

	afterEach(async () => {
		delete (app as unknown as Record<string, unknown>).log;
		await db.delete();
	});

	it('stores the untouched default as a formula bottle with the field value and no leftover', async () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		open();
		tapPreset('150');
		host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click();
		await landed(async () => (await db.entries.count()) === 1);
		const rows = await db.entries.toArray();
		expect(rows).toHaveLength(1);
		expect(rows[0].type).toBe('bottle_feed');
		expect(rows[0].payload as BottleFeedPayload).toEqual({
			volume_ml: 170,
			leftover_ml: null,
			contents: 'formula'
		});
	});

	it('saves a breast feed with no duration as a running timer, started at the sheet’s time field', async () => {
		open();
		const time = fieldInput('Time');
		time.value = '15:40'; /* 20 minutes before NOW, Berlin */
		time.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click();
		await landed(async () => (await db.entries.count()) === 1);
		const rows = await db.entries.toArray();
		expect(rows).toHaveLength(1);
		expect(rows[0].type).toBe('breast_feed');
		expect(rows[0].occurred_at).toBe(NOW - 20 * 60_000);
		expect(rows[0].ended_at).toBeNull();
	});
});

/* A Baby eats one thing at a time: a new feeding ends a running Feed at the
   new one's Occurred At — the formula after the breast stops the breast timer. */
describe('one feed at a time', () => {
	let db: ReplicaDb;
	let writer: Writer;
	let names = 0;

	beforeEach(() => {
		names += 1;
		db = new ReplicaDb(`feed-sheet-running-${names}`);
		/* The merge clock ticks: a real Device's later revision carries a later
		   merge_at, and the fold breaks a frozen-clock tie by random id. */
		let tick = 0;
		writer = { db, householdId: 'h1', memberId: 'mum', mergeAt: () => NOW + ++tick, now: () => NOW, kick: () => {} };
		app.log = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.log;
		app.edit = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.edit;
	});

	afterEach(async () => {
		delete (app as unknown as Record<string, unknown>).log;
		delete (app as unknown as Record<string, unknown>).edit;
		await db.delete();
	});

	/** Seeds a breast timer through the real write path and mirrors the replica
	    into the app state the sheet reads. */
	async function startBreastTimer(at: number): Promise<string> {
		const id = await logBreastFeed(writer, { babyId: 'b1', occurredAt: at, side: 'left' });
		app.entries = await db.entries.toArray();
		return id;
	}

	it('saving a bottle while a breast feed runs ends it at the bottle’s Occurred At, and says so', async () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		const runningId = await startBreastTimer(NOW - 10 * 60_000);
		open();
		expect(host.textContent).toContain('ends the running feed at');
		tapPreset('150');
		host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click();
		await landed(async () => (await db.entries.count()) === 2);
		const running = await db.entries.get(runningId);
		expect(running?.ended_at).toBe(NOW);
	});

	it('leaves the running feed alone when the new one is back-dated before it', async () => {
		localStorage.setItem('blb.feedingDefault', 'bottle_formula');
		const runningId = await startBreastTimer(NOW - 10 * 60_000);
		open();
		// The running feed started 15:50 Berlin; 15:00 predates it — a separate,
		// earlier feed, so the sheet neither warns nor writes an end.
		const timeInput = fieldInput('Time');
		timeInput.value = '15:00';
		timeInput.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		expect(host.textContent).not.toContain('ends the running feed at');
		tapPreset('150');
		host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click();
		await landed(async () => (await db.entries.count()) === 2);
		const running = await db.entries.get(runningId);
		expect(running?.ended_at).toBeNull();
	});

	it('saving a second open-ended feed ends the first and leaves only the new one running', async () => {
		const runningId = await startBreastTimer(NOW - 10 * 60_000);
		open();
		host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click();
		await landed(async () => (await db.entries.count()) === 2);
		const rows = await db.entries.toArray();
		expect(rows.find((r) => r.id === runningId)?.ended_at).toBe(NOW);
		const stillRunning = rows.filter((r) => r.ended_at == null);
		expect(stillRunning).toHaveLength(1);
		expect(stillRunning[0].id).not.toBe(runningId);
	});
});

/* Food mode writes through the same replica as the other modes. The foods list
   the sheet holds is a reactive proxy, and IndexedDB's structured clone refuses
   a Proxy — so the save path must hand over plain objects, or every Meal save
   throws before anything lands. fake-indexeddb refuses proxies the same way,
   which is what lets these tests stand guard. */
describe('food mode', () => {
	let db: ReplicaDb;
	let writer: Writer;
	let names = 0;

	beforeEach(() => {
		names += 1;
		db = new ReplicaDb(`feed-sheet-food-${names}`);
		let tick = 0;
		writer = { db, householdId: 'h1', memberId: 'mum', mergeAt: () => NOW + ++tick, now: () => NOW, kick: () => {} };
		app.log = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.log;
		app.edit = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.edit;
	});

	afterEach(async () => {
		delete (app as unknown as Record<string, unknown>).log;
		delete (app as unknown as Record<string, unknown>).edit;
		await db.delete();
	});

	const settle = landed;

	function openFood(asleep = false): void {
		open(asleep);
		tab('Food').click();
		flushSync();
	}

	/** Puts Foods in the catalogue, and a Meal in the log for each group, the
	    first group eaten last. */
	function known(names: string[], ...eaten: string[][]): void {
		app.foods = names.map((name): Food => ({ id: `f-${name}`, household_id: 'h1', name, deleted_at: null }));
		app.entries = eaten.map(
			(meal, index) =>
				({
					id: `past-${index}`,
					household_id: 'h1',
					baby_id: 'b1',
					type: 'meal',
					occurred_at: NOW - (index + 1) * 60 * 60_000,
					ended_at: null,
					recording_zone: BERLIN,
					note: null,
					payload: { foods: meal.map((name) => ({ food_id: `f-${name}`, amount: null, reaction: null })) },
					logged_by: 'mum',
					logged_at: NOW,
					edited_by: null,
					edited_at: null,
					deleted_at: null,
					merged_into: null
				}) as Entry
		);
	}

	function type(text: string): void {
		const input = fieldInput('Add a food');
		input.value = text;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
	}

	function press(key: string): void {
		fieldInput('Add a food').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
		flushSync();
	}

	const texts = (selector: string) =>
		[...host.querySelectorAll(selector)].map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
	const chips = () => texts('.known .chip');
	const answers = () => texts('[role="option"]');
	const onTheMeal = () => texts('.plate .name');

	function tap(label: string): void {
		const button = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
			(b) => (b.getAttribute('aria-label') ?? b.textContent?.replace(/\s+/g, ' ').trim()) === label
		);
		if (!button) throw new Error(`no button labelled ${label}`);
		button.click();
		flushSync();
	}

	/** Types a new Food's name and taps the offer to add it. */
	function addNewFood(name: string): void {
		type(name);
		tap(`Add “${name}”`);
	}

	const savedMeal = async () => {
		await settle(async () => (await db.entries.toArray()).some((e) => e.type === 'meal'));
		return (await db.entries.toArray()).find((e) => e.type === 'meal')?.payload as MealPayload | undefined;
	};

	function save(): void {
		host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.click();
	}

	async function seedRunningSleep(at: number): Promise<string> {
		const id = await startSleep(writer, { babyId: 'b1', occurredAt: at });
		app.entries = await db.entries.toArray();
		return id;
	}

	it('saves a Meal with the picked Food and amount, as plain data the replica accepts', async () => {
		openFood();
		addNewFood('Banane');
		tap('Lots');
		save();
		await settle(async () => (await db.entries.toArray()).some((e) => e.type === 'meal'));
		const foods = await db.foods.toArray();
		expect(foods).toHaveLength(1);
		expect(foods[0].name).toBe('Banane');
		const meal = (await db.entries.toArray()).find((e) => e.type === 'meal');
		expect(meal).toBeDefined();
		expect((meal?.payload as MealPayload).foods).toEqual([
			{ food_id: foods[0].id, amount: 'lots', reaction: null }
		]);
	});

	it('back-dated before the running Sleep, a Meal leaves the Sleep running — she ate, then went down', async () => {
		const sleepId = await seedRunningSleep(NOW - 30 * 60_000); /* 15:30 Berlin */
		openFood(true);
		addNewFood('Brei');
		const time = fieldInput('Time');
		time.value = '15:00'; /* before she went down */
		time.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		expect(host.textContent).not.toContain('marked awake from');
		save();
		await settle(async () => (await db.entries.toArray()).some((e) => e.type === 'meal'));
		const sleep = await db.entries.get(sleepId);
		expect(sleep?.ended_at).toBeNull();
		const meal = (await db.entries.toArray()).find((e) => e.type === 'meal');
		expect(meal?.occurred_at).toBe(NOW - 60 * 60_000);
	});

	it('inside the running Sleep, a Meal marks her awake at its Occurred At, and says so beforehand', async () => {
		const sleepId = await seedRunningSleep(NOW - 30 * 60_000);
		openFood(true);
		addNewFood('Brei');
		expect(host.textContent).toContain('marked awake from');
		save();
		await settle(async () => (await db.entries.get(sleepId))?.ended_at != null);
		const sleep = await db.entries.get(sleepId);
		expect(sleep?.ended_at).toBe(NOW);
	});

	describe('with nothing typed', () => {
		const CATALOGUE = ['Apfel', 'Birne', 'Couscous', 'Dattel', 'Erbsen', 'Feige', 'Gurke', 'Hirse', 'Ingwer', 'Joghurt', 'Kiwi'];

		it('offers what she ate last first, and the rest of the catalogue behind one tap', () => {
			known(CATALOGUE, ['Kiwi', 'Joghurt'], ['Hirse']);
			openFood();
			expect(chips()).toEqual(['Joghurt', 'Kiwi', 'Hirse', 'Apfel', 'Birne', 'Couscous', 'Dattel', 'Erbsen', '3 more']);
			tap('3 more');
			expect(chips().slice(8)).toEqual(['Feige', 'Gurke', 'Ingwer']);
		});

		it('leaves every chip where it was when one is picked, and a second tap takes it back', () => {
			known(CATALOGUE, ['Kiwi']);
			openFood();
			const before = chips();
			tap('Kiwi');
			expect(chips()).toEqual(before);
			expect(onTheMeal()).toEqual(['Kiwi']);
			tap('Kiwi');
			expect(onTheMeal()).toEqual([]);
		});

		it('says how it works while the catalogue is empty', () => {
			openFood();
			expect(host.textContent).toContain('Next time it is here to tap.');
		});
	});

	describe('typing', () => {
		it('finds a Food without its accents, and Enter takes it instead of adding a second one', async () => {
			known(['Möhre', 'Mais']);
			openFood();
			type('mohr');
			expect(answers()).toEqual(['Möhre', 'Add “mohr”']);
			press('Enter');
			expect(onTheMeal()).toEqual(['Möhre']);
			expect(fieldInput('Add a food').value).toBe('');
			save();
			expect((await savedMeal())?.foods).toEqual([{ food_id: 'f-Möhre', amount: null, reaction: null }]);
			expect(await db.foods.count()).toBe(0);
		});

		it('offers a Food that is only close, but Enter then adds what was typed', () => {
			known(['Banane']);
			openFood();
			type('Bannane');
			expect(answers()).toEqual(['Banane', 'Add “Bannane”']);
			press('Enter');
			expect(onTheMeal()).toEqual(['Bannane']);
		});

		it('does not offer to add a name the catalogue has', () => {
			known(['Banane']);
			openFood();
			type(' banane ');
			expect(answers()).toEqual(['Banane']);
		});

		it('says so when a Food is already on the Meal, and does not put it there twice', () => {
			known(['Banane']);
			openFood();
			tap('Banane');
			type('banane');
			expect(answers()).toEqual(['Banane added']);
			press('Enter');
			expect(onTheMeal()).toEqual(['Banane']);
		});

		it('finds a new Food again before the Meal is saved', () => {
			openFood();
			addNewFood('Zucchini');
			type('zucchini');
			expect(answers()).toEqual(['Zucchini added']);
		});

		it('moves through the answers with the arrow keys', () => {
			known(['Birne', 'Brokkoli']);
			openFood();
			type('b');
			press('ArrowDown');
			press('Enter');
			expect(onTheMeal()).toEqual(['Brokkoli']);
			type('b');
			press('ArrowUp');
			press('Enter');
			expect(onTheMeal()).toEqual(['Brokkoli', 'b']);
		});

		it('clears on the first Escape and closes the sheet on the second', () => {
			openFood();
			type('ban');
			press('Escape');
			expect(fieldInput('Add a food').value).toBe('');
			expect(closed).toBe(0);
			press('Escape');
			expect(closed).toBe(1);
		});

		it('keeps the keyboard up through a tap on a button, but not through one on the input', () => {
			known(['Banane']);
			openFood();
			const down = (el: Element) => {
				const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
				el.dispatchEvent(event);
				return event.defaultPrevented;
			};
			expect(down(host.querySelector('.known .chip')!)).toBe(true);
			expect(down(fieldInput('Add a food'))).toBe(false);
		});
	});

	describe('a Food on the Meal', () => {
		it('comes off again, and a new one leaves nothing in the catalogue', async () => {
			known(['Banane']);
			openFood();
			tap('Banane');
			addNewFood('Karrrotte');
			tap('Remove Karrrotte');
			expect(onTheMeal()).toEqual(['Banane']);
			save();
			await savedMeal();
			expect(await db.foods.count()).toBe(0);
		});

		it('takes an amount back on a second tap', async () => {
			known(['Banane']);
			openFood();
			tap('Banane');
			tap('Some');
			tap('Some');
			save();
			expect((await savedMeal())?.foods[0].amount).toBeNull();
		});

		it('takes a reaction, written under its own row', async () => {
			known(['Banane']);
			openFood();
			tap('Banane');
			host.querySelector<HTMLButtonElement>('.what')?.click();
			flushSync();
			const input = host.querySelector<HTMLInputElement>('.plate input')!;
			input.value = 'red cheeks';
			input.dispatchEvent(new Event('input', { bubbles: true }));
			flushSync();
			save();
			expect((await savedMeal())?.foods[0].reaction).toBe('red cheeks');
		});
	});

	/* A name left in the input was dropped without a word when Save went by. */
	describe('Save while a Food is still being typed', () => {
		it('takes a name typed out in full along', async () => {
			known(['Banane', 'Birne']);
			openFood();
			tap('Birne');
			type('banane');
			save();
			expect((await savedMeal())?.foods.map((f) => f.food_id)).toEqual(['f-Birne', 'f-Banane']);
		});

		it('puts anything less on the Meal to be looked at, and saves on the next press', async () => {
			known(['Banane']);
			openFood();
			type('ban');
			save();
			flushSync();
			expect(onTheMeal()).toEqual(['Banane']);
			expect(await db.entries.count()).toBe(0);
			save();
			expect((await savedMeal())?.foods.map((f) => f.food_id)).toEqual(['f-Banane']);
		});
	});
});

/* The keyboard lies over the page, so the sheet has to move out from under it. */
describe('the sheet above the on-screen keyboard', () => {
	class FakeViewport extends EventTarget {
		scale = 1;
		offsetTop = 0;
		height = window.innerHeight;
	}
	let view: FakeViewport;

	beforeEach(() => {
		view = new FakeViewport();
		Object.defineProperty(window, 'visualViewport', { configurable: true, value: view });
	});
	afterEach(() => {
		delete (window as unknown as Record<string, unknown>).visualViewport;
	});

	function resize(fields: Partial<FakeViewport>): CSSStyleDeclaration {
		Object.assign(view, fields);
		view.dispatchEvent(new Event('resize'));
		flushSync();
		return host.querySelector<HTMLElement>('.sheet')!.style;
	}

	it('stands on the keyboard, fits the room above it, and comes down with it', () => {
		open();
		const height = window.innerHeight - 300;
		expect(resize({ height }).bottom).toBe('300px');
		expect(resize({ height }).maxHeight).toBe(`${height * 0.9}px`);
		expect(resize({ height, offsetTop: 200 }).bottom).toBe('100px');
		expect(resize({ height: window.innerHeight, offsetTop: 0 }).bottom).toBe('');
	});

	it('stays put for a browser bar', () => {
		open();
		expect(resize({ height: window.innerHeight - 56 }).bottom).toBe('');
	});
});
