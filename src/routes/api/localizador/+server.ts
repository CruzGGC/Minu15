import { error, json } from '@sveltejs/kit';
import { SPEED_M_PER_MIN } from '#lib/geo.ts';
import { idealCellScore, isPoiTypeId, type PoiTypeId } from '#lib/poi.ts';
import { nearestDistances } from '#lib/server/db.ts';
import { clamp, latLng, mode, readJson } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/**
 * Localizador Ideal: grelha de ~40 km à volta do ponto, cada célula pontuada pela distância em linha reta
 * ao POI mais próximo de cada tipo pedido, ponderada pela importância (1–5).
 */
export const POST: RequestHandler = async ({ request }) => {
	const body = await readJson(request);
	const center = latLng(body.lat, body.lng);
	const travel = mode(body.mode);

	const importance: Partial<Record<PoiTypeId, number>> = {};
	for (const p of Array.isArray(body.pois) ? (body.pois as { type?: unknown; importance?: unknown }[]) : []) {
		if (p && isPoiTypeId(p.type)) importance[p.type] = clamp(p.importance, 1, 5, 1);
	}
	const types = Object.keys(importance) as PoiTypeId[];
	if (types.length === 0) error(400, 'Nenhum tipo de POI válido selecionado');

	const minutes = clamp(body.minutes, 1, 60, 15);
	const resolution = clamp(body.resolution, 10, 150, 60); // 60: abaixo de 3 s com dados reais (75 demorava ~3,8 s)
	const top = clamp(body.top, 1, 20, 5);
	const maxDistance = SPEED_M_PER_MIN[travel] * minutes;

	const rows = await nearestDistances(center, types, resolution, maxDistance);
	const cells = new Map<string, { lat: number; lng: number; nearest: Partial<Record<PoiTypeId, number | null>> }>();
	for (const r of rows) {
		const key = `${r.lat}:${r.lng}`;
		const cell = cells.get(key) ?? { lat: r.lat, lng: r.lng, nearest: {} };
		cell.nearest[r.type] = r.distance;
		cells.set(key, cell);
	}

	const scored = [...cells.values()]
		.map((c) => ({ lat: c.lat, lng: c.lng, ...idealCellScore(c.nearest, importance, maxDistance) }))
		.filter((c) => c.total > 0);

	return json({
		heatmap: {
			type: 'FeatureCollection',
			features: scored.map((c) => ({
				type: 'Feature',
				geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
				properties: { weight: c.total / 100 }
			}))
		},
		top: scored
			.sort((a, b) => b.total - a.total)
			.slice(0, top)
			.map((c) => ({ lat: c.lat, lng: c.lng, score: c.total, details: c.details })),
		info: { resolution, maxDistance, poiCount: types.length, cells: resolution * resolution }
	});
};
