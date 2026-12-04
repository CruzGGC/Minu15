<?php
/**
 * Endpoint de POIs: devolve os pontos de interesse OSM dentro da isócrona (ou de um raio).
 *
 * POST: lat, lng, types (JSON array) ou type, isochrone (GeoJSON) e/ou radius (metros)
 * Resposta: { success, pois: [...], by_type: { type: [...] }, count }
 */

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../config/db_config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Apenas o método POST é permitido', 405);
}

[$lat, $lng] = require_lat_lng($_POST);

$requested = isset($_POST['types']) ? json_decode($_POST['types'], true) : [$_POST['type'] ?? null];
$types = valid_poi_types($requested);
if (!$types) {
    json_error('Nenhum tipo de POI válido pedido');
}

$geometry = extract_polygon_geojson($_POST['isochrone'] ?? null);
$radius = isset($_POST['radius']) ? (float) $_POST['radius'] : 0;
if ($geometry !== null) {
    $areaSql = 'ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326), 3857)';
    $params = [$geometry];
} elseif ($radius > 0) {
    $radius = min($radius, 50000);
    // Raio em metros reais: buffer em geography, convertido para 3857
    $areaSql = 'ST_Transform(ST_Buffer(ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)::geometry, 3857)';
    $params = [$lng, $lat, $radius];
} else {
    json_error('É necessário o GeoJSON da isócrona ou um raio');
}

try {
    $conn = getDbConnection();
    $result = executeQuery($conn, poi_union_sql($types, $areaSql) . ' LIMIT 20000', $params);
} catch (Exception $e) {
    json_error($e->getMessage(), 503);
}

$byType = array_fill_keys($types, []);
$pois = [];
while ($row = pg_fetch_assoc($result)) {
    $poi = [
        'latitude' => (float) $row['lat'],
        'longitude' => (float) $row['lng'],
        'name' => $row['name'],
        'type' => $row['type'],
    ];
    $byType[$row['type']][] = $poi;
    $pois[] = $poi;
}

json_response([
    'success' => true,
    'pois' => $pois,
    'by_type' => $byType,
    'count' => count($pois),
]);
