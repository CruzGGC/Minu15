import { error } from '@sveltejs/kit';
import type * as GeoJSON from 'geojson';
import { normalizeCensus2011, type Census } from '#lib/census.ts';
import { distrito, freguesia, gps, municipio } from '#lib/server/geoapi.ts';
import { latLng } from '#lib/server/validate.ts';
import type { PageServerLoad } from './$types';

type Data = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : undefined);

export const load: PageServerLoad = async ({ params, url }) => {
	const { tipo, id } = params;
	let data: Data | null;
	switch (tipo) {
		case 'distrito':
			data = await distrito(id);
			break;
		case 'municipio':
			data = await municipio(id);
			break;
		case 'freguesia': {
			const m = url.searchParams.get('municipio');
			if (!m) error(400, 'Para visualizar dados de uma freguesia, é necessário especificar o município.');
			data = await freguesia(id, m);
			break;
		}
		case 'gps': {
			const [lat, lng] = id.split(',');
			const p = latLng(lat, lng);
			data = await gps(p.lat, p.lng);
			break;
		}
		default:
			error(404, 'Tipo de localização não suportado.');
	}
	if (!data) error(502, 'A GeoAPI.pt não respondeu');

	const place = {
		freguesia: tipo === 'freguesia' || tipo === 'gps' ? str(data.freguesia) ?? str(data.nome) : undefined,
		municipio: str(data.municipio) ?? str(data.concelho) ?? str(data.Concelho),
		distrito: str(data.distrito) ?? str(data.Distrito) ?? str(data.distrito_ilha)
	};
	const nome =
		tipo === 'distrito'
			? `Distrito de ${place.distrito ?? id}`
			: tipo === 'municipio'
				? `Município de ${place.municipio ?? id}`
				: `Freguesia de ${place.freguesia ?? id}`;
	const geojson = (data.geojson ?? null) as GeoJSON.Feature | null;
	const areaHa = Number(
		(geojson?.properties as Data | undefined)?.Area_T_ha ?? data.area_ha ?? data.areaha ?? NaN
	);

	return {
		tipo,
		nome,
		place,
		areaHa: Number.isFinite(areaHa) ? areaHa : null,
		census2021: (data.censos2021 ?? null) as Census | null,
		census2011: data.censos2011 ? normalizeCensus2011(data.censos2011 as Census) : null,
		geojson,
		admin: {
			codigo: str(data.codigoine) ?? str(data.codigo),
			nif: str(data.nif) ?? (typeof data.nif === 'number' ? String(data.nif) : undefined),
			morada: [str(data.morada) ?? str(data.rua), [str(data.codigopostal), str(data.localidade) ?? str(data.descrpostal)].filter(Boolean).join(' ')]
				.filter(Boolean)
				.join(', '),
			email: str(data.email),
			telefone: str(data.telefone),
			sitio: str(data.sitio)
		}
	};
};
