import { json } from '@sveltejs/kit';
import { geoapiGet, geoapiPath } from '#lib/server/geoapi.ts';
import type { RequestHandler } from './$types';

/** Proxy da GeoAPI.pt com cache (distritos, municípios, freguesias, Censos, limites). */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
	const data = await geoapiGet(geoapiPath(params.path.split('/')));
	if (!data) return json({ message: 'A GeoAPI.pt não respondeu' }, { status: 502 });
	setHeaders({ 'Cache-Control': 'public, max-age=86400' });
	return json(data);
};
