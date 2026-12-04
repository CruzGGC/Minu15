<?php
/**
 * Proxy Nominatim para pesquisa de locais em Portugal (autocompletar).
 * GET: term. Resposta: array no formato do jQuery UI Autocomplete (vazio em caso de erro).
 */

require_once __DIR__ . '/common.php';

$term = trim((string) ($_GET['term'] ?? ''));
$limit = max(1, min(10, (int) ($_GET['limit'] ?? 10)));
if (mb_strlen($term) < 2 || mb_strlen($term) > 200) {
    json_response([]);
}

$cache = new ApiCache(__DIR__ . '/../cache/nominatim/', 2592000);
$key = $cache->generateCacheKey('search_' . mb_strtolower($term) . "_$limit");
if ($cache->hasValidCache($key)) {
    json_response($cache->get($key));
}

$url = 'https://nominatim.openstreetmap.org/search?' . http_build_query([
    'format' => 'json',
    'q' => $term,
    'limit' => $limit,
    'countrycodes' => 'pt',
    'accept-language' => 'pt',
]);
$res = http_request($url, ['Accept: application/json'], null, 10);
$places = $res['status'] === 200 ? json_decode($res['body'], true) : null;
if (!is_array($places)) {
    error_log('Minu15: Nominatim falhou: HTTP ' . $res['status'] . ' ' . ($res['error'] ?? ''));
    json_response([]);
}

$results = [];
foreach ($places as $place) {
    if (empty($place['display_name']) || !isset($place['lat'], $place['lon'])) {
        continue;
    }
    $results[] = [
        'label' => $place['display_name'],
        'value' => $place['display_name'],
        'lat' => (float) $place['lat'],
        'lon' => (float) $place['lon'],
        'type' => $place['type'] ?? '',
        'osm_id' => $place['osm_id'] ?? 0,
    ];
}
$cache->set($key, $results);
json_response($results);
