<script lang="ts">
	/* The sticky header. Spec §8.4.

	   It carries the due information and stays visible while the timeline scrolls
	   under it, because it is the numbers people check constantly — a two-column
	   grid, sleep on the left, feed on the right, three short rows deep:

	     - Title per column: what the column reports.
	     - State per column: the state word and its elapsed figure on one line
	       (`asleep 5m`, `since last feed 22m`). The figure is the loudest
	       thing in the header — loud through size at a normal weight, never
	       through boldness — and the word beside it stays small and quiet.
	       The sleep column swaps its word on state (`asleep` / `awake`);
	       while a Sleep runs the Wake Window is simply not shown, because it
	       cannot apply.
	     - Due word and bar per column: the word on a line of its own (`due:`,
	       `wake up in:`, `overdue:`), and under it the bar — the share of the
	       interval that has run, filled from the left, with the countdown at
	       its left end and the clock face it lands on at its right
	       (`55m ······ → 21:18`) — the fill is heading for the instant
	       printed at its end, and the arrow says so in every language. The
	       bar is also the live marker: grey while the column
	       is idle, the type colour while its session runs or it is the next
	       due. A running Sleep has no Wake
	       Window; its bar fills toward the end of what the Sleep is allowed
	       instead — the Nap Length from the instant she went down, or the Day
	       Start once it counts as a Night Sleep (ADR-0046) — and reads
	       `wake up in:` over `25m ······ → 16:25`, because her allowance is
	       not a due; past it, `woke up due:` over `30m ago ······ → 15:30`.
	     - Empty state per column: nothing logged means the word alone — no
	       elapsed figure and no bar. Never compute a due instant from nothing.
	     - Overdue shifts once and never again: the full bar takes the brand
	       colour and the label turns to `overdue 20m`. No second colour,
	       no red at 2h, no badge — escalation is nagging with extra steps. */
	import { app } from '$client/state.svelte';
	import { clockTime, dateShort, duration, millilitres, plural } from '$lib/i18n/format';
	import { ageInMonths, dayBucketOf } from '$domain/time';
	import * as m from '$lib/paraglide/messages';
	import Icon from './Icon.svelte';

	interface Props {
		onFilter: () => void;
	}
	let { onFilter }: Props = $props();

	const header = $derived(app.header);
	const baby = $derived(app.baby);
	const babies = $derived(app.liveBabies);
	const zone = $derived(app.zone);

	/** `Lina · 4 months` — the age rides along with the name (spec §8.4). */
	const babyLine = $derived.by(() => {
		if (!baby) return '';
		const months = ageInMonths(baby.birth_date, app.now, zone);
		const age =
			months === 0
				? m.age_newborn()
				: plural(months, { one: m.baby_age_months_one, few: m.baby_age_months_few, other: m.baby_age_months_other });
		return `${baby.name} · ${age}`;
	});

	/** The figures the due bar reads — both column shapes carry them. */
	type Due = {
		dueAt: number | null;
		remainingMs: number | null;
		overdue: boolean;
		overdueMs: number | null;
		progress: number | null;
	};

	/** The word over the bar and the figure at its near end: `due:` / `1h19`,
	    then `overdue:` / `1h19` — the word says which way the figure counts,
	    so it carries no sign. A running Sleep's instant is her wake-up, not a
	    due: `wake up in` / `25m`, then `woke up due` / `30m ago` — `ago` rides
	    with the figure, inside the bar. */
	function nearEnd(state: Due, asleep: boolean): [word: string, figure: string] {
		const left = duration(state.remainingMs ?? 0);
		const past = duration(state.overdueMs ?? 0);
		if (asleep) {
			return state.overdue
				? [m.header_woke_label(), m.header_woke_ago({ elapsed: past })]
				: [m.header_wake_label(), left];
		}
		return state.overdue ? [m.header_overdue_label(), past] : [m.header_due_label(), left];
	}

	/* Which column is next due — the Feed and the Wake Window race on the same
	   clock, and the nearer instant wins. It is a separate fact from a running
	   session: while a Sleep runs the Sleep column is live and the Feed column
	   may still be the one about to come up, so both can carry the marker. The
	   running Sleep's own instant is left out of the race — it is the end of
	   her allowance, not something due, and its column is already marked. */
	const nextDue = $derived.by(() => {
		const sleepAt = header?.sleep.running ? null : (header?.sleep.dueAt ?? null);
		const feedAt = header?.feed.dueAt ?? null;
		if (feedAt == null) return sleepAt == null ? null : 'sleep';
		if (sleepAt == null) return 'feed';
		return feedAt <= sleepAt ? 'feed' : 'sleep';
	});

	/* `650 ml · 2 meals` — what she has taken in since the Day Start. The
	   millilitres are the bottles'; a day without any counts its feeds instead,
	   because the breast has no volume to state.

	   One figure says `today`, or `150 ml` would read as the last bottle. Two
	   figures are plainly a tally, and with the word the line would wrap on a
	   360px phone in German and Romanian. */
	const intake = $derived.by(() => {
		if (!header) return '';
		const { volumeMl, feeds, meals } = header.intake;
		const parts: string[] = [];
		if (volumeMl != null) parts.push(millilitres(volumeMl));
		else if (feeds > 0 || meals === 0) {
			parts.push(
				plural(feeds, { one: m.header_feeds_one, few: m.header_feeds_few, other: m.header_feeds_other })
			);
		}
		if (meals > 0) {
			parts.push(
				plural(meals, { one: m.header_meals_one, few: m.header_meals_few, other: m.header_meals_other })
			);
		}
		return parts.length > 1 ? parts.join(' · ') : m.header_intake_today({ value: parts[0] });
	});

	/* `last poop today` — a reported fact against the day bucket, not calendar
	   midnight, and deliberately no colour shift: the gap is stated, never
	   escalated. */
	const lastPoop = $derived.by(() => {
		const at = header?.nappies.lastPoopAt;
		if (at == null) return null;
		const bucket = dayBucketOf(at, app.dayStart, zone);
		if (bucket === app.todayKey) return m.header_last_poop_today();
		if (bucket === app.yesterdayKey) return m.header_last_poop_yesterday();
		return m.header_last_poop_on({ when: dateShort(at, zone) });
	});
