import { json } from '@sveltejs/kit';
import { PORTUGAL_BBOX } from '#lib/geo.ts';
import { cached } from '#lib/server/cache.ts';
import { clamp } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

type Place = { label: string; lat: number; lon: number; type: string };

/** Pesquisa de locais (Photon, feito para autocompletar), limitada a Portugal. */
export const GET: RequestHandler = async ({ url }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	const limit = clamp(url.searchParams.get('limit'), 1, 10, 8);
	if (q.length < 2 || q.length > 200) return json([]);

	const places = await cached<Place[]>(`photon:${q.toLowerCase()}:${limit}`, async () => {
		const params = new URLSearchParams({ q, limit: String(limit), bbox: PORTUGAL_BBOX.join(',') });
		const res = await fetch(`https://photon.komoot.io/api/?${params}`, {
			headers: { 'User-Agent': 'Minu15/3.0', Accept: 'application/json' },
			signal: AbortSignal.timeout(10_000)
		});
		if (!res.ok) return null;
		const data = await res.json();
		if (!data.features?.length) return null; // sem resultados: não guardar (cada erro de escrita seria uma linha)
		return data.features.map((f: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }) => {
			const p = f.properties;
			return {
				label: [p.name, p.street, p.city, p.state].filter(Boolean).join(', '),
				lat: f.geometry.coordinates[1],
				lon: f.geometry.coordinates[0],
				type: p.osm_value ?? p.type ?? ''
			};
		});
	}, 2592000).catch(() => null);
	return json(places ?? []);
};
