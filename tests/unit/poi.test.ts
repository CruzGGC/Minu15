import { describe, expect, test } from 'vitest';
import {
	POI_TYPES,
	POI_TYPE_IDS,
	accessibilityScore,
	idealCellScore,
	parseWeights,
	scoreLabel,
	type PoiTypeId
} from '#lib/poi.ts';

const ALL = POI_TYPE_IDS;
const W = parseWeights({});
const C: Partial<Record<PoiTypeId, number>> = {
	hospitals: 1,
	pharmacies: 5,
	supermarkets: 2,
	schools: 3,
	parks: 1
};

describe('POI types', () => {
	test('has 21 types in 6 categories', () => {
		expect(POI_TYPES.length).toBe(21);
		expect(new Set(POI_TYPES.map((t) => t.category)).size).toBe(6);
		const ids: string[] = POI_TYPES.map((t) => t.id);
		for (const gone of ['police_stations', 'bus_stops', 'parish_councils']) {
			expect(ids).not.toContain(gone);
		}
	});

	test('default weights sum to 135', () => {
		expect(Object.values(W).reduce((a, b) => a + b, 0)).toBe(135);
	});
});

describe('accessibilityScore', () => {
	test('score at 15 min', () => {
		const r = accessibilityScore(C, ALL, W, 15);
		expect(r.score).toBe(30);
		expect(r.categories).toBe(4);
		expect(r.poiCount).toBe(12);
		expect(r.hasEssentialServices).toBe(true);
	});

	test('time factor', () => {
		expect(accessibilityScore(C, ALL, W, 5).score).toBe(36);
		expect(accessibilityScore(C, ALL, W, 30).score).toBe(24);
	});

	test('missing education is penalised', () => {
		const { schools: _, ...noSchools } = C;
		const r = accessibilityScore(noSchools, ALL, W, 15);
		expect(r.score).toBe(18);
		expect(r.hasEssentialServices).toBe(false);
	});

	test('full coverage reaches 100', () => {
		const all3 = Object.fromEntries(ALL.map((t) => [t, 3]));
		expect(accessibilityScore(all3, ALL, W, 15).score).toBe(100);
	});

	test('police counts', () => {
		expect(accessibilityScore({ police: 1 }, ['police'], W, 15).score).toBe(24);
	});

	test('nothing selected', () => {
		expect(accessibilityScore(C, [], W, 15)).toMatchObject({ score: 0, poiCount: 0, categories: 0 });
	});
});

test('labels', () => {
	expect(scoreLabel(95)).toBe('Excelente');
	expect(scoreLabel(85)).toBe('Muito Bom');
	expect(scoreLabel(30)).toBe('Limitado');
	expect(scoreLabel(10)).toBe('Muito Fraco');
	expect(scoreLabel(9)).toBe('Insuficiente');
});

test('parseWeights falls back and clamps', () => {
	const w = parseWeights({ hospitals: 'abc', pharmacies: '0', dentists: '99', schools: '4' });
	expect(w.hospitals).toBe(10);
	expect(w.pharmacies).toBe(1);
	expect(w.dentists).toBe(10);
	expect(w.schools).toBe(4);
	expect(w.parks).toBe(8);
});

test('idealCellScore', () => {
	const r = idealCellScore({ pharmacies: 600, schools: null }, { pharmacies: 5, schools: 1 }, 1200);
	expect(r.total).toBeCloseTo(41.667, 3);
	expect(r.details.find((d) => d.type === 'schools')).toEqual({
		type: 'schools',
		score: 0,
		maxScore: 25,
		distance: null
	});
});
