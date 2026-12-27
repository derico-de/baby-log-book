/* The entry edit sheet on a bottle row (ADR-0018): the amount it shows is the
   derived Intake, the leftover input is the subtraction affordance, and
   saving an amount change on a legacy row converts it — the new Intake plus
   an explicit null on the stored leftover. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { app } from '$client/state.svelte';
import { ReplicaDb } from '$client/db';
import type { Writer } from '$client/mutate';
import type { Baby, Entry, Household, MemberRecord, Payload, Revision } from '$domain/types';
import EntrySheet from './EntrySheet.svelte';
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

function entryOf(type: Entry['type'], payload: Payload): Entry {
	return {
		id: 'e1',
		household_id: 'h1',
		baby_id: 'b1',
		type,
		occurred_at: NOW - 3600_000,
		ended_at: null,
		recording_zone: BERLIN,
		note: null,
		payload,
		logged_by: 'mum',
		logged_at: NOW - 3600_000,
		edited_by: null,
		edited_at: null,
		deleted_at: null,
		merged_into: null
	} as Entry;
}

const bottleEntry = (payload: Payload) => entryOf('bottle_feed', payload);
const nappyEntry = (payload: Payload) => entryOf('nappy', payload);

let host: HTMLElement;
let mounted: Record<string, unknown> | null = null;
let db: ReplicaDb;
let names = 0;

let closes = 0;

function open(entry: Entry, copy = false): void {
	mounted = mount(EntrySheet, {
		target: host,
		props: { entry, copy, onclose: () => { closes += 1; } }
	}) as Record<string, unknown>;
	flushSync();
}

function fieldInput(labelText: string): HTMLInputElement {
	const label = [...host.querySelectorAll('label')].find((l) => l.textContent?.includes(labelText));
	const input = label?.querySelector('input');
	if (!input) throw new Error(`no field labelled ${labelText}`);
	return input;
}

/** Clicks Save and waits for the write to land — `done` names what landing
    means. Without it (the nothing-changed cases) one fixed beat has to do:
    there is no arrival to poll for when the save writes nothing. */
async function save(done?: () => boolean | Promise<boolean>): Promise<void> {
	const buttons = [...host.querySelectorAll<HTMLButtonElement>('button')];
	buttons.find((b) => b.getAttribute('data-primary') === '1')?.click();
	if (done) await landed(done);
	else await new Promise((resolve) => setTimeout(resolve, 20));
}

beforeEach(() => {
	closes = 0;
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

	names += 1;
	db = new ReplicaDb(`entry-sheet-test-${names}`);
	const writer: Writer = {
		db,
		householdId: 'h1',
		memberId: 'mum',
		mergeAt: () => NOW,
		now: () => NOW,
		kick: () => {}
	};
	app.edit = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.edit;
	app.log = (async (action: (w: Writer) => Promise<unknown>) => action(writer)) as typeof app.log;
	/* The sheet reads the revision log straight off the replica to draw the
	   history, so the tests hand it the same store the writer uses. */
	(app as unknown as Record<string, unknown>).db = db;
});

afterEach(async () => {
	if (mounted) unmount(mounted as never, { outro: false });
	mounted = null;
	host.remove();
	delete (app as unknown as Record<string, unknown>).edit;
	delete (app as unknown as Record<string, unknown>).log;
	delete (app as unknown as Record<string, unknown>).db;
	await db.delete();
});

