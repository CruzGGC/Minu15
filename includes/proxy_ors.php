<?php
/**
 * Proxy de isócronas OpenRouteService (a chave da API fica no servidor).
 *
 * POST: profile (foot-walking|cycling-regular|driving-car) ou endpoint (/v2/isochrones/<profile>),
 *       data (JSON com locations [[lng, lat]] e range [segundos])
 * Resposta: o GeoJSON da ORS, ou { success: false, message }
 */

require_once __DIR__ . '/common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Apenas o método POST é permitido', 405);
}
if (ORS_API_KEY === '') {
    json_error('Chave da API OpenRouteService não configurada (config/local_config.php)', 500);
}

$profiles = ['foot-walking', 'cycling-regular', 'driving-car'];
$profile = $_POST['profile'] ?? basename((string) ($_POST['endpoint'] ?? ''));
if (!in_array($profile, $profiles, true)) {
    json_error('Perfil de transporte inválido');
}

$data = json_decode($_POST['data'] ?? '', true);
$loc = $data['locations'][0] ?? null;
$range = $data['range'][0] ?? null;
if (!is_array($loc) || !isset($loc[0], $loc[1]) || !is_numeric($loc[0]) || !is_numeric($loc[1]) || !is_numeric($range)) {
    json_error('Parâmetros de isócrona inválidos');
}
[$lat, $lng] = require_lat_lng(['lat' => $loc[1], 'lng' => $loc[0]]);
$range = max(60, min(3600, (int) $range));
// ~1 m de precisão: cliques no mesmo sítio reutilizam a cache
$lat = round($lat, 5);
$lng = round($lng, 5);

$cache = new ApiCache(__DIR__ . '/../cache/ors/', 2592000);
$key = $cache->generateCacheKey("isochrone_{$profile}_{$lat}_{$lng}_{$range}");
if ($cache->hasValidCache($key)) {
    json_response($cache->get($key));
}

$body = json_encode([
    'locations' => [[$lng, $lat]],
    'range' => [$range],
    'range_type' => 'time',
    'attributes' => ['area'],
    'area_units' => 'km',
    'smoothing' => 0.5,
]);
$res = http_request(ORS_API_URL . '/v2/isochrones/' . $profile, [
    'Accept: application/json, application/geo+json',
    'Content-Type: application/json',
    'Authorization: ' . ORS_API_KEY,
], $body, 30);

$decoded = $res['body'] !== null ? json_decode($res['body'], true) : null;
if ($res['status'] !== 200 || !isset($decoded['features'][0]['geometry']['coordinates'])) {
    $msg = $decoded['error']['message'] ?? $decoded['error'] ?? $res['error'] ?? ('HTTP ' . $res['status']);
    error_log('Minu15: ORS falhou: ' . (is_string($msg) ? $msg : json_encode($msg)));
    json_error('O serviço de isócronas falhou: ' . (is_string($msg) ? $msg : 'erro desconhecido'), 502);
}

$cache->set($key, $decoded);
json_response($decoded);
