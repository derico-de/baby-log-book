<script lang="ts">
	/* The bottom sheet — one of the six components Pico does not have.

	   Only Feeds, Measurements and Milestones open one, plus the entry detail and
	   the extra filter facets. Everything else in the app is a direct action.

	   An open sheet owns the back gesture: opening pushes a shallow history
	   entry, so Android's back button closes the sheet instead of leaving the
	   app. Closing any other way — cancel, save, scrim, Escape — consumes that
	   entry again, so history ends up exactly where it started.

	   The on-screen keyboard lies over the page instead of shrinking it, so a
	   sheet at the bottom of the page is a sheet behind the keyboard. While one
	   is up, the sheet stands on it and fits the room that is left. */
	import { onMount, tick } from 'svelte';
	import { pushState } from '$app/navigation';
	import type { FacetKey } from '$domain/filter';
	import * as m from '$lib/paraglide/messages';
	import Icon, { type IconName } from './Icon.svelte';

	interface Props {
		title: string;
		/** A typed sheet leads with its type's glyph disc (issue 24); the
		    filter sheet passes neither and keeps the bare title. */
		icon?: IconName;
		t?: FacetKey;
		onclose: () => void;
		children: import('svelte').Snippet;
	}
	let { title, icon, t, onclose, children }: Props = $props();

	onMount(() => {
		/* Outside the SvelteKit router — component tests mount this bare —
		   there is no history to own, and the sheet simply has no back entry. */
		try {
			pushState('', { sheet: true });
		} catch {
			return;
		}
		let inHistory = true;
		const pop = () => {
			inHistory = false;
			onclose();
		};
		window.addEventListener('popstate', pop);
		return () => {
			window.removeEventListener('popstate', pop);
			if (inHistory) history.back();
		};
	});

	/** Anything less is a browser bar sliding in, not a keyboard. */
	const KEYBOARD_MIN_PX = 120;
	/** The same share of the room the stylesheet gives a sheet without one. */
	const SHARE = 0.9;

	let sheet = $state<HTMLElement>();
	let keyboard = $state<{ covers: number; leaves: number } | null>(null);

	onMount(() => {
		const view = window.visualViewport;
		if (!view) return;
		const measure = () => {
			const wasUp = keyboard != null;
			const up = view.scale === 1 && window.innerHeight - view.height >= KEYBOARD_MIN_PX;
			keyboard = up
				? {
						/* iOS also slides the page under the keyboard to show the field,
						   and what it has slid is no longer covered. */
						covers: Math.max(0, window.innerHeight - view.height - view.offsetTop),
						leaves: view.height
					}
				: null;
			/* The sheet has just become shorter around the field being typed in. */
			if (up && !wasUp) {
				void tick().then(() => sheet?.querySelector(':focus')?.scrollIntoView?.({ block: 'nearest' }));
			}
		};
		measure();
		view.addEventListener('resize', measure);
		view.addEventListener('scroll', measure);
		return () => {
			view.removeEventListener('resize', measure);
			view.removeEventListener('scroll', measure);
		};
	});

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') onclose();
	}
</script>

<svelte:window {onkeydown} />

<button class="scrim" type="button" aria-label={m.close()} onclick={onclose}></button>
<div
	class="sheet"
	role="dialog"
	aria-modal="true"
	aria-label={title}
	bind:this={sheet}
	style:bottom={keyboard ? `${keyboard.covers}px` : undefined}
	style:max-height={keyboard ? `${keyboard.leaves * SHARE}px` : undefined}
>
	{#if icon}
		<header class="sheet-head">
			<span class="glyph" data-t={t}><Icon name={icon} /></span>
			<h3>{title}</h3>
		</header>
	{:else}
		<h3>{title}</h3>
	{/if}
	{@render children()}
</div>
