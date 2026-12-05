import type * as GeoJSON from 'geojson';
import postgres, { type Sql } from 'postgres';
import { DATABASE_URL } from '$app/env/private';
import { poiType, type PoiTypeId } from '#lib/poi.ts';

let client: Sql | undefined;

/** Cliente PostGIS partilhado, criado no primeiro uso. */
export function db(): Sql {
	return (client ??= postgres(DATABASE_URL, {
		max: 10,
		onnotice: () => {},
		// Um polígono enorme não pode prender uma ligação do pool
		connection: { statement_timeout: 15000 }
	}));
}

/** Área em WGS84 (isócrona ou círculo de recurso). */
export type AreaGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon;

type Fragment = postgres.PendingQuery<postgres.Row[]>;
// Cliente normal ou de transação (a tabela temporária do Localizador vive numa transação)
type Q = Sql | postgres.TransactionSql;

const OR = (sql: Q, parts: Fragment[]) => parts.reduce((a, b) => sql`${a} OR ${b}`);

// Colunas vêm da tabela constante em poi.ts; os valores vão sempre como parâmetros.
function typeCondition(sql: Q, t: PoiTypeId) {
	return sql`(${OR(sql, poiType(t).filter.map((f) => sql`${sql(f.column)} = ANY(${f.values})`))})`;
}

/** POIs (pontos + ponto interior dos polígonos) dentro de uma área em EPSG:3857, uma linha por tipo correspondente. */
function poiUnion(sql: Q, areaSql: Fragment, types: PoiTypeId[]) {
	const any = OR(sql, types.map((t) => typeCondition(sql, t)));
	const lateral = types
		.map((t) => sql`SELECT ${t}::text AS type WHERE ${typeCondition(sql, t)}`)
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

const areaFromGeoJson = (sql: Q, area: AreaGeometry) =>
	sql`ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(area)}), 4326), 3857)`;

export async function poisInArea(
	area: AreaGeometry,
	types: PoiTypeId[],
	limit = 20000
): Promise<Array<{ type: PoiTypeId; name: string | null; lat: number; lng: number }>> {
	const sql = db();
	const rows = await sql`
		SELECT type, name, ST_X(ST_Transform(pt, 4326)) AS lng, ST_Y(ST_Transform(pt, 4326)) AS lat
		FROM (${poiUnion(sql, areaFromGeoJson(sql, area), types)}) x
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
		sql`SELECT type, COUNT(*)::int AS n FROM (${poiUnion(sql, areaFromGeoJson(sql, area), types)}) x GROUP BY type`
	]);
	const counts = Object.fromEntries(types.map((t) => [t, 0])) as Record<PoiTypeId, number>;
	for (const r of rows) counts[r.type as PoiTypeId] = r.n;
	return { areaKm2: Math.round(km2 * 1000) / 1000, counts };
}

/**
 * Para cada célula de uma grelha (resolution × resolution, ±radiusDeg à volta do centro) e cada tipo,
 * a distância real (m) ao POI mais próximo, ou null se estiver além de maxDistance.
 */
export async function nearestDistances(
	center: { lat: number; lng: number },
	types: PoiTypeId[],
	resolution: number,
	maxDistance: number,
	radiusDeg = 0.18
): Promise<Array<{ lat: number; lng: number; type: PoiTypeId; distance: number | null }>> {
	const step = (2 * radiusDeg) / resolution;
	// Envelope da grelha alargado por maxDistance (×1,3: em EPSG:3857 as distâncias em Portugal vêm inflacionadas)
	return db().begin(async (sql) => {
		await sql`SET LOCAL statement_timeout = '15s'`;
		const area = sql`ST_Expand(ST_Transform(ST_MakeEnvelope(
			${center.lng - radiusDeg}::float8, ${center.lat - radiusDeg}::float8,
			${center.lng + radiusDeg}::float8, ${center.lat + radiusDeg}::float8, 4326), 3857), ${maxDistance * 1.3}::float8)`;
		await sql`CREATE TEMP TABLE cand ON COMMIT DROP AS SELECT type, pt FROM (${poiUnion(sql, area, types)}) u`;
		await sql`CREATE INDEX ON cand USING gist (pt)`;
		await sql`ANALYZE cand`;
		const rows = await sql`
			WITH cells AS (
				SELECT lat, lng, ST_SetSRID(ST_MakePoint(lng, lat), 4326) AS g4,
				       ST_Transform(ST_SetSRID(ST_MakePoint(lng, lat), 4326), 3857) AS g3
				FROM (
					SELECT ${center.lat - radiusDeg}::float8 + i * ${step}::float8 AS lat,
					       ${center.lng - radiusDeg}::float8 + j * ${step}::float8 AS lng
					FROM generate_series(0, ${resolution - 1}::int) i, generate_series(0, ${resolution - 1}::int) j
				) grid
			)
			SELECT c.lat, c.lng, t.type, n.d AS distance
			FROM cells c
			CROSS JOIN unnest(${types}::text[]) AS t(type)
			LEFT JOIN LATERAL (
				SELECT ST_DistanceSphere(ST_Transform(cand.pt, 4326), c.g4) AS d
				FROM cand WHERE cand.type = t.type
				ORDER BY cand.pt <-> c.g3 LIMIT 1
			) n ON true`;
		return rows.map((r) => ({
			lat: r.lat,
			lng: r.lng,
			type: r.type as PoiTypeId,
			distance: r.distance === null || r.distance > maxDistance ? null : r.distance
		}));
	});
}

