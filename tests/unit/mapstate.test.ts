import { afterEach, expect, test, vi } from 'vitest';
import { MapState } from '../../src/routes/mapa/state.svelte.ts';

const square = (lng: number) => ({
	type: 'Polygon',
	coordinates: [[[lng, 38.7], [lng + 0.01, 38.7], [lng + 0.01, 38.71], [lng, 38.7]]]
});
const ok = (json: unknown) => Promise.resolve(new Response(JSON.stringify(json), { status: 200 }));

afterEach(() => vi.unstubAllGlobals());

test('toggling types while an isochrone loads keeps the new point', async () => {
	let releaseB!: () => void;
	const gateB = new Promise<void>((r) => (releaseB = r));
	vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
		if (url === '/api/isocrona') {
			const { lng } = JSON.parse(String(init!.body));
			if (lng === -8) await gateB;
			return ok({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: square(lng) }] });
		}
		if (url === '/api/pois') return ok({ type: 'FeatureCollection', features: [] });
		if (url === '/api/estatisticas') return ok({ areaKm2: 1, counts: {} });
		return ok({ concelho: 'X', freguesia: 'Y' });
	});

	const s = new MapState();
	await s.analyse({ lat: 38.7, lng: -9 });
	const b = s.analyse({ lat: 38.7, lng: -8 });
	s.selected = s.selected.slice(1);
	s.refresh();
	releaseB();
	await b;
	await vi.waitFor(() => expect(s.loading).toBe(false));

	expect(s.area).toEqual(square(-8));
	expect(s.place).toEqual({ concelho: 'X', freguesia: 'Y' });
});

test('a slow place lookup survives refresh, and a later refresh clears an old error', async () => {
	let releasePlace!: () => void;
	const gatePlace = new Promise<void>((r) => (releasePlace = r));
	let poisFail = true;
	vi.stubGlobal('fetch', async (url: string) => {
		if (url === '/api/isocrona') {
			return ok({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: square(-9) }] });
		}
		if (url === '/api/pois') {
			return poisFail ? new Response('{}', { status: 500 }) : ok({ type: 'FeatureCollection', features: [] });
		}
		if (url === '/api/estatisticas') return ok({ areaKm2: 1, counts: {} });
		await gatePlace;
		return ok({ concelho: 'X', freguesia: 'Y' });
	});

	const s = new MapState();
	await s.analyse({ lat: 38.7, lng: -9 });
	expect(s.error).not.toBeNull();

	poisFail = false;
	s.refresh();
	await vi.waitFor(() => expect(s.loading).toBe(false));
	expect(s.error).toBeNull();

	releasePlace();
	await vi.waitFor(() => expect(s.place).toEqual({ concelho: 'X', freguesia: 'Y' }));
});
