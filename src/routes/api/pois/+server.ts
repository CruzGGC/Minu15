import { json } from '@sveltejs/kit';
import { poisInArea } from '#lib/server/db.ts';
import { areaGeometry, poiTypes, readJson } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/** POIs dentro da área, como FeatureCollection de pontos. Corpo: { types, area }. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await readJson(request);
	const pois = await poisInArea(areaGeometry(body.area), poiTypes(body.types));
	return json({
		type: 'FeatureCollection',
		features: pois.map((p) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
			properties: { type: p.type, name: p.name }
		}))
	});
};