describe('a bottle row in the edit sheet', () => {
	it('shows a legacy row s derived Intake as its amount', () => {
		open(bottleEntry({ volume_ml: 170, leftover_ml: 40, contents: 'formula' }));
		expect(fieldInput('Intake').value).toBe('130');
	});

	it('subtracts each confirmed leftover from the Intake once, clears itself, and clamps at zero', () => {
		open(bottleEntry({ volume_ml: 170, leftover_ml: null, contents: 'formula' }));
		const confirm = (value: string) => {
			const leftover = fieldInput('Left in the bottle');
			leftover.value = value;
			leftover.dispatchEvent(new Event('change', { bubbles: true }));
			flushSync();
			expect(leftover.value).toBe('');
		};
		confirm('40');
		expect(fieldInput('Intake').value).toBe('130');
		confirm('10');
		expect(fieldInput('Intake').value).toBe('120');
		confirm('500');
		expect(fieldInput('Intake').value).toBe('0');
	});

	it('converts a legacy row on an amount change: the new Intake, and the stored leftover nulled', async () => {
		open(bottleEntry({ volume_ml: 170, leftover_ml: 40, contents: 'formula' }));
		const intake = fieldInput('Intake');
		intake.value = '120';
		intake.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		expect(revisions).toHaveLength(1);
		expect(revisions[0].fields).toEqual({ volume_ml: 120, leftover_ml: null });
	});

	it('leaves an untouched legacy row s pair alone', async () => {
		open(bottleEntry({ volume_ml: 170, leftover_ml: 40, contents: 'formula' }));
		await save();
		expect(await db.revisions.count()).toBe(0);
	});

	it('still offers all four contents statements, so old entries stay editable', () => {
		open(bottleEntry({ volume_ml: 170, leftover_ml: null, contents: 'other' }));
		const select = host.querySelector('select');
		expect(select).not.toBeNull();
		const labels = [...(select?.querySelectorAll('option') ?? [])].map((o) => o.textContent?.trim());
		expect(labels).toEqual(['Not said', 'Breast milk', 'Formula', 'Other']);
	});
});

/* A nappy is enterable as one form (ADR-0028), so it has to be correctable in
   the same fields — a value the app can write but never fix would be the one
   exception to corrections being first-class. */
describe('a nappy row in the edit sheet', () => {
	function toggle(label: string): HTMLButtonElement {
		const found = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
			(b) => b.textContent?.trim() === label
		);
		if (!found) throw new Error(`no button labelled ${label}`);
		return found;
	}

	it('opens on what the nappy held', () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: null }));
		expect(toggle('Pee').getAttribute('aria-pressed')).toBe('true');
		expect(toggle('Poop').getAttribute('aria-pressed')).toBe('false');
		expect(host.textContent).not.toContain('Runny');
	});

	it('records a correction to what was in it, and to the consistency', async () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: null }));
		toggle('Poop').click();
		flushSync();
		toggle('Runny').click();
		flushSync();
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		expect(revisions).toHaveLength(1);
		expect(revisions[0].fields).toEqual({ poop: true, consistency: 'runny' });
	});

	it('leaves an old row s where unsaid rather than reading it as a nappy', async () => {
		/* Every row logged before the field existed carries null, and opening the
		   sheet must not quietly assert one (ticket 26). */
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: null }));
		expect(toggle('Nappy').getAttribute('aria-pressed')).toBe('false');
		expect(toggle('Potty').getAttribute('aria-pressed')).toBe('false');
		await save();
		expect(await db.revisions.count()).toBe(0);
	});

	it('records where it landed as an ordinary correction', async () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: 'nappy' }));
		toggle('Potty').click();
		flushSync();
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		expect(revisions[0].fields).toEqual({ where: 'potty' });
	});

	it('takes the consistency with the poop when the poop is unticked', async () => {
		open(nappyEntry({ pee: false, poop: true, consistency: 'hard', where: null }));
		toggle('Poop').click();
		flushSync();
		toggle('Pee').click();
		flushSync();
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		expect(revisions[0].fields).toEqual({ pee: true, poop: false, consistency: null });
	});
});

/* The history is the evidence a correction leaves behind (ADR-0002). Naming the
   field is not the evidence — a Member reading a disputed amount needs the value
   it was and the value it became. */
