<?php
/**
 * Proxy GeoAPI.pt com cache (dados administrativos portugueses).
 * GET: endpoint (ex.: gps/40.64,-8.65/base/detalhes). Resposta: o JSON da GeoAPI.
 */

require_once __DIR__ . '/common.php';

$endpoint = trim((string) ($_GET['endpoint'] ?? ''), '/');
if ($endpoint === '' || strlen($endpoint) > 300 || strpos($endpoint, '..') !== false || !preg_match('~^[\p{L}\p{N} ,.\'()/_-]+$~u', $endpoint)) {
    json_error('Parâmetro endpoint em falta ou inválido');
}

$path = implode('/', array_map('geoapi_segment', explode('/', $endpoint)));
$data = geoapi_get($path);
if ($data === null) {
    json_error('A GeoAPI.pt não respondeu', 502);
}
json_response($data);
