<script lang="ts">
	/* One Entry, opened from the timeline: correct it, read its history, delete
	   it, or log it again.

	   Corrections are first-class — any Member may fix any Member's Entry and the
	   history stays visible (ADR-0002). Correcting a row you are already looking
	   at does **not** clear the filter: that write is visible by definition
	   (spec §8.7).

	   Two things here ask. A row from more than two hours ago: the Save button
	   states what it is about to change and needs a second press (ADR-0042).
	   And Delete, always: it opens the app's one confirm dialog (ADR-0044).

	   The history is the evidence a conflict leaves behind. The user never sees a
	   conflict dialog; what they can see, here, is "edited by Oma, was 120 ml" and
	   the app-attributed line a Session Merge leaves.

	   Duplicate turns the draft into a new Entry: the values as they stand,
	   timed now, and a Session's end left empty — a copy starts the way the
	   fan starts one, and says what it will end the same way the feed sheet
	   does (ADR-0045). */
	import { untrack } from 'svelte';
	import { app } from '$client/state.svelte';
	import { addNewFoods, correctEntry, deleteEntry, endFeedForFeed, logCopy, markAwakeForMeal } from '$client/mutate';
	import { correctionAsksFirst } from '$domain/correction';
	import { compareRevisions, foldEntity } from '$domain/revisions';
	import {
		clockTime,
		dateAndTime,
		dateInputValue,
		dateShort,
		millilitres,
		timeInputValue,
		timeLabel,
		weight,
		length
	} from '$lib/i18n/format';
	import { FACET_OF } from '$domain/filter';
	import { mealFoods, pickedFrom, sameMealFoods, type PickedFood } from '$domain/foods';
	import { instantOnDate, sameMinute, wallTimeAtOrAfter } from '$domain/time';
	import { copyable, intakeMl, isSession } from '$domain/entries';
	import { applyLeftoverInput } from './leftover';
	import { mealFoodLabel } from '$lib/i18n/entry-label';
	import type {
		BottleContents,
		BottleFeedPayload,
		BreastFeedPayload,
		Consistency,
		Entry,
		MealFood,
		MealPayload,
		MeasurementPayload,
		MilestonePayload,
		NappyPayload,
		Revision,
		Side,
		Where
	} from '$domain/types';
	import * as m from '$lib/paraglide/messages';
	import ConfirmDialog from './ConfirmDialog.svelte';
	import FoodPicker from './FoodPicker.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	interface Props {
		entry: Entry;
		/** Opens straight on the Duplicate draft — the row's long-press. */
		copy?: boolean;
		onclose: () => void;
	}
	let { entry, copy = false, onclose }: Props = $props();

	/* Read once, on open: this sheet is mounted per Entry, and the inputs below are
	   a draft the Member is editing rather than a mirror of the row. */
	const opened = untrack(() => entry);
	const zone = $derived(app.zone);
	const session = $derived(isSession(entry.type));

	let startDate = $state(dateInputValue(opened.occurred_at, app.zone));
	let startTime = $state(timeInputValue(opened.occurred_at, app.zone));
	let endTime = $state(opened.ended_at == null ? '' : timeInputValue(opened.ended_at, app.zone));
	let note = $state(opened.note ?? '');
	/* The input only when there is something to read: an existing note opens
	   visible, everything else sits behind one *+ Note* chip. */
	let showNote = $state((opened.note ?? '').length > 0);
	/* The amount is the Intake, on every era of row: a legacy pair opens as its
	   derived figure, and saving a change converts the row (ADR-0018). */
	let intake = $state(intakeMl(opened.payload as BottleFeedPayload));
	let contents = $state((opened.payload as BottleFeedPayload).contents ?? null);
	let side = $state((opened.payload as BreastFeedPayload).side ?? 'both');
	let milestoneName = $state((opened.payload as MilestonePayload).name ?? '');
	/* A nappy is correctable in the fields the nappy form writes: what was in it
	   is a mis-tap away from wrong, and a field the app can write but never fix
	   would be the one exception to corrections being first-class (ADR-0002). */
	let pee = $state((opened.payload as NappyPayload).pee ?? false);
	let poop = $state((opened.payload as NappyPayload).poop ?? false);
	let consistency = $state((opened.payload as NappyPayload).consistency ?? null);
	/* Null on every row logged before the field existed — and it stays null
	   unless someone says otherwise here, rather than being read as a nappy. */
	let where = $state((opened.payload as NappyPayload).where ?? null);
	/* A reaction shows hours after the Meal, so this is where most of them are
	   written. A Food this Device has not received yet goes by the word for
	   Food: its row still has to be there to keep. */
	const eaten = opened.type === 'meal' ? (opened.payload as MealPayload).foods : [];
	let picked = $state<PickedFood[]>(pickedFrom(eaten, (id) => app.foodName(id) || m.sheet_food()));
	/** The Food still being typed. */
	let foodQuery = $state('');
	let picker = $state<FoodPicker>();
	let busy = $state(false);
	/* Read on open like the draft is, so a row that crosses the two-hour line
	   while the sheet stands does not change the gesture under the thumb. */
	const asksFirst = untrack(() => correctionAsksFirst(entry, app.now));
	/** Set by the first Save on an old row: the question is up, and the next
	    press writes whatever the inputs say then. */
	let asked = $state(false);
	/* The sheet scrolls, and the question lands above actions the thumb is
	   already on; bringing it into view is what makes it a question at all. */
	function scrollToAsk(el: Element) {
		el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
	}
	let history = $state<Revision[]>([]);
	/* Collapsed by default: the history is evidence for the rare dispute, not
	   part of the everyday correction. */
	let showHistory = $state(false);

	/** Set by Duplicate: Save now logs a new Entry and leaves this one alone. */
	let copying = $state(false);
	function startCopy() {
		copying = true;
		asked = false;
		showHistory = false;
		startDate = dateInputValue(app.now, zone);
		startTime = timeInputValue(app.now, zone);
		endTime = '';
		/* A reaction is what followed that one Meal (ADR-0045). */
		picked = picked.map((food) => ({ ...food, reaction: null }));
	}
	if (untrack(() => copy && copyable(entry.type))) startCopy();

	/* The date is asked for once, on the start; the end takes its date from the
	   start, being the first time the clock reads it after she went down. */
	const startAt = $derived(instantOnDate(startDate, startTime, zone));
	const endAt = $derived(
		!session || endTime === ''
			? null
			: wallTimeAtOrAfter(endTime, startAt ?? entry.occurred_at, zone)
	);
	const endsOnAnotherDay = $derived(endAt != null && dateInputValue(endAt, zone) !== startDate);

	/* A copy is a new feeding like any other, so it ends a running Feed and a
	   Meal wakes her, each only from inside what is running (ADR-0019). The
	   header's fold speaks for the selected Baby, so another Baby's copy
	   touches neither. */
	const forThisBaby = $derived(entry.baby_id === app.baby?.id);
	const feedToEnd = $derived.by(() => {
		const running = app.runningFeed;
		const feeding = entry.type === 'breast_feed' || entry.type === 'bottle_feed' || entry.type === 'meal';
		if (!copying || !feeding || !forThisBaby || running == null || startAt == null) return null;
		return startAt >= running.occurred_at ? running : null;
	});
	const sleepToEnd = $derived.by(() => {
		const running = app.runningSleep;
		if (!copying || entry.type !== 'meal' || !forThisBaby || running == null || startAt == null) return null;
		return startAt >= running.occurred_at ? running : null;
	});
	/* The nappy form's own rule: a nappy that held nothing is not an Entry. */
	const copyReady = $derived(entry.type !== 'nappy' || pee || poop);
	/* Nor is a Meal without a Food: taking the last one off is what Delete is
	   for. A row that came without any can still have its other fields fixed. */
	const mealReady = $derived(
		entry.type !== 'meal' ||
			picked.length > 0 ||
			foodQuery.trim().length > 0 ||
			(eaten.length === 0 && !copying)
	);

	$effect(() => {
		const db = app.dbRef;
		if (!db) return;
		void db.revisions
			.where({ kind: 'entry', entity_id: entry.id })
			.toArray()
			.then((rows) => {
				history = rows.sort(compareRevisions).reverse();
			});
	});

	const GLYPH: Record<Entry['type'], IconName> = {
		breast_feed: 'feed',
		bottle_feed: 'feed',
		meal: 'meal',
		sleep: 'sleep',
		nappy: 'nappy',
		measurement: 'measure',
		milestone: 'flag',
		tummy_time: 'tummy'
	};

	const title = $derived.by(() => {
		switch (entry.type) {
			case 'breast_feed':
				return m.type_breast_feed();
			case 'bottle_feed':
				return m.type_bottle_feed();
			case 'meal':
				return m.type_meal();
			case 'sleep':
				return m.type_sleep();
			case 'nappy':
				return m.type_nappy();
			case 'measurement':
				return m.type_measurement();
			case 'milestone':
				return m.type_milestone();
			case 'tummy_time':
				return m.type_tummy_time();
		}
	});

	const detail = $derived.by(() => {
		switch (entry.type) {
			case 'measurement': {
				const p = entry.payload as MeasurementPayload;
				return [
					p.weight_g == null ? null : weight(p.weight_g),
					p.height_mm == null ? null : length(p.height_mm),
					p.head_mm == null ? null : length(p.head_mm)
				]
					.filter(Boolean)
					.join(' · ');
			}
			default:
				return '';
		}
	});

	const WHERES: Array<[Where, () => string]> = [
		['nappy', () => m.where_nappy()],
		['potty', () => m.where_potty()],
		['toilet', () => m.where_toilet()]
	];

	const CONSISTENCIES: Array<[Consistency, () => string]> = [
		['soft', () => m.consistency_soft()],
		['firm', () => m.consistency_firm()],
		['runny', () => m.consistency_runny()],
		['hard', () => m.consistency_hard()]
	];

	const contentsLabel = (value: BottleContents) =>
		value === 'breast_milk' ? m.contents_breast_milk() : value === 'formula' ? m.contents_formula() : m.contents_other();

	const FIELD_LABEL: Record<string, () => string> = {
		occurred_at: m.field_occurred_at,
		ended_at: m.field_ended_at,
		note: m.field_note,
		volume_ml: m.field_volume_ml,
		leftover_ml: m.field_leftover_ml,
		contents: m.field_contents,
		side: m.field_side,
		pee: m.field_pee,
		poop: m.field_poop,
		consistency: m.field_consistency,
		where: m.field_where,
		weight_g: m.field_weight_g,
		height_mm: m.field_height_mm,
		head_mm: m.field_head_mm,
		name: m.field_name,
		foods: m.field_foods,
		deleted_at: m.field_deleted_at
	};

	/** Every field this revision touched, with the value it replaced and the value
	    it wrote. Naming the field is not the evidence — the numbers are, which is
	    what makes a row read "120 ml → 150 ml" (ADR-0002, spec §3.4).

	    One revision often carries more than one field: a corrected Intake nulls
	    the leftover it converts away (ADR-0018), and a nappy saves what was in it
	    together with its consistency. So this returns every changed field rather
	    than only the lone one.

	    The before is the fold of everything older, and `history` is newest-first,
	    so everything older sits after this index. */
	function changes(revision: Revision, index: number): Array<{ label: string; before: string; after: string }> {
		/* The creation states values rather than changing them, and a Merge is the
		   app reconciling two rows — neither has a before to show. */
		if (index === history.length - 1 || revision.fields.merged_into != null) return [];
		const older = history.slice(index + 1);
		const before = older.length === 0 ? {} : foldEntity(older);
		return Object.keys(revision.fields)
			.filter((field) => FIELD_LABEL[field] != null && field !== 'deleted_at')
			.map((field) => ({
				label: FIELD_LABEL[field](),
				before: formatFieldValue(field, before[field]) ?? m.value_none(),
				after: formatFieldValue(field, revision.fields[field]) ?? m.value_none()
			}));
	}

	function formatFieldValue(field: string, value: unknown): string | null {
		if (value == null) return null;
		switch (field) {
			case 'occurred_at':
			case 'ended_at':
				return clockTime(Number(value), zone);
			case 'volume_ml':
			case 'leftover_ml':
				return millilitres(Number(value));
			case 'contents':
				return contentsLabel(value as BottleContents);
			case 'weight_g':
				return weight(Number(value));
			case 'height_mm':
			case 'head_mm':
				return length(Number(value));
			case 'side':
				return value === 'left' ? m.side_left() : value === 'right' ? m.side_right() : m.side_both();
			case 'pee':
			case 'poop':
				/* A tick taken away is as much a correction as one put on, so false
				   is a value here and not an absence. */
				return value === true ? m.value_yes() : m.value_no();
			case 'consistency':
				return CONSISTENCIES.find(([v]) => v === value)?.[1]() ?? null;
			case 'where':
				return WHERES.find(([v]) => v === value)?.[1]() ?? null;
			case 'foods':
				/* With the reactions, or a correction that only added one would read
				   as the same list twice. */
				return Array.isArray(value)
					? (value as MealFood[])
							.map((food) => {
								const label = mealFoodLabel(food, (id) => app.foodName(id));
								return food.reaction ? `${label} — ${food.reaction}` : label;
							})
							.join(', ')
					: null;
			default:
				return typeof value === 'string' && value.length > 0 ? value : null;
		}
	}

	/** What a revision changed, in words a parent can read. */
	function describe(revision: Revision, index: number): string {
		const who = revision.author_id == null ? m.the_app() : (app.memberName(revision.author_id) ?? m.unknown_member());
		if (revision.fields.merged_into != null) return m.sheet_history_merged();
		if (index === history.length - 1) return m.sheet_history_created({ who });
		if (revision.fields.deleted_at != null) return m.sheet_history_deleted({ who });

		const named = Object.keys(revision.fields).filter((f) => FIELD_LABEL[f] != null);
		const fields = named.map((f) => FIELD_LABEL[f]()).join(', ');
		return m.sheet_history_changed({ who, fields: fields || Object.keys(revision.fields).join(', ') });
	}

	/** The draft against the stored Entry: every field this Save would write. */
	function changedFields(): Record<string, unknown> {
		const fields: Record<string, unknown> = {};

		/* Both instants are compared at the minute, which is all the inputs can
		   say: an Entry logged straight through is stamped to the millisecond, so
		   a raw comparison reads every save of a note as a restated time and
		   writes a revision that says "the time 17:20 → 17:20" while quietly
		   dropping the seconds it had. */
		if (startAt != null && !sameMinute(startAt, entry.occurred_at)) fields.occurred_at = startAt;

		if (session) {
			if (endTime === '' && entry.ended_at != null) fields.ended_at = null;
			else if (endAt != null && !sameMinute(endAt, entry.ended_at)) fields.ended_at = endAt;
		}

		const trimmedNote = note.trim();
		if ((entry.note ?? '') !== trimmedNote) fields.note = trimmedNote.length > 0 ? trimmedNote : null;

		if (entry.type === 'bottle_feed') {
			const p = entry.payload as BottleFeedPayload;
			if (intake !== intakeMl(p)) {
				fields.volume_ml = intake;
				/* Converting a legacy row: the new Intake is the whole statement,
				   so the stored leftover is explicitly nulled — a real field write
				   that converges under last-write-wins (ADR-0018). An untouched
				   amount leaves the pair alone. */
				if (p.leftover_ml != null) fields.leftover_ml = null;
			}
			if (contents !== p.contents) fields.contents = contents;
		}
		if (entry.type === 'breast_feed' && side !== (entry.payload as BreastFeedPayload).side) {
			fields.side = side;
		}
		if (entry.type === 'nappy') {
			const p = entry.payload as NappyPayload;
			if (pee !== p.pee) fields.pee = pee;
			if (poop !== p.poop) fields.poop = poop;
			/* Unticking the poop takes its consistency with it, the same rule the
			   nappy form saves under. */
			const stated = poop ? consistency : null;
			if (stated !== (p.consistency ?? null)) fields.consistency = stated;
			if (where !== (p.where ?? null)) fields.where = where;
		}
		if (entry.type === 'meal' && !sameMealFoods(picked, eaten)) fields.foods = mealFoods(picked);
		if (entry.type === 'milestone') {
			const written = milestoneName.trim();
			if (written.length > 0 && written !== (entry.payload as MilestonePayload).name) fields.name = written;
		}

		return fields;
	}

	/** What a copy carries: the draft as it stands. A legacy bottle's stored
	    leftover only ever belonged to the row it came from (ADR-0018), and a
	    Meal's reactions left the draft when it became one. */
	function copyPayload(): Record<string, unknown> {
		switch (entry.type) {
			case 'breast_feed':
				return { side };
			case 'bottle_feed':
				return { volume_ml: intake, contents };
			case 'meal':
				return { foods: mealFoods(picked) };
			case 'nappy':
				return { pee, poop, consistency: poop ? consistency : null, where };
			case 'milestone':
				return { name: milestoneName.trim() || (entry.payload as MilestonePayload).name };
			default:
				return {};
		}
	}

	async function saveCopy() {
		if (startAt == null || !copyReady) return;
		busy = true;
		const at = startAt;
		/* Captured before the write: once the copy lands it may itself be the
		   running Feed, and it must not be the one that gets ended. */
		const feed = feedToEnd;
		const sleep = sleepToEnd;
		const trimmed = note.trim();
		await app.log(async (w) => {
			await addNewFoods(w, picked);
			return logCopy(w, {
				babyId: entry.baby_id,
				type: entry.type,
				occurredAt: at,
				endedAt: endAt,
				note: trimmed.length > 0 ? trimmed : null,
				payload: copyPayload()
			});
		});
		if (sleep) await app.edit((w) => markAwakeForMeal(w, sleep, at));
		if (feed) await app.edit((w) => endFeedForFeed(w, feed, at));
		busy = false;
		onclose();
	}

	async function save() {
		if (busy) return;
		if (picker?.settle() === false) return;
		if (copying) return saveCopy();
		const fields = changedFields();
		/* Nothing to write closes the sheet, and asks nothing: reading an old row
		   and shutting it again is not a correction. */
		if (Object.keys(fields).length === 0) {
			onclose();
			return;
		}
		if (asksFirst && !asked) {
			asked = true;
			return;
		}
		busy = true;
		await app.edit(async (w) => {
			await addNewFoods(w, picked);
			return correctEntry(w, entry.id, fields);
		});
		busy = false;
		onclose();
	}

	let confirmingDelete = $state(false);

	async function remove() {
		if (busy) return;
		busy = true;
		await app.edit((w) => deleteEntry(w, entry.id));
		busy = false;
		confirmingDelete = false;
		onclose();
	}