describe('the history of a corrected entry', () => {
	let minted = 0;
	function revision(fields: Record<string, unknown>, mergeAt: number): Revision {
		minted += 1;
		return {
			id: `r${minted}`,
			household_id: 'h1',
			kind: 'entry',
			entity_id: 'e1',
			fields,
			merge_at: mergeAt,
			device_id: 'd1',
			author_id: 'mum'
		};
	}

	/** Opens the sheet on a log, expands the History, and reads it back: the
	    sentence of each entry, and the value line under it — each element's own
	    text joined, so the assertions do not depend on how the markup spaces
	    its spans. */
	async function historyText(entry: Entry, revisions: Revision[]): Promise<string[]> {
		await db.revisions.bulkPut(revisions);
		open(entry);
		const head = [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
			b.textContent?.includes('History')
		);
		if (!head) throw new Error('no History toggle');
		head.click();
		flushSync();
		await landed(() => host.querySelector('.history li') != null);
		const text = (el: Element) =>
			[...el.children].map((c) => c.textContent?.trim() ?? '').filter(Boolean).join(' ');
		return [...host.querySelectorAll('.history .line, .changes li')].map(text);
	}

	it('says what the amount was and what it became', async () => {
		const text = await historyText(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }), [
			revision({ volume_ml: 120, leftover_ml: null, contents: 'formula', occurred_at: NOW - 3600_000 }, NOW - 3000_000),
			revision({ volume_ml: 150 }, NOW - 60_000)
		]);
		expect(text.some((line) => line.startsWith('Mum changed the intake'))).toBe(true);
		expect(text).toContain('120 ml → 150 ml');
	});

	it('names each field when one correction touched more than one', async () => {
		const text = await historyText(bottleEntry({ volume_ml: 120, leftover_ml: null, contents: 'formula' }), [
			revision({ volume_ml: 170, leftover_ml: 40, contents: 'formula', occurred_at: NOW - 3600_000 }, NOW - 3000_000),
			/* The legacy conversion: the new Intake, and the stored leftover nulled
			   (ADR-0018) — two fields, so each one is labelled. */
			revision({ volume_ml: 120, leftover_ml: null }, NOW - 60_000)
		]);
		expect(text).toContain('the intake 170 ml → 120 ml');
		expect(text).toContain('the leftover 40 ml → not set');
		expect(text.some((line) => line.startsWith('Mum changed the intake, the leftover'))).toBe(true);
	});

	it('shows a tick taken away as a value, not as an absence', async () => {
		const text = await historyText(nappyEntry({ pee: true, poop: false, consistency: null, where: 'nappy' }), [
			revision({ pee: true, poop: true, consistency: 'hard', where: 'nappy', occurred_at: NOW - 3600_000 }, NOW - 3000_000),
			revision({ poop: false, consistency: null }, NOW - 60_000)
		]);
		expect(text).toContain('poop Yes → No');
		expect(text).toContain('the consistency Hard → not set');
	});

	it('says which reaction was written down, not the same Foods twice', async () => {
		app.foods = [{ id: 'f1', household_id: 'h1', name: 'Carrot', deleted_at: null }];
		const foods = (reaction: string | null) => ({ foods: [{ food_id: 'f1', amount: 'lots' as const, reaction }] });
		const text = await historyText(entryOf('meal', foods('red cheeks')), [
			revision({ ...foods(null), occurred_at: NOW - 3600_000 }, NOW - 3000_000),
			revision(foods('red cheeks'), NOW - 60_000)
		]);
		expect(text).toContain('Carrot (lots) → Carrot (lots) — red cheeks');
	});

	it('leaves the entry as it was logged without a before to show', async () => {
		const text = await historyText(bottleEntry({ volume_ml: 120, leftover_ml: null, contents: 'formula' }), [
			revision({ volume_ml: 120, leftover_ml: null, contents: 'formula', occurred_at: NOW - 3600_000 }, NOW - 3000_000)
		]);
		expect(text.some((line) => line.startsWith('logged by Mum'))).toBe(true);
		expect(text.some((line) => line.includes('→'))).toBe(false);
	});
});

/* A stray tap on the timeline lands on whatever was under the thumb, which is
   usually a row from hours ago (ADR-0042). Today's corrections are untouched. */