</script>

<!-- `awake 30m` — the state word as a quiet caption, the figure beside it in
     the full ink, two steps up the scale and tabular digits so it does not
     jitter as it ticks. Where the word is too long to share the line
     (`seit letzter Mahlzeit`) the figure drops to a line of its own, whole,
     rather than the word being cut. A column with nothing logged prints the
     word alone. -->
{#snippet stat(label: string, value: string | null)}
	<div class="live-stat">
		<span class="live-label">{label}</span>
		{#if value != null}<span class="live-num">{value}</span>{/if}
	</div>
{/snippet}

<!-- The word over the bar, a colon pointing it at the bar's two figures: the
     countdown at its left end, the clock face at its right behind an arrow
     (`→ 21:18`) — one glyph that reads the same in every language and is
     not read aloud; the reader hears the joiner (`at`) instead, which is not
     seen. The bar is two layers of the same two figures. The lower one is
     ink on the track; the upper one is the fill — the type
     colour, or the brand colour once overdue — carrying its own ink and
     clipped to the share that has run, so the figures stay legible on both
     sides of the edge in every appearance. -->
{#snippet bar(word: string, figure: string, joiner: string | null, at: string, progress: number, overdue: boolean)}
	<div class="live-due"><span class="live-word">{word}:</span></div>
	<div class="live-bar" data-over={overdue ? '1' : '0'} style:--p={progress}>
		<span class="live-bar-text"><span class="live-count">{figure}</span><span class="sr-only">{joiner == null ? ' ' : ` ${joiner} `}</span><span class="live-at"><span aria-hidden="true">→</span>{' '}{at}</span></span>
		<span class="live-bar-fill" aria-hidden="true"><span class="live-count">{figure}</span><span class="live-at">→ {at}</span></span>
	</div>
{/snippet}

<!-- `due:` over `1h19 ······ → 21:18`: how long is left at the near end, the
     clock face it lands on at the far end, the fill between them heading for
     it. Overdue turns the word to `overdue`, and the whole bar shifts to the
     brand colour — the one shift, no second one. While she sleeps the instant
     is her wake-up, not a due: `wake up in:` over `25m ······ → 16:25`, then
     `woke up due:` over `30m ago ······ → 15:30`. -->
{#snippet dueBar(state: Due, asleep = false)}
	{@const [word, figure] = nearEnd(state, asleep)}
	{@render bar(
		word,
		figure,
		m.header_due_at(),
		clockTime(state.dueAt ?? 0, zone),
		state.progress ?? 1,
		state.overdue
	)}
{/snippet}

<header class="head">
	<div class="head-top">
		{#if babies.length > 1}
			<button
				class="baby"
				type="button"
				onclick={() => {
					const index = babies.findIndex((b) => b.id === baby?.id);
					void app.selectBaby(babies[(index + 1) % babies.length].id);
				}}
			>
				<span class="baby-dot">{baby?.name.slice(0, 1) ?? '?'}</span>
				{babyLine}
			</button>
		{:else}
			<span class="baby">
				<span class="baby-dot">{baby?.name.slice(0, 1) ?? '?'}</span>
				{babyLine}
			</span>
		{/if}
		<div class="head-actions">
			<button class="icon-btn" type="button" onclick={onFilter} aria-label={m.filter_open()}>
				<Icon name="search" />
			</button>
		</div>
	</div>

	{#if header}
		<div class="live-grid">
			<!-- The column to watch takes the live colour in its bar — a running
			     session, and whichever column is next due; the other keeps the
			     quiet grey fill, so the marker is a colour shift on a bar that is
			     always there — no badge, no extra word, and no text moves or
			     resizes for it. -->
			<div class="live-cell" data-t="sleep" data-live={header.sleep.running || nextDue === 'sleep' ? '1' : '0'}>
				<div class="live-title">{m.header_sleep_title()}</div>
				{#if header.sleep.running}
					<!-- While a Sleep runs there is no Wake Window to show: the bar
					     fills toward the end of the Sleep's allowance instead — the
					     Nap Length, or the Day Start for a Night Sleep — and flips
					     once she has slept past it, exactly as the Feed's does. -->
					{@render stat(m.header_asleep_label(), duration(header.sleep.asleepMs ?? 0))}
					{@render dueBar(header.sleep, true)}
				{:else if header.sleep.awakeMs != null}
					{@render stat(m.header_awake_label(), duration(header.sleep.awakeMs))}
					{#if header.sleep.dueAt != null}
						{@render dueBar(header.sleep)}
					{/if}
				{:else}
					{@render stat(m.header_no_sleep_yet(), null)}
				{/if}
			</div>

			<div class="live-cell" data-t="feed" data-live={header.feed.running || nextDue === 'feed' ? '1' : '0'}>
				<div class="live-title">{m.header_feed_title()}</div>
				{#if header.feed.elapsedMs == null}
					<!-- Never compute a due instant from nothing. -->
					{@render stat(m.header_no_feed_yet(), null)}
				{:else if header.feed.absolute}
					<!-- Past a day the date moves into the word, so the figure stays a
					     clock time and never outgrows its column. -->
					{@render stat(
						m.header_last_feed_at({ when: dateShort(header.feed.lastAt ?? 0, zone) }),
						clockTime(header.feed.lastAt ?? 0, zone)
					)}
				{:else}
					{@render stat(m.header_since_last_feed(), duration(header.feed.elapsedMs))}
				{/if}
				{#if header.feed.dueAt != null}
					{@render dueBar(header.feed)}
				{/if}
			</div>
		</div>

		<div class="due-quiet">
			<span>{intake}</span>
			{#if lastPoop}
				<span>{lastPoop}</span>
			{/if}
		</div>
	{/if}
</header>
