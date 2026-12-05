import { json } from '@sveltejs/kit';
import { ORS_API_KEY, ORS_API_URL } from '$app/env/private';
import { cached } from '#lib/server/cache.ts';
import { clamp, latLng, mode, readJson } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/** Isócrona do OpenRouteService (a chave fica no servidor). Corpo: { lat, lng, mode, minutes }. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await readJson(request);
	const profile = mode(body.mode);
	const p = latLng(body.lat, body.lng);
	const seconds = clamp(body.minutes, 1, 60, 15) * 60;
	if (!ORS_API_KEY) {
		return json({ message: 'Chave da API OpenRouteService não configurada' }, { status: 500 });
	}
	// ~100 m: a isócrona quase não muda e a cache poupa a quota da ORS
	const lat = Math.round(p.lat * 1e3) / 1e3;
	const lng = Math.round(p.lng * 1e3) / 1e3;

	let failure = 'erro desconhecido';
	const data = await cached(`ors:${profile}:${lat}:${lng}:${seconds}`, async () => {
		const res = await fetch(`${ORS_API_URL.replace(/\/$/, '')}/v2/isochrones/${profile}`, {
			method: 'POST',
			headers: {
				Accept: 'application/json, application/geo+json',
				'Content-Type': 'application/json',
				Authorization: ORS_API_KEY
			},
			body: JSON.stringify({
				locations: [[lng, lat]],
				range: [seconds],
				range_type: 'time',
				attributes: ['area'],
				area_units: 'km',
				smoothing: 0.5
			}),
			signal: AbortSignal.timeout(30_000)
		});
		const decoded = await res.json().catch(() => null);
		if (res.ok && decoded?.features?.[0]?.geometry?.coordinates) return decoded;
		const msg = decoded?.error?.message ?? decoded?.error;
		failure = typeof msg === 'string' ? msg : `HTTP ${res.status}`;
		console.error(`Minu15: ORS falhou: ${failure}`);
		return null;
	});
	if (!data) return json({ message: `O serviço de isócronas falhou: ${failure}` }, { status: 502 });
	return json(data);
};
