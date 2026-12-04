import { error } from '@sveltejs/kit';
import { GEOAPI_URL } from '$app/env/private';
import { cached } from './cache.ts';

const SEGMENT = /^[\p{L}\p{N} ,.'()_-]+$/u;

/** Caminho da GeoAPI.pt com cada segmento validado e codificado (as vírgulas ficam literais, como nas coordenadas). */
export function geoapiPath(segments: string[]): string {
	return segments
		.map((raw) => {
			const s = raw.trim();
			if (!s || s.includes('..') || !SEGMENT.test(s)) error(400, 'Caminho da GeoAPI inválido');
			return encodeURIComponent(s).replaceAll('%2C', ',');
		})
		.join('/');
}

/** GET à GeoAPI.pt com cache; null se falhar sem cópia em cache ou se a GeoAPI responder com { erro }. */
export async function geoapiGet<T = Record<string, unknown>>(path: string): Promise<T | null> {
	const url = `${GEOAPI_URL.replace(/\/$/, '')}/${path}${path.includes('?') ? '&' : '?'}json=1`;
	const data = await cached(`geoapi:${url}`, async () => {
		const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
		if (!res.ok) {
			console.error(`Minu15: GeoAPI falhou (${res.status}) para ${url}`);
			return null;
		}
		return res.json();
	});
	if (!data || typeof data !== 'object' || 'erro' in data) return null;
	return data as T;
}
