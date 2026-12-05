import { error } from '@sveltejs/kit';
import type * as GeoJSON from 'geojson';
import { MODES, type Mode } from '#lib/geo.ts';
import { isPoiTypeId, type PoiTypeId } from '#lib/poi.ts';
import type { AreaGeometry } from './db.ts';

export async function readJson(request: Request): Promise<Record<string, unknown>> {
	const body = await request.json().catch(() => null);
	if (!body || typeof body !== 'object' || Array.isArray(body)) error(400, 'Pedido inválido');
	return body as Record<string, unknown>;
}

export function latLng(lat: unknown, lng: unknown): { lat: number; lng: number } {
	const a = typeof lat === 'string' && lat.trim() !== '' ? Number(lat) : lat;
	const b = typeof lng === 'string' && lng.trim() !== '' ? Number(lng) : lng;
	if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b)) {
		error(400, 'Latitude/longitude em falta ou inválidas');
	}
	if (a < -90 || a > 90 || b < -180 || b > 180) error(400, 'Latitude/longitude fora do intervalo');
	return { lat: a, lng: b };
}

const isPosition = (p: unknown): p is number[] =>
	Array.isArray(p) &&
	p.length >= 2 &&
	p.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
	Math.abs(p[0]) <= 180 &&
	Math.abs(p[1]) <= 90;
const isRing = (r: unknown) =>
	Array.isArray(r) &&
	r.length >= 4 &&
	r.every(isPosition) &&
	r[0][0] === r[r.length - 1][0] &&
	r[0][1] === r[r.length - 1][1];
const isPolygonCoords = (c: unknown) => Array.isArray(c) && c.length > 0 && c.every(isRing);

/** Polygon/MultiPolygon em WGS84 a partir de uma geometria, Feature ou FeatureCollection (primeira feature). */
export function areaGeometry(x: unknown): AreaGeometry {
	const fail = () => error(400, 'É necessário o GeoJSON da isócrona');
	if (!x || typeof x !== 'object' || JSON.stringify(x).length > 2_000_000) fail();
	let g = x as Record<string, unknown>;
	if (g.type === 'FeatureCollection') g = ((g.features as unknown[]) ?? [])[0] as Record<string, unknown>;
	if (g?.type === 'Feature') g = g.geometry as Record<string, unknown>;
	if (g?.type === 'Polygon' && isPolygonCoords(g.coordinates)) {
		return { type: 'Polygon', coordinates: g.coordinates as GeoJSON.Position[][] };
	}
	if (g?.type === 'MultiPolygon' && Array.isArray(g.coordinates) && g.coordinates.length > 0 && g.coordinates.every(isPolygonCoords)) {
		return { type: 'MultiPolygon', coordinates: g.coordinates as GeoJSON.Position[][][] };
	}
	return fail();
}

export function poiTypes(x: unknown): PoiTypeId[] {
	const types = Array.isArray(x) ? [...new Set(x.filter(isPoiTypeId))] : [];
	if (types.length === 0) error(400, 'Nenhum tipo de POI válido pedido');
	return types;
}

export function mode(x: unknown): Mode {
	if (!MODES.includes(x as Mode)) error(400, 'Perfil de transporte inválido');
	return x as Mode;
}

export const clamp = (n: unknown, min: number, max: number, fallback: number) => {
	const v = Number(n);
	return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
};
