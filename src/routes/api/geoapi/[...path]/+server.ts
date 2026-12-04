import { json } from '@sveltejs/kit';
import { freguesiasDoMunicipio, geoapiGet, geoapiPath, municipiosDoDistrito } from '#lib/server/geoapi.ts';
import type { RequestHandler } from './$types';

/** Proxy da GeoAPI.pt com cache (distritos, municípios, freguesias, Censos, limites). */
export const GET: RequestHandler = async ({ params, setHeaders }) => {
	const segs = params.path.split('/');
	const path = geoapiPath(segs);
	// As listas de municípios/freguesias trazem as geometrias todas; os seletores só precisam dos nomes
	const [kind, name, list] = segs;
	const data =
		segs.length === 3 && kind === 'distrito' && list === 'municipios'
			? await municipiosDoDistrito(name)
			: segs.length === 3 && kind === 'municipio' && list === 'freguesias'
				? await freguesiasDoMunicipio(name)
				: await geoapiGet(path);
	if (!data) return json({ message: 'A GeoAPI.pt não respondeu' }, { status: 502 });
	setHeaders({ 'Cache-Control': 'public, max-age=86400' });
	return json(data);
};
