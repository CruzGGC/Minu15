import { expect, test } from 'vitest';
import { circlePolygon } from '#lib/geo.ts';
import { db, poisInArea, statsInArea } from '#lib/server/db.ts';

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

test('init.sql indexes every OSM tag column on points and polygons', async () => {
	const rows = await db()`SELECT tablename, indexdef FROM pg_indexes WHERE tablename IN ('planet_osm_point', 'planet_osm_polygon')`;
	for (const table of ['planet_osm_point', 'planet_osm_polygon']) {
		for (const col of ['amenity', 'shop', 'leisure', 'tourism', 'office']) {
			expect(rows.some((r) => r.tablename === table && r.indexdef.includes(`(${col})`)), `${table}.${col}`).toBe(true);
		}
	}
});
