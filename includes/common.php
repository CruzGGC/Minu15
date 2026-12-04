<?php
/**
 * Utilitários partilhados pelos endpoints: resposta JSON, pedidos HTTP e tipos de POI.
 */

ini_set('display_errors', '0');
require_once __DIR__ . '/../config/api_config.php';
require_once __DIR__ . '/api_cache.php';

function json_response($data, $status = 200) {
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function json_error($message, $status = 400) {
    json_response(['success' => false, 'message' => $message], $status);
}

/**
 * Pedido HTTP com timeout. Devolve ['status' => int, 'body' => string|null, 'error' => string|null].
 */
function http_request($url, array $headers = [], $postBody = null, $timeout = 20) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_USERAGENT => 'Minu15/2.0 (15-minute city explorer)',
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_ENCODING => '',
    ]);
    if ($postBody !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postBody);
    }
    $body = curl_exec($ch);
    $result = [
        'status' => (int) curl_getinfo($ch, CURLINFO_HTTP_CODE),
        'body' => $body === false ? null : $body,
        'error' => $body === false ? curl_error($ch) : null,
    ];
    curl_close($ch);
    return $result;
}

/**
 * GET à GeoAPI.pt com cache em disco. $path já deve vir com os segmentos codificados.
 * Devolve o JSON descodificado ou null.
 */
function geoapi_segment($s) {
    return str_replace('%2C', ',', rawurlencode((string) $s));
}

function geoapi_get($path, $ttl = 2592000) {
    static $cache = null;
    $cache = $cache ?: new ApiCache(__DIR__ . '/../cache/geoapi/', $ttl);

    $url = GEOAPI_URL . '/' . ltrim($path, '/');
    $url .= (strpos($url, '?') === false ? '?' : '&') . 'json=1';
    $key = $cache->generateCacheKey($url);
    if ($cache->hasValidCache($key, $ttl)) {
        return $cache->get($key);
    }

    $res = http_request($url, ['Accept: application/json']);
    $data = $res['body'] !== null ? json_decode($res['body'], true) : null;
    if ($res['status'] === 200 && is_array($data)) {
        $cache->set($key, $data);
        return $data;
    }
    error_log("Minu15: GeoAPI falhou ({$res['status']}) para $url " . ($res['error'] ?? ''));
    // Se a API falhar, uma resposta antiga é melhor do que nenhuma
    return $cache->get($key);
}

/**
 * Lê lat/lng de um array de entrada e valida. Devolve [lat, lng] ou termina com erro.
 */
function require_lat_lng(array $src, $latKey = 'lat', $lngKey = 'lng') {
    if (!isset($src[$latKey], $src[$lngKey]) || !is_numeric($src[$latKey]) || !is_numeric($src[$lngKey])) {
        json_error('Latitude/longitude em falta ou inválidas');
    }
    $lat = (float) $src[$latKey];
    $lng = (float) $src[$lngKey];
    if ($lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
        json_error('Latitude/longitude fora do intervalo');
    }
    return [$lat, $lng];
}

/**
 * Extrai a geometria (Polygon/MultiPolygon) de um GeoJSON enviado pelo cliente.
 * Devolve a geometria em JSON (para ST_GeomFromGeoJSON parametrizado) ou null.
 */
function extract_polygon_geojson($json) {
    if (!is_string($json) || $json === '' || strlen($json) > 2000000) {
        return null;
    }
    $data = json_decode($json, true);
    if (!is_array($data)) {
        return null;
    }
    if (isset($data['features'][0])) {
        $data = $data['features'][0];
    }
    if (isset($data['geometry'])) {
        $data = $data['geometry'];
    }
    if (!isset($data['type'], $data['coordinates']) || !is_array($data['coordinates']) || !in_array($data['type'], ['Polygon', 'MultiPolygon'], true)) {
        return null;
    }
    return json_encode(['type' => $data['type'], 'coordinates' => $data['coordinates']]);
}

/**
 * Definição única dos tipos de POI (condições SQL sobre colunas criadas pelo default.style).
 * As condições são constantes do servidor: nunca incluir input do utilizador aqui.
 */