describe('a correction to an entry older than two hours', () => {
	const older = (entry: Entry): Entry => ({ ...entry, occurred_at: NOW - 5 * 3600_000 });

	function primary(): HTMLButtonElement {
		const found = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
			(b) => b.getAttribute('data-primary') === '1'
		);
		if (!found) throw new Error('no primary action');
		return found;
	}

	function retypeIntake(value: string): void {
		const intake = fieldInput('Intake');
		intake.value = value;
		intake.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
	}

	it('asks before it writes, and writes on the second press', async () => {
		open(older(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' })));
		retypeIntake('120');
		await save();
		expect(await db.revisions.count()).toBe(0);
		expect(closes).toBe(0);
		expect(host.textContent).toContain('This entry is from');
		expect(primary().textContent?.trim()).toBe('Change it');

		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		expect(revisions[0].fields).toEqual({ volume_ml: 120 });
	});

	it('writes what the inputs say when the question is answered, not what they said when it was asked', async () => {
		open(older(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' })));
		retypeIntake('120');
		await save();
		retypeIntake('130');
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		expect(revisions[0].fields).toEqual({ volume_ml: 130 });
	});

	it('asks nothing when nothing was changed: reading an old row is not a correction', async () => {
		open(older(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' })));
		await save();
		expect(await db.revisions.count()).toBe(0);
		expect(closes).toBe(1);
		expect(host.textContent).not.toContain('This entry is from');
	});

	it('leaves a row from the last two hours saving straight through', async () => {
		open(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }));
		retypeIntake('120');
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		expect(host.textContent).not.toContain('This entry is from');
		expect(closes).toBe(1);
	});
});

/* A time input says minutes; the clock that stamps an Entry logged straight
   through says milliseconds. The save compares the two at the minute, so
   correcting an amount does not also claim the time was restated. */
describe('the time fields of a corrected entry', () => {
	/** The same row as it comes off a clock rather than out of a form: seconds
	    on the start, seconds on the end. */
	const stamped = (entry: Entry): Entry => ({
		...entry,
		occurred_at: NOW - 3600_000 + 34_812,
		ended_at: NOW - 3000_000 + 21_509
	});

	function setField(labelText: string, value: string): void {
		const input = fieldInput(labelText);
		input.value = value;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		flushSync();
	}

	async function fieldsWritten(): Promise<Record<string, unknown>> {
		await save(async () => (await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).count()) > 0);
		const revisions = await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
		return revisions[0].fields;
	}

	it('leaves an untouched time alone, seconds and all', async () => {
		open(stamped(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' })));
		setField('Intake', '120');
		expect(await fieldsWritten()).toEqual({ volume_ml: 120 });
	});

	it('writes a restated time, to the minute the Member typed', async () => {
		open(stamped(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' })));
		/* 15:00 Berlin becomes 14:30; the end still reads 15:10, which is still
		   the first 15:10 after the new start, so the end is not restated. */
		setField('Time', '14:30');
		expect(await fieldsWritten()).toEqual({ occurred_at: Date.parse('2026-08-17T12:30:00Z') });
	});

	it('writes the end the start moved, because the end takes its date from the start', async () => {
		open(stamped(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' })));
		setField('Date', '2026-08-16');
		const fields = await fieldsWritten();
		expect(fields.occurred_at).toBe(Date.parse('2026-08-16T13:00:00Z'));
		expect(fields.ended_at).toBe(Date.parse('2026-08-16T13:10:00Z'));
	});
});

describe('deleting an entry from the edit sheet', () => {
	function button(text: string): HTMLButtonElement {
		const found = [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);
		if (!found) throw new Error(`no button labelled ${text}`);
		return found;
	}

	const tombstones = async () =>
		(await db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray()).filter((r) => 'deleted_at' in r.fields);

	it('asks first, and writes nothing until the question is answered', async () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: 'nappy' }));
		expect(host.querySelector('[role="alertdialog"]')).toBeNull();
		button('Delete').click();
		flushSync();
		const dialog = host.querySelector('[role="alertdialog"]');
		expect(dialog).not.toBeNull();
		expect(dialog?.textContent).toContain('Delete Pee & poop?');
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(await tombstones()).toHaveLength(0);
		expect(closes).toBe(0);
	});

	it('cancelling the question closes it and keeps the row', async () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: 'nappy' }));
		button('Delete').click();
		flushSync();
		[...host.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')]
			.find((b) => b.textContent?.trim() === 'Cancel')
			?.click();
		flushSync();
		expect(host.querySelector('[role="alertdialog"]')).toBeNull();
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(await tombstones()).toHaveLength(0);
		expect(closes).toBe(0);
	});

	it('confirming tombstones the row and closes the sheet', async () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: 'nappy' }));
		button('Delete').click();
		flushSync();
		[...host.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')]
			.find((b) => b.getAttribute('data-primary') === '1')
			?.click();
		await landed(async () => (await tombstones()).length > 0);
		expect((await tombstones())[0].fields.deleted_at).toBe(NOW);
		expect(closes).toBe(1);
	});
});

