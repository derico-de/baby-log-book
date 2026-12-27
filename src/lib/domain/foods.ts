/* Finding a Food again.

   The catalogue is only worth keeping if a Food is easier to find than to type
   a second time: every "Mohre" added beside "Möhre" splits its history and its
   first exposure in two. So the search forgives what a thumb gets wrong, and
   it offers what it found before it offers to add anything.

   The order is read off the Meals and never stored, the way Milestone
   suggestions are (ADR-0011): correct a Meal and the order follows. */

import type { Entry, Food, MealFood, MealPayload } from './types';

/** A Food on its way into a Meal. A new one is in no catalogue until the Meal
    is saved, so taking it off again leaves nothing behind. */
export interface PickedFood extends MealFood {
	name: string;
	isNew: boolean;
}

/** A saved Meal's Foods, as the picker takes them. */
export function pickedFrom(foods: MealFood[], nameOf: (foodId: string) => string): PickedFood[] {
	return foods.map((food) => ({ ...food, name: nameOf(food.food_id), isNew: false }));
}

/** The Foods as a Meal stores them. Built field by field: what the picker holds
    is a reactive proxy, and IndexedDB's structured clone refuses a Proxy. */
export function mealFoods(picked: PickedFood[]): MealFood[] {
	return picked.map(({ food_id, amount, reaction }) => ({ food_id, amount, reaction: reaction?.trim() || null }));
}

/** Whether two lists say the same about the same Foods. The order says nothing,
    so taking a Food off and putting it back is not a correction. */
export function sameMealFoods(a: MealFood[], b: MealFood[]): boolean {
	const said = new Map(b.map((food) => [food.food_id, food]));
	return (
		a.length === b.length &&
		a.every((food) => {
			const other = said.get(food.food_id);
			return (
				other != null &&
				other.amount === food.amount &&
				(other.reaction?.trim() || null) === (food.reaction?.trim() || null)
			);
		})
	);
}

/** How a name answers a query, best first. */
export const FOOD_RANK = {
	/** The same name, give or take case, accents and spaces. */
	exact: 0,
	/** The name begins with the query. */
	start: 1,
	/** Every word of the query begins a word of the name. */
	word: 2,
	/** The query is somewhere inside: `kartoffel` in `Süßkartoffel`. */
	inside: 3,
	/** A letter or two off: `bannane` for `Banane`. */
	typo: 4
} as const;
export type FoodRank = (typeof FOOD_RANK)[keyof typeof FOOD_RANK];

export interface FoodMatch {
	food: Food;
	rank: FoodRank;
}

/** A name as it is compared for being the same name, accents included. */
function plain(name: string): string {
	return name.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase();
}

export function sameFoodName(a: string, b: string): boolean {
	return plain(a) === plain(b);
}

interface Key {
	words: string[];
	/** The words run together, so `Apfel Brei` and `Apfelbrei` are one name. */
	joined: string;
}

function keyOf(text: string): Key {
	const words = text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/ß/g, 'ss')
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);
	return { words, joined: words.join('') };
}

/** The ways a name is typed without its accents. German has two: `Möhre` is
    `Mohre` on a hurried keyboard and `Moehre` on a careful one. */
function keysOf(text: string): Key[] {
	const lower = plain(text);
	const spelled = lower.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
	return spelled === lower ? [keyOf(lower)] : [keyOf(lower), keyOf(spelled)];
}

/** Typos forgiven in a word of this length. Short words get none: one letter
    off `Reis` is `Eis`, which is another Food. */
function typosAllowed(length: number): number {
	return length < 5 ? 0 : length < 8 ? 1 : 2;
}

/** Double letters are the slip that food names invite most, and often twice in
    one word: `Karrote` for `Karotte`. Read as single ones, they cost nothing. */
function undoubled(word: string): string {
	return word.replace(/(.)\1+/gu, '$1');
}

/** Whether what was typed is a few typos away from the name or from its
    beginning, so a Food is found before it is typed to the end. A typo is a letter too
    many, too few, wrong, or swapped with its neighbour. */
function nearStart(typed: string, name: string): boolean {
	const query = undoubled(typed);
	const word = undoubled(name);
	if (query.length < 3) return false;

	let beforeLast: number[] = [];
	let last = Array.from({ length: word.length + 1 }, (_, j) => j);
	for (let i = 1; i <= query.length; i += 1) {
		const row = [i];
		for (let j = 1; j <= word.length; j += 1) {
			const wrong = query[i - 1] === word[j - 1] ? 0 : 1;
			let cost = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + wrong);
			if (i > 1 && j > 1 && query[i - 1] === word[j - 2] && query[i - 2] === word[j - 1]) {
				cost = Math.min(cost, beforeLast[j - 2] + 1);
			}
			row.push(cost);
		}
		beforeLast = last;
		last = row;
	}
	/* The smallest cost over the whole last row is the distance to the nearest
	   beginning of the word. */
	return Math.min(...last) <= typosAllowed(query.length);
}

function rankKey(name: Key, query: Key): FoodRank | null {
	if (name.joined === query.joined) return FOOD_RANK.exact;
	if (name.joined.startsWith(query.joined)) return FOOD_RANK.start;
	if (query.words.every((q) => name.words.some((w) => w.startsWith(q)))) return FOOD_RANK.word;
	if (name.joined.includes(query.joined) || query.words.every((q) => name.joined.includes(q))) {
		return FOOD_RANK.inside;
	}
	const near = (q: string) => name.joined.includes(q) || name.words.some((w) => nearStart(q, w));
	if (nearStart(query.joined, name.joined) || query.words.every(near)) return FOOD_RANK.typo;
	return null;
}

/** The Foods that answer a query, best first. Foods that answer it equally well
    keep the order they came in, which is the order of use. */
export function searchFoods(foods: Food[], query: string): FoodMatch[] {
	const asked = keysOf(query).filter((key) => key.joined.length > 0);
	if (asked.length === 0) return [];

	const matches: FoodMatch[] = [];
	for (const food of foods) {
		const ranks = keysOf(food.name)
			.flatMap((name) => asked.map((key) => rankKey(name, key)))
			.filter((rank) => rank != null);
		if (ranks.length > 0) matches.push({ food, rank: Math.min(...ranks) as FoodRank });
	}
	return matches.sort((a, b) => a.rank - b.rank);
}

/** The catalogue in the order a Meal needs it: what this Baby ate last comes
    first, and what she never had follows by name.

    Two Devices that were offline can each have added the same name. They read
    as one Food here, and the one eaten last stands for both. */
export function foodsByUse(foods: Food[], babyEntries: Entry[]): Food[] {
	const eaten = new Map<string, number>();
	for (const entry of babyEntries) {
		if (entry.type !== 'meal' || entry.deleted_at != null) continue;
		for (const { food_id } of (entry.payload as MealPayload).foods) {
			eaten.set(food_id, Math.max(eaten.get(food_id) ?? 0, entry.occurred_at));
		}
	}

	const seen = new Set<string>();
	return foods
		.filter((food) => food.deleted_at == null)
		.sort((a, b) => (eaten.get(b.id) ?? 0) - (eaten.get(a.id) ?? 0) || a.name.localeCompare(b.name))
		.filter((food) => {
			const name = plain(food.name);
			if (seen.has(name)) return false;
			seen.add(name);
			return true;
		});
}
