import { json } from '@sveltejs/kit';
import { geoapiGet, geoapiPath, municipiosDoDistrito } from '#lib/server/geoapi.ts';
import type { RequestHandler } from './$types';

/** Proxy da GeoAPI.pt com cache (distritos, municípios, freguesias, Censos, limites). */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
	const segs = params.path.split('/');
	const path = geoapiPath(segs);
	// A lista de municípios de um distrito traz as geometrias todas; o seletor só precisa dos nomes
	const data =
		segs.length === 3 && segs[0] === 'distrito' && segs[2] === 'municipios'
			? await municipiosDoDistrito(segs[1])
			: await geoapiGet(path);
	if (!data) return json({ message: 'A GeoAPI.pt não respondeu' }, { status: 502 });
	setHeaders({ 'Cache-Control': 'public, max-age=86400' });
	return json(data);
};
