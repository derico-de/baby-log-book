<script lang="ts">
	/* What she ate: the Foods on this Meal, and the way to the next one.

	   The picked Foods stand above the input and the choices below it. The sheet
	   grows upwards, so a new row never moves the input or the chip under the
	   thumb.

	   Two ways in, for two moments. With nothing typed, the chips are the Foods
	   she ate last, because lunch is mostly something she has had before; a chip
	   stays where it is when it is picked, and a second tap takes it back. Once
	   something is typed, the chips give way to a list that forgives accents and
	   typos, and only below what it found does it offer to add a new Food.

	   A new Food is written with the Meal, not when it is picked, so taking it
	   off again leaves no misspelling in the catalogue. */
	import { tick, untrack } from 'svelte';
	import { app } from '$client/state.svelte';
	import { randomId } from '$client/id';
	import { highlightParts } from '$domain/filter';
	import { FOOD_RANK, foodsByUse, sameFoodName, searchFoods, type PickedFood } from '$domain/foods';
	import type { MealAmount } from '$domain/types';
	import * as m from '$lib/paraglide/messages';
	import Icon from './Icon.svelte';

	interface Props {
		picked: PickedFood[];
		/** What stands in the input, so the sheet can tell that a Food is still
		    being typed. */
		query: string;
		/** Starts with the way to the next Food behind a chip: a saved Meal is
		    mostly opened to correct the Foods it has. */
		folded?: boolean;
	}
	let { picked = $bindable(), query = $bindable(), folded = false }: Props = $props();

	let finding = $state(untrack(() => !folded || picked.length === 0));

	/** Three rows of chips on a 360px phone. */
	const RECENT = 8;
	/** As many answers as stay above the keyboard on a small phone, with the
	    offer to add one below them. */
	const ANSWERS = 4;
	const AMOUNTS: Array<[MealAmount, () => string]> = [
		['tasted', () => m.amount_tasted()],
		['some', () => m.amount_some()],
		['lots', () => m.amount_lots()]
	];

	const uid = $props.id();
	let input = $state<HTMLInputElement>();
	let finder = $state<HTMLElement>();
	let showAll = $state(false);
	/** The Food whose reaction is being written. One at a time: a reaction is
	    rare, and an open field per Food would push Save off the screen. */
	let reactionOf = $state<string | null>(null);
	/** The answer the arrow keys moved to, until the query changes. */
	let moved = $state<number | null>(null);

	const typed = $derived(query.trim().replace(/\s+/g, ' '));
	const searching = $derived(typed.length > 0);
	const pickedIds = $derived(new Set(picked.map((p) => p.food_id)));

	/* --- the chips ------------------------------------------------------ */

	const catalogue = $derived(foodsByUse(app.liveFoods, app.babyEntries));
	/* A lone "1 more" would take the room of the Food it hides. */
	const recent = $derived(catalogue.length > RECENT + 1 ? catalogue.slice(0, RECENT) : catalogue);
	const others = $derived(catalogue.slice(recent.length).sort((a, b) => a.name.localeCompare(b.name)));

	/* --- the answers ---------------------------------------------------- */

	interface Choice {
		id: string;
		name: string;
	}

	/* A new Food picked a moment ago is not in the catalogue yet, but typing it
	   again has to find it rather than add it twice. */
	const matches = $derived(
		searchFoods(
			[
				...picked
					.filter((p) => p.isNew)
					.map((p) => ({ id: p.food_id, name: p.name, household_id: '', deleted_at: null })),
				...catalogue
			],
			query
		).slice(0, ANSWERS)
	);
	/* Offered beside `Möhre` when `Mohre` was typed: the accent may be the whole
	   difference between two Foods, and only the Member knows. */
	const canAdd = $derived(searching && !matches.some((match) => sameFoodName(match.food.name, typed)));
	const isExact = $derived(matches[0]?.rank === FOOD_RANK.exact);

	/** The answer Enter takes. Only a name that begins the way the query does is
	    taken unasked; anything looser waits for a tap, and Enter adds the words
	    as they were typed. */
	const active = $derived.by(() => {
		if (moved != null) return moved;
		if (isExact) return 0;
		const begins = matches.filter((match) => match.rank <= FOOD_RANK.word);
		if (begins.length === 0) return matches.length;
		return Math.max(
			0,
			begins.findIndex((match) => !pickedIds.has(match.food.id))
		);
	});

	/* The list keeps the height it may need, so the input above it stands still
	   while the answers come and go. */
	const rows = $derived(Math.min(catalogue.length, ANSWERS) + 1);

	/* --- picking -------------------------------------------------------- */

	function put(food: Choice, isNew = false) {
		if (pickedIds.has(food.id)) return;
		picked = [...picked, { food_id: food.id, name: food.name, isNew, amount: null, reaction: null }];
	}

	function remove(id: string) {
		picked = picked.filter((p) => p.food_id !== id);
		if (reactionOf === id) reactionOf = null;
		/* With no Food left, the next one is all there is to do here. */
		if (picked.length === 0) finding = true;
	}

	function find(event: MouseEvent) {
		finding = true;
		/* A tap leaves the keyboard down, because the chips may be enough. Whoever
		   pressed a key to get here has lost the button they were on. */
		if (event.detail === 0) void tick().then(() => input?.focus());
	}

	function toggle(food: Choice) {
		if (pickedIds.has(food.id)) remove(food.id);
		else put(food);
	}

	function change(id: string, fields: Partial<PickedFood>) {
		picked = picked.map((p) => (p.food_id === id ? { ...p, ...fields } : p));
	}

	function clear() {
		query = '';
		moved = null;
		/* The next Food is typed straight after this one. */
		input?.focus({ preventScroll: true });
	}

	/** Takes an answer by its place in the list; the one after the last match is
	    the offer to add. */
	function take(index: number) {
		if (index < matches.length) put(matches[index].food);
		else put({ id: randomId(), name: typed }, true);
		clear();
	}

	/** Called by Save, so that a name still in the input is not dropped. A Food
	    typed out in full joins the Meal and the save goes on. Anything less is
	    put on the list for the Member to look at first, and the answer is false:
	    Save does not guess. */
	export function settle(): boolean {
		if (!searching) return true;
		const certain = isExact;
		take(certain ? 0 : active);
		return certain;
	}

	function onkeydown(event: KeyboardEvent) {
		/* Enter that ends an IME composition belongs to the keyboard. */
		if (event.isComposing) return;
		const last = matches.length - (canAdd ? 0 : 1);
		if (event.key === 'Enter') {
			event.preventDefault();
			if (searching) take(active);
			else input?.blur();
		} else if (event.key === 'Escape' && searching) {
			/* Clears the search; the next one closes the sheet. */
			event.stopPropagation();
			clear();
		} else if (searching && event.key === 'ArrowDown') {
			event.preventDefault();
			moved = active >= last ? 0 : active + 1;
		} else if (searching && event.key === 'ArrowUp') {
			event.preventDefault();
			moved = active <= 0 ? last : active - 1;
		}
	}

	/* --- staying put ---------------------------------------------------- */

	/** A tap on a button takes the focus from the input, which folds the keyboard
	    away and moves everything under the thumb. Whoever is typing goes on
	    typing. */
	function keepFocus(el: HTMLElement) {
		const hold = (event: MouseEvent) => {
			if (!(event.target as Element).closest('input, label')) event.preventDefault();
		};
		el.addEventListener('mousedown', hold);
		return () => el.removeEventListener('mousedown', hold);
	}

	/* The answers stand below the input, and on a phone so does the keyboard. */
	$effect(() => {
		if (searching) finder?.scrollIntoView?.({ block: 'start' });
	});

	function show(el: HTMLElement) {
		void tick().then(() => el.scrollIntoView?.({ block: 'nearest' }));
	}

	function focus(el: HTMLElement) {
		el.focus();
	}
