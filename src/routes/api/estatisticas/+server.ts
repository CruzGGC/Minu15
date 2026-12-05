import { json } from '@sveltejs/kit';
import { statsInArea } from '#lib/server/db.ts';
import { areaGeometry, poiTypes, readJson } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/** Área (km²) e número de POIs por tipo. Corpo: { types, area }. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await readJson(request);
	return json(await statsInArea(areaGeometry(body.area), poiTypes(body.types)));
};