/* A Meal is corrected with the picker it was logged with. Its Foods are one
   field, so a correction writes the whole list (spec §5.1). */
describe('a meal row in the edit sheet', () => {
	const mealEntry = () =>
		entryOf('meal', {
			foods: [
				{ food_id: 'f1', amount: 'lots', reaction: null },
				{ food_id: 'f2', amount: null, reaction: 'a little red' }
			]
		});

	beforeEach(() => {
		app.foods = ['Carrot', 'Yoghurt', 'Pear', 'Rice'].map((name, index) => ({
			id: `f${index + 1}`,
			household_id: 'h1',
			name,
			deleted_at: null
		}));
	});

	const words = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim();
	const rows = () => [...host.querySelectorAll('.plate .what')].map(words);
	const primary = () => host.querySelector<HTMLButtonElement>('[data-primary="1"]')!;

	function tap(label: string, index = 0): void {
		const found = [...host.querySelectorAll<HTMLButtonElement>('button')].filter(
			(b) => (b.getAttribute('aria-label') ?? words(b)) === label
		)[index];
		if (!found) throw new Error(`no button labelled ${label}`);
		found.click();
		flushSync();
	}

	function write(input: HTMLInputElement, value: string): void {
		input.value = value;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
	}

	const corrections = () => db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();
	const corrected = async () => (await corrections()).length > 0;

	it('opens on what she ate, with the rest of the catalogue behind a tap', () => {
		open(mealEntry());
		expect(rows()).toEqual(['Carrot Reaction', 'Yoghurt a little red']);
		expect(host.querySelector('.plate [aria-pressed="true"]')?.textContent?.trim()).toBe('Lots');
		expect(host.querySelector('.known')).toBeNull();
		tap('Add a food');
		expect(host.querySelector('.known')?.textContent).toContain('Pear');
	});

	it('writes nothing when nothing was changed', async () => {
		open(mealEntry());
		await save();
		expect(await db.revisions.count()).toBe(0);
		expect(closes).toBe(1);
	});

	it('does not take a Food removed and put back for a correction', async () => {
		open(entryOf('meal', { foods: [{ food_id: 'f1', amount: null, reaction: null }, { food_id: 'f3', amount: null, reaction: null }] }));
		tap('Remove Carrot');
		tap('Add a food');
		tap('Carrot');
		expect(rows()).toEqual(['Pear Reaction', 'Carrot Reaction']);
		await save();
		expect(await db.revisions.count()).toBe(0);
	});

	it('records an amount, a reaction and a removal as one correction', async () => {
		open(mealEntry());
		tap('Some');
		host.querySelector<HTMLButtonElement>('.plate .what')?.click();
		flushSync();
		write(host.querySelector<HTMLInputElement>('.plate input')!, 'red cheeks ');
		tap('Remove Yoghurt');
		await save(corrected);
		expect((await corrections()).map((r) => r.fields)).toEqual([
			{ foods: [{ food_id: 'f1', amount: 'some', reaction: 'red cheeks' }] }
		]);
	});

	it('adds a Food from the catalogue, and a new one together with the correction', async () => {
		open(mealEntry());
		tap('Add a food');
		tap('Pear');
		write(fieldInput('Add a food'), 'Mango');
		tap('Add “Mango”');
		expect(await db.foods.count()).toBe(0);
		await save(corrected);

		const [mango] = await db.foods.toArray();
		expect(mango.name).toBe('Mango');
		const { foods } = (await corrections())[0].fields as { foods: Array<{ food_id: string }> };
		expect(foods.map((f) => f.food_id)).toEqual(['f1', 'f2', 'f3', mango.id]);
	});

	it('will not save a Meal of nothing, and offers the next Food right away', () => {
		open(mealEntry());
		tap('Remove Carrot');
		tap('Remove Yoghurt');
		expect(primary().disabled).toBe(true);
		tap('Rice');
		expect(primary().disabled).toBe(false);
		expect(host.querySelector('.known')).not.toBeNull();
	});

	it('keeps a Food this Device has not received yet', async () => {
		open(entryOf('meal', { foods: [{ food_id: 'elsewhere', amount: 'some', reaction: null }] }));
		expect(rows()).toEqual(['Food Reaction']);
		tap('Lots');
		await save(corrected);
		expect((await corrections())[0].fields.foods).toEqual([{ food_id: 'elsewhere', amount: 'lots', reaction: null }]);
	});

	it('still lets a Meal that came without Foods have its time corrected', async () => {
		open(entryOf('meal', { foods: [] }));
		write(fieldInput('Time'), '14:30');
		await save(corrected);
		expect(Object.keys((await corrections())[0].fields)).toEqual(['occurred_at']);
	});

	it('puts a half-typed Food on the Meal to be looked at before it asks or writes anything', async () => {
		open({ ...mealEntry(), occurred_at: NOW - 5 * 3600_000 });
		tap('Add a food');
		write(fieldInput('Add a food'), 'pe');
		await save();
		expect(rows()).toHaveLength(3);
		expect(host.textContent).not.toContain('This entry is from');
		await save();
		expect(host.textContent).toContain('This entry is from');
		expect(await db.revisions.count()).toBe(0);
		await save(corrected);
		expect((await corrections())[0].fields.foods).toHaveLength(3);
	});
});

