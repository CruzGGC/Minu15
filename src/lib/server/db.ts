import type * as GeoJSON from 'geojson';
import postgres, { type Sql } from 'postgres';
import { DATABASE_URL } from '$app/env/private';
import { poiType, type PoiTypeId } from '#lib/poi.ts';

let client: Sql | undefined;

/** Cliente PostGIS partilhado, criado no primeiro uso. */
export function db(): Sql {
	return (client ??= postgres(DATABASE_URL, { max: 10, onnotice: () => {} }));
}

/** Área em WGS84 (isócrona ou círculo de recurso). */
export type AreaGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon;

const OR = (parts: postgres.PendingQuery<postgres.Row[]>[]) =>
	parts.reduce((a, b) => db()`${a} OR ${b}`);

// Colunas vêm da tabela constante em poi.ts; os valores vão sempre como parâmetros.
function typeCondition(t: PoiTypeId) {
	const sql = db();
	return sql`(${OR(poiType(t).filter.map((f) => sql`${sql(f.column)} = ANY(${f.values})`))})`;
}

/** POIs (pontos + ponto interior dos polígonos) dentro de uma área em EPSG:3857, uma linha por tipo correspondente. */
function poiUnion(areaSql: postgres.PendingQuery<postgres.Row[]>, types: PoiTypeId[]) {
	const sql = db();
	const any = OR(types.map(typeCondition));
	const lateral = types
		.map((t) => sql`SELECT ${t}::text AS type WHERE ${typeCondition(t)}`)
		.reduce((a, b) => sql`${a} UNION ALL ${b}`);
	return sql`
		WITH area AS (SELECT ${areaSql} AS g)
		SELECT t.type, p.name, p.pt
		FROM (
			SELECT way AS pt, name, amenity, shop, leisure, tourism, office
			FROM planet_osm_point, area WHERE way && area.g AND ST_Intersects(way, area.g) AND (${any})
			UNION ALL
			SELECT ST_PointOnSurface(way), name, amenity, shop, leisure, tourism, office
			FROM planet_osm_polygon, area WHERE way && area.g AND ST_Intersects(ST_PointOnSurface(way), area.g) AND (${any})
		) p
		CROSS JOIN LATERAL (${lateral}) t`;
}

const areaFromGeoJson = (area: AreaGeometry) =>
	db()`ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(area)}), 4326), 3857)`;

export async function poisInArea(
	area: AreaGeometry,
	types: PoiTypeId[],
	limit = 20000
): Promise<Array<{ type: PoiTypeId; name: string | null; lat: number; lng: number }>> {
	const sql = db();
	const rows = await sql`
		SELECT type, name, ST_X(ST_Transform(pt, 4326)) AS lng, ST_Y(ST_Transform(pt, 4326)) AS lat
		FROM (${poiUnion(areaFromGeoJson(area), types)}) x
		LIMIT ${limit}`;
	return rows.map((r) => ({ type: r.type, name: r.name, lat: r.lat, lng: r.lng }));
}

export async function statsInArea(
	area: AreaGeometry,
	types: PoiTypeId[]
): Promise<{ areaKm2: number; counts: Record<PoiTypeId, number> }> {
	const sql = db();
	const [[{ km2 }], rows] = await Promise.all([
		sql`SELECT ST_Area(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(area)}), 4326)::geography) / 1e6 AS km2`,
		sql`SELECT type, COUNT(*)::int AS n FROM (${poiUnion(areaFromGeoJson(area), types)}) x GROUP BY type`
	]);
	const counts = Object.fromEntries(types.map((t) => [t, 0])) as Record<PoiTypeId, number>;
	for (const r of rows) counts[r.type as PoiTypeId] = r.n;
	return { areaKm2: Math.round(km2 * 1000) / 1000, counts };
}

