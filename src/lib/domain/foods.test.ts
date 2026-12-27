import { describe, expect, it } from 'vitest';
import { FOOD_RANK, foodsByUse, sameFoodName, searchFoods } from './foods';
import type { Entry, Food } from './types';

const food = (name: string, id = name, deleted_at: number | null = null): Food => ({
	id,
	household_id: 'h1',
	name,
	deleted_at
});

const foods = (...names: string[]) => names.map((name) => food(name));

const meal = (at: number, ids: string[], over: Partial<Entry> = {}): Entry => ({
	id: `m-${at}`,
	household_id: 'h1',
	baby_id: 'b1',
	type: 'meal',
	occurred_at: at,
	ended_at: null,
	recording_zone: 'Europe/Berlin',
	note: null,
	payload: { foods: ids.map((food_id) => ({ food_id, amount: null, reaction: null })) },
	logged_by: 'mum',
	logged_at: at,
	edited_by: null,
	edited_at: null,
	deleted_at: null,
	merged_into: null,
	...over
});

const found = (catalogue: Food[], query: string) => searchFoods(catalogue, query).map((m) => m.food.name);

describe('searchFoods', () => {
	it('finds nothing for an empty query', () => {
		expect(searchFoods(foods('Banane'), '  ')).toEqual([]);
		expect(searchFoods(foods('Banane'), '-')).toEqual([]);
	});

	it('puts a name that begins with the query before one that only contains it', () => {
		expect(found(foods('Süßkartoffel', 'Rote Kartoffel', 'Kartoffel', 'Kartoffelbrei'), 'kartoffel')).toEqual([
			'Kartoffel',
			'Kartoffelbrei',
			'Rote Kartoffel',
			'Süßkartoffel'
		]);
	});

	it('keeps the order it was given between equally good answers', () => {
		expect(found(foods('Birne', 'Banane', 'Brokkoli'), 'b')).toEqual(['Birne', 'Banane', 'Brokkoli']);
	});

	it.each([
		['Mohre', 'Möhre'],
		['Moehre', 'Möhre'],
		['Möhre', 'Moehre'],
		['susskartoffel', 'Süßkartoffel'],
		['suesskartoffel', 'Süßkartoffel'],
		['paine', 'Pâine'],
		['mar', 'Măr'],
		['puree', 'Purée'],
		['APFEL brei', 'Apfelbrei'],
		['apfelbrei', 'Apfel-Brei']
	])('reads %s as %s', (typed, name) => {
		expect(searchFoods(foods(name), typed)).toEqual([{ food: food(name), rank: FOOD_RANK.exact }]);
	});

	it('finds the words of a name in any order', () => {
		expect(found(foods('Brei mit Apfel', 'Birne'), 'apfel brei')).toEqual(['Brei mit Apfel']);
	});

	it.each([
		['bannane', 'Banane', 'a letter too many'],
		['brokoli', 'Brokkoli', 'a letter too few'],
		['zuccini', 'Zucchini', 'a letter too few, further in'],
		['karrote', 'Karotte', 'the wrong letter doubled'],
		['bnaane', 'Banane', 'two letters swapped'],
		['brokol', 'Brokkoli', 'a typo in a name not typed to the end']
	])('forgives %s for %s: %s', (typed, name) => {
		expect(searchFoods(foods(name), typed)).toEqual([{ food: food(name), rank: FOOD_RANK.typo }]);
	});

	it('ranks a typo below every literal answer', () => {
		expect(found(foods('Birnen', 'Birkenbrot'), 'birken')).toEqual(['Birkenbrot', 'Birnen']);
	});

	it('forgives nothing in a short word, where one letter is another Food', () => {
		expect(found(foods('Eis', 'Mais'), 'reis')).toEqual([]);
	});
});

describe('foodsByUse', () => {
	const catalogue = foods('Apfel', 'Banane', 'Couscous', 'Dattel');

	it('starts with what she ate last, and follows with the rest by name', () => {
		const entries = [meal(1000, ['Dattel']), meal(2000, ['Couscous'])];
		expect(foodsByUse(catalogue, entries).map((f) => f.name)).toEqual(['Couscous', 'Dattel', 'Apfel', 'Banane']);
	});

	it('does not count a deleted Meal', () => {
		const entries = [meal(1000, ['Dattel']), meal(2000, ['Couscous'], { deleted_at: 3000 })];
		expect(foodsByUse(catalogue, entries)[0].name).toBe('Dattel');
	});

	it('leaves out a Food removed from the catalogue', () => {
		expect(foodsByUse([food('Apfel', 'a', 5), food('Banane')], [meal(1, ['a'])]).map((f) => f.name)).toEqual([
			'Banane'
		]);
	});

	it('shows a name two offline Devices both added once, as the one eaten last', () => {
		const twice = [food('Banane', 'one'), food('banane ', 'two')];
		expect(foodsByUse(twice, [meal(1000, ['one']), meal(2000, ['two'])]).map((f) => f.id)).toEqual(['two']);
	});

	it('leaves the array it was given in place', () => {
		const given = [...catalogue];
		foodsByUse(given, [meal(1000, ['Dattel'])]);
		expect(given).toEqual(catalogue);
	});
});

describe('sameFoodName', () => {
	it('ignores case and stray spaces, and keeps accents apart', () => {
		expect(sameFoodName('Rote  Bete ', 'rote bete')).toBe(true);
		expect(sameFoodName('Möhre', 'Mohre')).toBe(false);
	});
});
