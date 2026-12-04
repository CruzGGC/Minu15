import { expect, test } from 'vitest';
import { geoapiPath } from '#lib/server/geoapi.ts';

test('encodes accents and spaces per segment and round-trips', () => {
	const segs = ['municipio', 'Vila Real de Santo António', 'freguesia', 'União das freguesias de Lisboa e Sé'];
	const path = geoapiPath(segs);
	expect(path).not.toMatch(/[ áéíóúãõç]/i);
	expect(path.split('/').map(decodeURIComponent)).toEqual(segs);
});

test('keeps apostrophes and commas', () => {
	expect(geoapiPath(['gps', '38.7,-9.1', 'base'])).toBe('gps/38.7,-9.1/base');
	expect(decodeURIComponent(geoapiPath(["Santa Maria d'Arnoia"]))).toBe("Santa Maria d'Arnoia");
});

test('rejects .. and empty or odd segments', () => {
	for (const bad of [['..', 'x'], [''], ['a<b'], ['x', 'y?z=1']]) {
		expect(() => geoapiPath(bad)).toThrow();
	}
});

import { afterEach, vi } from 'vitest';

vi.mock('#lib/server/cache.ts', () => ({ cached: (_k: string, f: () => unknown) => f() }));
const geo = await import('#lib/server/geoapi.ts');

afterEach(() => vi.unstubAllGlobals());

function stubGeoapi(routes: Record<string, unknown>) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string) => {
			const path = decodeURIComponent(new URL(url).pathname.slice(1));
			return path in routes
				? new Response(JSON.stringify(routes[path]))
				: new Response(JSON.stringify({ erro: 'não encontrado' }), { status: 404 });
		})
	);
}

test('gps merges the parish detail (census, boundary) into the point lookup', async () => {
	stubGeoapi({
		'gps/38.7369,-9.1427/base/detalhes': { concelho: 'Lisboa', freguesia: 'Arroios', distrito: 'Lisboa' },
		'municipio/Lisboa/freguesia/Arroios': { nome: 'Arroios', censos2021: { N_INDIVIDUOS: 33000 }, geojson: { type: 'Feature' } }
	});
	const d = await geo.gps(38.7369, -9.1427);
	expect(d).toMatchObject({ municipio: 'Lisboa', freguesia: 'Arroios', censos2021: { N_INDIVIDUOS: 33000 } });
	expect(d?.geojson).toBeDefined();
});

test('GeoAPI { erro } → null', async () => {
	stubGeoapi({});
	expect(await geo.distrito('Atlântida')).toBeNull();
});

test('municipiosDoDistrito keeps names and codes only', async () => {
	stubGeoapi({
		'distrito/Lisboa/municipios': { distrito: 'Lisboa', municipios: [{ nome: 'Sintra', codigoine: '1111', geojson: {} }] }
	});
	expect(await geo.municipiosDoDistrito('Lisboa')).toEqual({ distrito: 'Lisboa', municipios: [{ nome: 'Sintra', codigoine: '1111' }] });
});

test('proxy route trims the municipality list (no geometries)', async () => {
	stubGeoapi({
		'distrito/Lisboa/municipios': { distrito: 'Lisboa', municipios: [{ nome: 'Sintra', codigoine: '1111', geojson: { big: true } }] }
	});
	const { GET } = await import('../../src/routes/api/geoapi/[...path]/+server.ts');
	const res = await GET({ params: { path: 'distrito/Lisboa/municipios' }, setHeaders: () => {} } as never);
	expect(await res.json()).toEqual({ distrito: 'Lisboa', municipios: [{ nome: 'Sintra', codigoine: '1111' }] });
});

test('proxy route trims the parish list (no geometries)', async () => {
	stubGeoapi({ 'municipio/Lisboa/freguesias': { nome: 'Lisboa', freguesias: ['Ajuda', 'Arroios'], geojsons: { big: true } } });
	const { GET } = await import('../../src/routes/api/geoapi/[...path]/+server.ts');
	const res = await GET({ params: { path: 'municipio/Lisboa/freguesias' }, setHeaders: () => {} } as never);
	expect(await res.json()).toEqual({ nome: 'Lisboa', freguesias: ['Ajuda', 'Arroios'] });
});