/* Duplicate logs the row again as a new Entry: the values the sheet holds,
   timed now, and a Session's end left to be stated (ADR-0045). The row it
   came from is not touched. */
describe('duplicating an entry from its sheet', () => {
	function button(text: string): HTMLButtonElement | undefined {
		return [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);
	}

	function duplicate(): void {
		const found = button('Duplicate');
		if (!found) throw new Error('no Duplicate');
		found.click();
		flushSync();
	}

	const copies = async () =>
		(await db.revisions.where({ kind: 'entry' }).toArray()).filter((r) => r.entity_id !== 'e1');
	const onTheRow = async () => db.revisions.where({ kind: 'entry', entity_id: 'e1' }).toArray();

	it('logs the row again, now, and leaves the row itself alone', async () => {
		open(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }));
		duplicate();
		expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Duplicate Bottle');
		expect(fieldInput('Time').value).toBe('16:00');
		await save(async () => (await copies()).length > 0);

		const [copy] = await copies();
		expect(copy.fields).toMatchObject({
			baby_id: 'b1',
			type: 'bottle_feed',
			occurred_at: NOW,
			ended_at: null,
			volume_ml: 150,
			contents: 'formula',
			note: null
		});
		expect(copy.author_id).toBe('mum');
		expect(await onTheRow()).toHaveLength(0);
		expect(closes).toBe(1);
	});

	it('copies what the sheet holds when Save is pressed', async () => {
		open(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }));
		duplicate();
		const intake = fieldInput('Intake');
		intake.value = '120';
		intake.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		await save(async () => (await copies()).length > 0);
		expect((await copies())[0].fields.volume_ml).toBe(120);
	});

	it('carries a legacy bottle over as its Intake, never as the old pair', async () => {
		open(bottleEntry({ volume_ml: 170, leftover_ml: 40, contents: 'formula' }));
		duplicate();
		await save(async () => (await copies()).length > 0);
		const [copy] = await copies();
		expect(copy.fields.volume_ml).toBe(130);
		expect('leftover_ml' in copy.fields).toBe(false);
	});

	it('leaves a Session s end to be stated, so the copy runs the way a started one does', async () => {
		open({ ...entryOf('sleep', {}), ended_at: NOW - 1800_000 });
		duplicate();
		expect(fieldInput('When did she wake').value).toBe('');
		await save(async () => (await copies()).length > 0);
		expect((await copies())[0].fields.ended_at).toBeNull();
	});

	it('takes the Foods of a Meal and none of its reactions', async () => {
		app.foods = [
			{ id: 'f1', household_id: 'h1', name: 'Carrot', deleted_at: null },
			{ id: 'f2', household_id: 'h1', name: 'Yoghurt', deleted_at: null }
		];
		open(
			entryOf('meal', {
				foods: [
					{ food_id: 'f1', amount: 'lots', reaction: 'a little red' },
					{ food_id: 'f2', amount: null, reaction: null }
				]
			})
		);
		expect(host.textContent).toContain('a little red');
		duplicate();
		expect(host.textContent).not.toContain('a little red');
		await save(async () => (await copies()).length > 0);
		expect((await copies())[0].fields.foods).toEqual([
			{ food_id: 'f1', amount: 'lots', reaction: null },
			{ food_id: 'f2', amount: null, reaction: null }
		]);
	});

	it('takes the Foods as they were changed in the draft, and leaves the row s own alone', async () => {
		app.foods = [
			{ id: 'f1', household_id: 'h1', name: 'Carrot', deleted_at: null },
			{ id: 'f2', household_id: 'h1', name: 'Yoghurt', deleted_at: null }
		];
		open(entryOf('meal', { foods: [{ food_id: 'f1', amount: 'lots', reaction: null }] }));
		duplicate();
		button('Add a food')?.click();
		flushSync();
		button('Yoghurt')?.click();
		flushSync();
		await save(async () => (await copies()).length > 0);
		expect((await copies())[0].fields.foods).toEqual([
			{ food_id: 'f1', amount: 'lots', reaction: null },
			{ food_id: 'f2', amount: null, reaction: null }
		]);
		expect(await onTheRow()).toHaveLength(0);
	});

	it('writes an old row s copy straight through: logging asks nothing', async () => {
		open({ ...nappyEntry({ pee: true, poop: false, consistency: null, where: 'potty' }), occurred_at: NOW - 5 * 3600_000 });
		duplicate();
		await save(async () => (await copies()).length > 0);
		expect(host.textContent).not.toContain('This entry is from');
		expect((await copies())[0].fields).toMatchObject({ pee: true, poop: false, consistency: null, where: 'potty' });
	});

	it('will not log a nappy that held nothing', () => {
		open(nappyEntry({ pee: true, poop: false, consistency: null, where: null }));
		duplicate();
		button('Pee')?.click();
		flushSync();
		expect(host.querySelector<HTMLButtonElement>('[data-primary="1"]')?.disabled).toBe(true);
	});

	it('ends the running Feed at the copy s start, and says so first', async () => {
		const running = bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' });
		app.entries = [running];
		open(running);
		duplicate();
		expect(host.textContent).toContain('ends the running feed at 16:00');
		await save(async () => (await onTheRow()).length > 0);
		expect((await onTheRow())[0].fields).toEqual({ ended_at: NOW });
		expect(await copies()).toHaveLength(1);
	});

	it('has no Delete and no history while it is a copy in the making', () => {
		open(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }));
		duplicate();
		expect(button('Delete')).toBeUndefined();
		expect(button('Duplicate')).toBeUndefined();
		expect(host.textContent).not.toContain('History');
	});

	it('is not offered on a Measurement', () => {
		open(entryOf('measurement', { weight_g: 7000, height_mm: null, head_mm: null }));
		expect(button('Duplicate')).toBeUndefined();
	});

	it('opens straight on the copy when the row was held, and says so', () => {
		open(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }), true);
		expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Duplicate Bottle');
		expect(host.querySelector('[data-primary="1"]')?.textContent?.trim()).toBe('Create copy');
		expect(button('Delete')).toBeUndefined();
	});

	it('says nothing about a copy while the sheet is correcting the row', () => {
		open(bottleEntry({ volume_ml: 150, leftover_ml: null, contents: 'formula' }));
		expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Bottle');
		expect(host.querySelector('[data-primary="1"]')?.textContent?.trim()).toBe('Save');
	});
});
