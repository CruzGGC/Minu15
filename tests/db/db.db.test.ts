import { expect, test } from 'vitest';
import { circlePolygon } from '#lib/geo.ts';
import { poisInArea, statsInArea } from '#lib/server/db.ts';

const AREA = circlePolygon(38.7369, -9.1427, 1000);

test('poisInArea returns points and polygon centroids', async () => {
	const pois = await poisInArea(AREA, ['pharmacies', 'parks', 'police']);
	const count = (t: string) => pois.filter((p) => p.type === t).length;
	expect(count('pharmacies')).toBe(2);
	expect(count('parks')).toBe(1);
	expect(count('police')).toBe(1);
	expect(pois.some((p) => p.name === 'Farmácia Longe')).toBe(false);
});

test('poisInArea respects limit', async () => {
	expect(await poisInArea(AREA, ['pharmacies', 'parks', 'police'], 1)).toHaveLength(1);
});

test('statsInArea counts every requested type', async () => {
	const s = await statsInArea(AREA, ['pharmacies', 'schools', 'dentists']);
	expect(s.counts).toEqual({ pharmacies: 2, schools: 1, dentists: 0 });
	expect(Math.abs(s.areaKm2 - 3.14)).toBeLessThan(0.05);
});
