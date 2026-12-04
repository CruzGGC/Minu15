<?php
/**
 * Endpoint de Estatísticas: área da isócrona e número de POIs por tipo.
 *
 * POST: lat, lng, isochrone (GeoJSON) e/ou radius (metros), selected_pois (JSON array, opcional)
 * Resposta: { success, stats: { area_km2, <tipo>: contagem, ... } }
 */

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../config/db_config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Apenas o método POST é permitido', 405);
}

[$lat, $lng] = require_lat_lng($_POST);

$types = valid_poi_types(isset($_POST['selected_pois']) ? json_decode($_POST['selected_pois'], true) : null);
if (!$types) {
    $types = array_keys(poi_types());
}

$geometry = extract_polygon_geojson($_POST['isochrone'] ?? null);
$radius = isset($_POST['radius']) ? (float) $_POST['radius'] : 0;
if ($geometry !== null) {
    $areaSql = 'ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326), 3857)';
    $params = [$geometry];
} elseif ($radius > 0) {
    $areaSql = 'ST_Transform(ST_Buffer(ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)::geometry, 3857)';
    $params = [$lng, $lat, min($radius, 50000)];
} else {
    json_error('É necessário o GeoJSON da isócrona ou um raio');
}

try {
    $conn = getDbConnection();

    // Área real em km² (geography; a área em EPSG:3857 estaria inflacionada ~1,7x em Portugal)
    $areaRow = pg_fetch_assoc(executeQuery($conn,
        "SELECT ST_Area(ST_Transform($areaSql, 4326)::geography) / 1000000 AS km2", $params));

    $counts = array_fill_keys($types, 0);
    $result = executeQuery($conn,
        'SELECT type, COUNT(*) AS n FROM (' . poi_union_sql($types, $areaSql) . ') x GROUP BY type', $params);
    while ($row = pg_fetch_assoc($result)) {
        $counts[$row['type']] = (int) $row['n'];
    }
} catch (Exception $e) {
    json_error($e->getMessage(), 503);
}

json_response([
    'success' => true,
    'stats' => ['area_km2' => round((float) $areaRow['km2'], 3)] + $counts,
]);