</script>

{#snippet chip(food: Choice)}
	<button class="chip" type="button" aria-pressed={pickedIds.has(food.id)} onclick={() => toggle(food)}>
		{food.name}
	</button>
{/snippet}

<div class="picker" {@attach keepFocus}>
	{#if picked.length > 0}
		<ul class="plate" aria-label={m.sheet_foods()}>
			{#each picked as food (food.food_id)}
				{@const writing = reactionOf === food.food_id}
				<li {@attach show}>
					<div class="line">
						<!-- The reaction borrows the row's own height: it is one tap away
						     and costs the list nothing until someone has one to write. -->
						<button
							class="what"
							type="button"
							aria-expanded={writing}
							onclick={() => (reactionOf = writing ? null : food.food_id)}
						>
							<span class="name">{food.name}</span>
							<span class="reaction">
								{#if writing}
									{m.sheet_reaction()}
								{:else if food.reaction}
									{food.reaction}
								{:else}
									<Icon name="plus" size={12} />
									{m.sheet_reaction()}
								{/if}
							</span>
						</button>
						<div class="seg amount" role="group" aria-label="{food.name}: {m.sheet_amount()}">
							{#each AMOUNTS as [amount, label] (amount)}
								<button
									type="button"
									aria-pressed={food.amount === amount}
									onclick={() => change(food.food_id, { amount: food.amount === amount ? null : amount })}
								>
									{label()}
								</button>
							{/each}
						</div>
						<button
							class="remove"
							type="button"
							aria-label={m.sheet_food_remove({ name: food.name })}
							onclick={() => remove(food.food_id)}
						>
							<Icon name="x" size={18} />
						</button>
					</div>
					{#if writing}
						<input
							type="text"
							aria-label="{food.name}: {m.sheet_reaction()}"
							placeholder={m.sheet_reaction()}
							value={food.reaction ?? ''}
							oninput={(event) => change(food.food_id, { reaction: event.currentTarget.value || null })}
							onkeydown={(event) => {
								if (event.key === 'Enter' && !event.isComposing) reactionOf = null;
							}}
							{@attach focus}
						/>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if !finding}
		<button class="chip" type="button" onclick={find}>
			<Icon name="plus" />
			{m.sheet_food_add()}
		</button>
	{:else}
		<div {@attach folded && show}>{@render next()}</div>
	{/if}
</div>

{#snippet next()}
	<div class="finder" bind:this={finder}>
		<label>
			{m.sheet_food_add()}
			<!-- Autocorrect knows words, not Foods, and turns the one into the other
			     between the last letter and Enter. -->
			<input
				type="text"
				role="combobox"
				aria-expanded={searching}
				aria-controls="{uid}-answers"
				aria-autocomplete="list"
				aria-activedescendant={searching ? `${uid}-${active}` : undefined}
				autocomplete="off"
				autocorrect="off"
				spellcheck="false"
				enterkeyhint="done"
				maxlength="100"
				bind:this={input}
				bind:value={query}
				oninput={() => (moved = null)}
				{onkeydown}
			/>
		</label>
		{#if query.length > 0}
			<button class="clear" type="button" aria-label={m.clear()} onclick={clear}>
				<Icon name="x" size={18} />
			</button>
		{/if}
	</div>

	{#if searching}
		<div
			class="answers"
			id="{uid}-answers"
			role="listbox"
			aria-label={m.sheet_foods()}
			style:min-height="calc({rows} * var(--tap))"
		>
			{#each matches as { food }, index (food.id)}
				<button
					type="button"
					role="option"
					tabindex="-1"
					id="{uid}-{index}"
					aria-selected={active === index}
					onclick={() => take(index)}
				>
					<span class="name"
						>{#each highlightParts(food.name, typed) as part, at (at)}{#if part.hit}<mark>{part.text}</mark
								>{:else}{part.text}{/if}{/each}</span
					>
					{#if pickedIds.has(food.id)}
						<span class="added"><Icon name="check" size={15} /> {m.sheet_food_added()}</span>
					{/if}
				</button>
			{/each}
			{#if canAdd}
				<button
					type="button"
					role="option"
					tabindex="-1"
					id="{uid}-{matches.length}"
					aria-selected={active === matches.length}
					onclick={() => take(matches.length)}
				>
					<Icon name="plus" size={18} />
					<span class="name">{m.sheet_food_new({ name: typed })}</span>
				</button>
			{/if}
		</div>
	{:else if catalogue.length === 0}
		{#if picked.length === 0}
			<p class="first">{m.sheet_food_first()}</p>
		{/if}
	{:else}
		<div class="known" role="group" aria-label={m.sheet_foods()}>
			{#each recent as food (food.id)}
				{@render chip(food)}
			{/each}
			{#if others.length > 0 && !showAll}
				<button class="chip more" type="button" onclick={() => (showAll = true)}>
					{m.sheet_food_more({ count: others.length })}
				</button>
			{/if}
		</div>
		{#if showAll && others.length > 0}
			<div class="known rest" role="group" aria-label={m.settings_foods()}>
				{#each others as food (food.id)}
					{@render chip(food)}
				{/each}
			</div>
		{/if}
	{/if}
{/snippet}

<style>
	.picker {
		padding: 0 var(--sp-4);
		margin-bottom: var(--sp-4);
	}
	/* Pico hangs a margin under every button, and here the lists space them. */
	.picker button {
		margin: 0;
	}

	/* ---- the Foods on this Meal ---- */

	.plate {
		container-type: inline-size;
		list-style: none;
		margin: 0 0 var(--sp-4);
		padding: 0;
	}
	/* Pico marks and indents every list item. */
	.plate li {
		list-style: none;
		margin: 0;
		border-bottom: 1px solid var(--line);
	}
	.plate li > input {
		margin: 0 0 var(--sp-2);
	}
	.line {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto var(--tap);
		align-items: center;
		padding: var(--sp-1) 0;
		/* The cross is drawn in the middle of its 48px target; this lines it up
		   with the edge the input keeps. */
		margin-right: calc(var(--sp-3) * -1);
	}
	.what {
		min-width: 0;
		min-height: var(--tap);
		padding: 0 var(--sp-2) 0 0;
		border: 0;
		background: none;
		color: var(--ink);
		text-align: left;
		line-height: 1.25;
	}
	.what .name {
		display: block;
		font-size: var(--fs-3);
		font-weight: var(--fw-medium);
		overflow-wrap: anywhere;
	}
	.what .reaction {
		display: flex;
		align-items: center;
		gap: var(--sp-1);
		font-size: var(--fs-1);
		font-weight: var(--fw-normal);
		color: var(--ink-2);
		overflow-wrap: anywhere;
	}
	.amount {
		margin: 0;
	}
	/* As wide as its word: three equal shares would leave the name no room. */
	.amount button {
		flex: none;
		min-width: 44px;
		min-height: 44px;
		font-size: var(--fs-1);
	}
	.amount button[aria-pressed='true'] {
		background: var(--surface-raised);
		color: var(--ink);
		box-shadow: var(--shadow);
	}
	.remove,
	.clear {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink-2);
	}
	/* Too narrow for a name beside its amounts: they take the line below. */
	@container (max-width: 18.5rem) {
		.line {
			grid-template-columns: minmax(0, 1fr) var(--tap);
		}
		.amount {
			grid-row: 2;
			grid-column: 1 / -1;
			margin: 0 var(--sp-3) var(--sp-2) 0;
		}
		.amount button {
			flex: 1;
		}
	}

	/* ---- the input ---- */

	.finder {
		position: relative;
		scroll-margin-top: var(--sp-2);
	}
	.finder label,
	.finder input {
		margin: 0;
	}
	.finder input {
		/* Keeps a long name out from under the cross. */
		padding-right: var(--tap);
	}
	.clear {
		position: absolute;
		right: 0;
		bottom: 0;
	}

	/* ---- nothing typed: the Foods she knows ---- */

	.known {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
	}
	.known.rest {
		margin-top: var(--sp-4);
	}
	.picker .chip {
		position: relative;
		min-height: 40px;
		max-width: 100%;
		white-space: normal;
		overflow-wrap: anywhere;
	}
	/* Drawn at 40px and tapped at 48: the target reaches halfway across the gap
	   to the next chip. */
	.picker .chip::before {
		content: '';
		position: absolute;
		inset: calc(var(--sp-1) * -1);
	}
	.known .more {
		border-style: dashed;
	}
	.first {
		margin: var(--sp-2) 0 0;
		font-size: var(--fs-2);
		color: var(--ink-2);
	}

	/* ---- something typed: the answers ---- */

	.answers {
		margin-top: var(--sp-1);
	}
	.answers button {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		width: 100%;
		min-height: var(--tap);
		padding: var(--sp-1) var(--sp-3);
		border: 0;
		border-radius: var(--r-1);
		background: none;
		color: var(--ink);
		font-size: var(--fs-3);
		font-weight: var(--fw-normal);
		text-align: left;
	}
	.answers button[aria-selected='true'] {
		background: var(--surface-2);
	}
	.answers .name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.answers .added {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		font-size: var(--fs-1);
		color: var(--ink-2);
	}
	.answers :global(svg) {
		flex: none;
	}
</style>
