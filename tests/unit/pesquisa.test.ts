import { afterEach, expect, test, vi } from 'vitest';

vi.mock('#lib/server/cache.ts', () => ({ cached: (_k: string, f: () => unknown) => f() }));
const { GET } = await import('../../src/routes/api/pesquisa/+server.ts');

const call = (q: string) => GET({ url: new URL(`http://x/api/pesquisa?q=${encodeURIComponent(q)}`) } as never);

afterEach(() => vi.unstubAllGlobals());

test('short query → [] without fetching', async () => {
	const fetchMock = vi.fn();
	vi.stubGlobal('fetch', fetchMock);
	expect(await (await call('a')).json()).toEqual([]);
	expect(fetchMock).not.toHaveBeenCalled();
});

test('Photon feature → label, lat, lon, type', async () => {
	const photon = {
		features: [{ geometry: { type: 'Point', coordinates: [-9.1393, 38.7139] }, properties: { name: 'Rossio', city: 'Lisboa', osm_value: 'square' } }]
	};
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(photon))));
	expect(await (await call('rossio')).json()).toEqual([{ label: 'Rossio, Lisboa', lat: 38.7139, lon: -9.1393, type: 'square' }]);
});

test('Photon 503 → []', async () => {
	vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
	expect(await (await call('rossio')).json()).toEqual([]);
});