function poi_types() {
    return [
        // Saúde
        'hospitals' => "amenity = 'hospital'",
        'health_centers' => "amenity IN ('clinic', 'doctors')",
        'pharmacies' => "amenity = 'pharmacy'",
        'dentists' => "amenity = 'dentist'",
        // Educação
        'schools' => "amenity = 'school'",
        'universities' => "amenity IN ('university', 'college')",
        'kindergartens' => "amenity IN ('kindergarten', 'childcare')",
        'libraries' => "amenity = 'library'",
        // Comércio e serviços
        'supermarkets' => "shop IN ('supermarket', 'convenience', 'grocery')",
        'malls' => "shop = 'mall' OR amenity = 'marketplace'",
        'restaurants' => "amenity IN ('restaurant', 'cafe', 'bar', 'fast_food')",
        'atms' => "amenity IN ('atm', 'bank')",
        // Segurança
        'police' => "amenity = 'police'",
        'police_stations' => "amenity = 'police'",
        'fire_stations' => "amenity = 'fire_station'",
        'civil_protection' => "office = 'government' OR amenity IN ('public_building', 'rescue_station', 'ambulance_station', 'emergency_service')",
        // Administração pública
        'parish_councils' => "amenity = 'townhall' AND admin_level IN ('9', '10')",
        'city_halls' => "amenity = 'townhall'",
        'post_offices' => "amenity = 'post_office'",
        // Cultura e lazer
        'museums' => "tourism = 'museum' OR amenity = 'arts_centre'",
        'theaters' => "amenity IN ('theatre', 'cinema')",
        'sports' => "leisure IN ('sports_centre', 'stadium', 'pitch', 'swimming_pool', 'fitness_centre', 'fitness_station')",
        'parks' => "leisure IN ('park', 'garden', 'playground')",
        // Transportes
        'bus_stops' => "highway = 'bus_stop'",
        'train_stations' => "railway IN ('station', 'halt')",
        'subway_stations' => "railway = 'subway_entrance'",
        'parking' => "amenity = 'parking'",
    ];
}

/**
 * Filtra uma lista de tipos pedidos pelo cliente, mantendo apenas os conhecidos.
 */
function valid_poi_types($requested) {
    $all = poi_types();
    if (!is_array($requested)) {
        return [];
    }
    return array_values(array_unique(array_filter($requested, function ($t) use ($all) {
        return is_string($t) && isset($all[$t]);
    })));
}

/**
 * SQL que devolve os POIs (pontos + centróides de polígonos) dentro de uma área, com o tipo.
 * $areaSql é uma expressão SQL de geometria em EPSG:3857 (pode usar parâmetros $n).
 */
function poi_union_sql(array $types, $areaSql) {
    $all = poi_types();
    $where = [];
    foreach ($types as $t) {
        $where[] = "({$all[$t]})";
    }
    // Um POI pode pertencer a vários tipos (ex. police/police_stations): LATERAL devolve uma linha por tipo
    $typeValues = [];
    foreach ($types as $t) {
        $typeValues[] = "SELECT '$t' AS type WHERE {$all[$t]}";
    }
    $lateral = implode(' UNION ALL ', $typeValues);
    $whereSql = implode(' OR ', $where);
    return "
        WITH area AS (SELECT $areaSql AS g)
        SELECT t.type, p.name, ST_X(ST_Transform(p.pt, 4326)) AS lng, ST_Y(ST_Transform(p.pt, 4326)) AS lat
        FROM (
            SELECT way AS pt, name, amenity, shop, leisure, tourism, office, admin_level, highway, railway
            FROM planet_osm_point, area WHERE way && area.g AND ST_Intersects(way, area.g) AND ($whereSql)
            UNION ALL
            SELECT ST_PointOnSurface(way), name, amenity, shop, leisure, tourism, office, admin_level, highway, railway
            FROM planet_osm_polygon, area WHERE way && area.g AND ST_Intersects(ST_PointOnSurface(way), area.g) AND ($whereSql)
        ) p
        CROSS JOIN LATERAL ($lateral) t";
}