</script>

<Sheet
	title={copying ? m.sheet_duplicate_title({ what: title }) : title}
	icon={GLYPH[entry.type]}
	t={FACET_OF[entry.type]}
	{onclose}
>
	{#if detail}
		<p class="note-line">{detail}</p>
	{/if}

	{#if sleepToEnd && startAt != null}
		<p class="note-line">{m.sheet_marked_awake({ time: clockTime(startAt, zone) })}</p>
	{/if}
	{#if feedToEnd && startAt != null}
		<p class="note-line">{m.sheet_ends_feed({ time: clockTime(startAt, zone) })}</p>
	{/if}

	<div class="field pair">
		<label>
			{m.sheet_date()}
			<input type="date" bind:value={startDate} />
		</label>
		<label>
			{timeLabel(m.sheet_time(), zone, app.zoneDiffers)}
			<input type="time" bind:value={startTime} />
		</label>
	</div>

	{#if session}
		<label class="field">
			<!-- A Sleep's end is her waking; a stretch of tummy time ends when she
			     comes off her tummy; a Feed's end is just the feed ending. -->
			{entry.type === 'sleep'
				? m.stale_woke_when()
				: entry.type === 'tummy_time'
					? m.sheet_tummy_end()
					: m.sheet_feed_end()}
			<!-- The derived date, shown rather than assumed: a Sleep that starts at
			     22:30 and ends at 06:00 ends the next morning, and this is where you
			     can see that it did. -->
			{#if endsOnAnotherDay && endAt != null}
				<small>{dateShort(endAt, zone)}</small>
			{/if}
			<input type="time" bind:value={endTime} />
		</label>
	{/if}

	{#if entry.type === 'bottle_feed'}
		<div class="field pair even">
			<label>
				{m.sheet_intake()}
				<input type="number" inputmode="numeric" min="0" max="5000" bind:value={intake} />
			</label>
			<!-- Not a stored field: confirming a value subtracts it from the Intake
			     and the input empties itself (ADR-0018). -->
			<label>
				{m.sheet_leftover()}
				<input type="number" inputmode="numeric" min="0" max="5000" onchange={(event) => (intake = applyLeftoverInput(event, intake))} />
			</label>
		</div>
		<div class="field pair even">
			<label>
				{m.sheet_contents()}
				<select bind:value={contents}>
					<option value={null}>{m.contents_unsaid()}</option>
					<option value="breast_milk">{m.contents_breast_milk()}</option>
					<option value="formula">{m.contents_formula()}</option>
					<option value="other">{m.contents_other()}</option>
				</select>
			</label>
			{#if showNote}
				<label>
					{m.note()}
					<input type="text" bind:value={note} />
				</label>
			{:else}
				<div class="note-slot">
					<button class="chip" type="button" aria-label={m.note_add()} onclick={() => (showNote = true)}>
						<Icon name="plus" />
						{m.note()}
					</button>
				</div>
			{/if}
		</div>
	{:else if entry.type === 'breast_feed'}
		<div class="field seg" role="tablist">
			{#each [['left', m.side_left()], ['right', m.side_right()], ['both', m.side_both()]] as [value, label] (value)}
				<button type="button" role="tab" aria-selected={side === value} onclick={() => (side = value as Side)}>
					{label}
				</button>
			{/each}
		</div>
	{:else if entry.type === 'nappy'}
		<div class="seg toggles">
			<button type="button" aria-pressed={pee} onclick={() => (pee = !pee)}>{m.fan_pee()}</button>
			<button type="button" aria-pressed={poop} onclick={() => (poop = !poop)}>{m.fan_poop()}</button>
		</div>
		<div class="field-label">{m.sheet_where()}</div>
		<div class="seg" role="group" aria-label={m.sheet_where()}>
			{#each WHERES as [value, label] (value)}
				<button
					type="button"
					aria-pressed={where === value}
					onclick={() => (where = where === value ? null : value)}
				>
					{label()}
				</button>
			{/each}
		</div>
		{#if poop}
			<div class="field-label">{m.consistency()}</div>
			<div class="seg" role="group" aria-label={m.consistency()}>
				{#each CONSISTENCIES as [value, label] (value)}
					<button
						type="button"
						aria-pressed={consistency === value}
						onclick={() => (consistency = consistency === value ? null : value)}
					>
						{label()}
					</button>
				{/each}
			</div>
		{/if}
	{:else if entry.type === 'meal'}
		<FoodPicker bind:this={picker} bind:picked bind:query={foodQuery} folded />
	{:else if entry.type === 'milestone'}
		<label class="field">
			{m.sheet_milestone_name()}
			<input type="text" bind:value={milestoneName} maxlength="200" />
		</label>
	{/if}

	<!-- A bottle's note shares the contents row above; every other type gets
	     the full-width field here. -->
	{#if entry.type !== 'bottle_feed'}
		{#if showNote}
			<label class="field">
				{m.note()}
				<input type="text" bind:value={note} />
			</label>
		{:else}
			<div class="field">
				<button class="chip" type="button" aria-label={m.note_add()} onclick={() => (showNote = true)}>
					<Icon name="plus" />
					{m.note()}
				</button>
			</div>
		{/if}
	{/if}

	<!-- The history and Duplicate both speak for the row this sheet opened on,
	     so a copy in the making has neither. -->
	{#if !copying}
		<div class="entry-row">
			<h4 class="history-head">
				<button type="button" aria-expanded={showHistory} onclick={() => (showHistory = !showHistory)}>
					{m.sheet_history()}
					{#if history.length > 0}({history.length}){/if}
					<Icon name="chev" size={14} />
				</button>
			</h4>
			{#if copyable(entry.type)}
				<button class="chip" type="button" onclick={startCopy}>
					<Icon name="copy" />
					{m.sheet_duplicate()}
				</button>
			{/if}
		</div>
	{/if}
	{#if showHistory}
		<ul class="history">
			{#each history as revision, index (revision.id)}
				{@const changed = changes(revision, index)}
				<li>
					<div class="line">
						<span>{describe(revision, index)}</span>
						<time>{dateAndTime(revision.merge_at, zone)}</time>
					</div>
					{#if changed.length > 0}
						<!-- The values under the sentence that named the fields. The label
						     repeats only when there is more than one field to tell apart. -->
						<ul class="changes">
							{#each changed as change (change.label)}
								<li>
									{#if changed.length > 1}<span class="what">{change.label}</span>{/if}
									<span class="was">{change.before}</span>
									<span aria-hidden="true">→</span>
									<span class="now">{change.after}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if asked}
		<!-- Which row this is, in the words the row itself uses: a Milestone's
		     clock time is dropped at display (spec §3.6), so naming it here would
		     state a precision the app hides everywhere else. An alert, not a
		     status: it appears under a thumb that is about to press again. -->
		<p class="ask" role="alert" {@attach scrollToAsk}>
			<Icon name="clock" size={22} />
			<span>
				{m.sheet_old_ask({
					when:
						entry.type === 'milestone'
							? dateShort(entry.occurred_at, zone)
							: dateAndTime(entry.occurred_at, zone)
				})}
			</span>
		</p>
	{/if}

	<div class="sheet-acts" class:pinned={entry.type === 'meal'}>
		<button type="button" onclick={onclose}>{m.cancel()}</button>
		{#if entry.deleted_at == null && !copying}
			<button type="button" onclick={() => (confirmingDelete = true)} disabled={busy}>{m.delete()}</button>
		{/if}
		<button type="button" data-primary="1" onclick={save} disabled={busy || !mealReady || (copying && !copyReady)}>
			{copying ? m.sheet_duplicate_save() : asked ? m.sheet_old_ask_save() : m.save()}
		</button>
	</div>
</Sheet>

{#if confirmingDelete}
	<ConfirmDialog
		title={m.confirm_delete_title({ what: title })}
		body={m.confirm_delete_body()}
		confirm={m.delete()}
		onconfirm={remove}
		oncancel={() => (confirmingDelete = false)}
	/>
{/if}

<style>
	/* The segmented control's own state attribute is aria-selected, which is for
	   one-of-many; independent toggles say aria-pressed and borrow the look. */
	.seg button[aria-pressed='true'] {
		background: var(--surface-raised);
		color: var(--ink);
		box-shadow: var(--shadow);
	}
	.toggles button[aria-pressed='true'] {
		background: var(--t-nappy);
		color: var(--t-nappy-ink);
	}
	.toggles button {
		min-height: 54px;
		font-size: var(--fs-3);
	}
	/* The question the second Save answers. A panel in the accent's soft tint
	   with the clock glyph, sitting right above the button it changes: one
	   line in the warn colour was overlooked next to a Save in the same hue,
	   and a question that is missed is a confirm step that was not there. */
	.ask {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		margin: var(--sp-3) var(--sp-4) 0;
		padding: var(--sp-3) var(--sp-4);
		border: 1px solid var(--accent);
		border-left-width: 4px;
		border-radius: var(--r-1);
		background: var(--accent-soft);
		color: var(--ink);
		font-size: var(--fs-3);
		font-weight: 600;
		line-height: 1.3;
	}
	.ask :global(svg) {
		flex: 0 0 auto;
		color: var(--accent);
	}
	/* The history toggle keeps the heading's own margins; Duplicate sits at
	   the far end of the same line, clear of the Save the thumb is on. */
	.entry-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		padding-right: var(--sp-4);
	}
	.entry-row .chip {
		margin: var(--sp-4) 0 var(--sp-2);
	}
	.field-label {
		padding: 0 var(--sp-4);
		margin-bottom: var(--sp-2);
		font-size: var(--fs-1);
		color: var(--ink-2);
	}
	.field {
		margin-bottom: var(--sp-3);
		padding: 0 var(--sp-4);
	}
	.pair {
		display: grid;
		/* The date input carries three fields and an icon; the time carries two. */
		grid-template-columns: 1.3fr 1fr;
		gap: var(--sp-3);
	}
	.pair.even {
		grid-template-columns: 1fr 1fr;
		align-items: end;
	}
	/* Keeps the *+ Note* chip on the input's baseline when its row-mate
	   is a full labelled field. */
	.note-slot {
		display: flex;
		align-items: center;
		min-height: 44px;
	}
	.history-head button {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		border: 0;
		padding: 0;
		background: none;
		cursor: pointer;
		font: inherit;
		color: inherit;
		text-transform: inherit;
		letter-spacing: inherit;
	}
	.history-head :global(svg) {
		transition: transform var(--dur-1) var(--ease);
	}
	.history-head button[aria-expanded='true'] :global(svg) {
		transform: rotate(90deg);
	}
	.history {
		list-style: none;
		margin: 0;
		padding: 0 var(--sp-4);
	}
	.history > li {
		padding: var(--sp-2) 0;
		border-bottom: 1px solid var(--line);
		font-size: var(--fs-1);
		color: var(--ink-2);
	}
	.history .line {
		display: flex;
		justify-content: space-between;
		gap: var(--sp-3);
	}
	.history time {
		color: var(--ink-3);
		white-space: nowrap;
	}
	.changes {
		list-style: none;
		margin: var(--sp-1) 0 0;
		padding: 0;
	}
	.changes li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--sp-1);
		color: var(--ink-3);
	}
	.changes .was {
		text-decoration: line-through;
	}
	.changes .now {
		color: var(--ink);
	}
</style>
