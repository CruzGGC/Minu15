import { afterEach, expect, test, vi } from 'vitest';

vi.mock('#lib/server/cache.ts', () => ({ cached: (_k: string, f: () => unknown) => f() }));
const { POST } = await import('../../src/routes/api/isocrona/+server.ts');

const call = (body: unknown) =>
	POST({ request: new Request('http://x/api/isocrona', { method: 'POST', body: JSON.stringify(body) }) } as never);

const okBody = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }] };

afterEach(() => vi.unstubAllGlobals());

test('ORS 404 → 502 with Portuguese message', async () => {
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Point not routable' } }), { status: 404 })));
	const res = await call({ lat: 38.7, lng: -9.1, mode: 'foot-walking', minutes: 15 });
	expect(res.status).toBe(502);
	expect((await res.json()).message).toMatch(/^O serviço de isócronas falhou/);
});

test('ORS 200 → body forwarded', async () => {
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(okBody))));
	const res = await call({ lat: 38.7, lng: -9.1, mode: 'foot-walking', minutes: 15 });
	expect(res.status).toBe(200);
	expect(await res.json()).toEqual(okBody);
});

test('minutes are clamped to 3600 s', async () => {
	const fetchMock = vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify(okBody)));
	vi.stubGlobal('fetch', fetchMock);
	await call({ lat: 38.7, lng: -9.1, mode: 'driving-car', minutes: 90 });
	const init = fetchMock.mock.calls[0][1] as RequestInit;
	expect(JSON.parse(init.body as string).range).toEqual([3600]);
	expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/v2\/isochrones\/driving-car$/);
});
