import { expect, test } from 'vitest';
import { nearestDistances } from '#lib/server/db.ts';
import { POST } from '../../src/routes/api/localizador/+server.ts';

const CENTRE = { lat: 38.7369, lng: -9.1427 };

const call = (body: unknown) =>
	POST({ request: new Request('http://x/api/localizador', { method: 'POST', body: JSON.stringify(body) }) } as never);

test('nearestDistances returns one row per cell and type', async () => {
	const rows = await nearestDistances(CENTRE, ['pharmacies', 'schools'], 10, 1200);
	expect(rows).toHaveLength(200);
	const centreCell = rows
		.filter((r) => r.type === 'pharmacies')
		.reduce((a, b) => (Math.hypot(a.lat - CENTRE.lat, a.lng - CENTRE.lng) < Math.hypot(b.lat - CENTRE.lat, b.lng - CENTRE.lng) ? a : b));
	expect(centreCell.distance).not.toBeNull();
	expect(centreCell.distance!).toBeLessThan(300);
	expect(rows.every((r) => r.distance === null || r.distance <= 1200)).toBe(true);
});

test('POST scores cells and returns at most 5 results', async () => {
	const res = await call({
		...CENTRE,
		pois: [{ type: 'pharmacies', importance: 5 }, { type: 'schools', importance: 2 }],
		mode: 'foot-walking',
		minutes: 15,
		resolution: 10
	});
	expect(res.status).toBe(200);
	const body = await res.json();
	expect(body.top.length).toBeGreaterThan(0);
	expect(body.top.length).toBeLessThanOrEqual(5);
	expect(body.top[0].score).toBeGreaterThan(0);
	expect(body.top[0].details).toHaveLength(2);
	for (const f of body.heatmap.features) {
		expect(f.properties.weight).toBeGreaterThan(0);
		expect(f.properties.weight).toBeLessThanOrEqual(1);
	}
	expect(body.info).toMatchObject({ resolution: 10, maxDistance: 1200, poiCount: 2, cells: 100 });
});

test('POST with no valid types → 400', async () => {
	await expect(call({ ...CENTRE, pois: [], mode: 'foot-walking', minutes: 15 })).rejects.toMatchObject({
		status: 400,
		body: { message: 'Nenhum tipo de POI válido selecionado' }
	});
});

test('POST caps the grid resolution at 60', async () => {
	const res = await call({ ...CENTRE, pois: [{ type: 'pharmacies', importance: 3 }], mode: 'foot-walking', minutes: 5, resolution: 150 });
	expect((await res.json()).info.resolution).toBe(60);
});
