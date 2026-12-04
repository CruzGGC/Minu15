import { expect, test } from 'vitest';
import { circlePolygon } from '#lib/geo.ts';

function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
	const r = Math.PI / 180;
	const a =
		Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
		Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
	return 6371008.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

test('circlePolygon is a closed ring at the given radius', () => {
	const ring = circlePolygon(38.7, -9.14, 1000).coordinates[0];
	expect(ring.length).toBe(65);
	expect(ring[0]).toEqual(ring[64]);
	for (const [lng, lat] of ring) {
		expect(Math.abs(haversine(38.7, -9.14, lat, lng) - 1000)).toBeLessThan(5);
	}
});

import { bbox } from '#lib/geo.ts';

test('bbox covers every position of a Feature or FeatureCollection', () => {
	const a = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-9.2, 38.7], [-9.1, 38.7], [-9.1, 38.8], [-9.2, 38.7]]] } };
	const b = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [[[[-8, 37], [-7.5, 37], [-7.5, 37.2], [-8, 37]]]] } };
	expect(bbox({ type: 'FeatureCollection', features: [a, b] } as never)).toEqual([-9.2, 37, -7.5, 38.8]);
	expect(bbox(a as never)).toEqual([-9.2, 38.7, -9.1, 38.8]);
});
