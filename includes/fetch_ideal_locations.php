<?php
/**
 * Localizador Ideal: análise em grelha (~20 km à volta do ponto) que pontua cada célula
 * pela distância ao POI mais próximo de cada tipo pedido, ponderada pela importância.
 *
 * POST (JSON): location {lat,lng}, pois [{type, importance}], transport_mode, max_time,
 *              grid_resolution, top_locations
 */

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../config/db_config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Apenas o método POST é permitido', 405);
}

$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input) || !is_array($input['location'] ?? null) || !is_array($input['pois'] ?? null)) {
    json_error('Localização e POIs são obrigatórios');
}

[$lat, $lng] = require_lat_lng($input['location']);

$required = [];
foreach ($input['pois'] as $poi) {
    $type = $poi['type'] ?? null;
    if (is_string($type) && isset(poi_types()[$type])) {
        $required[$type] = max(1, min(5, (int) ($poi['importance'] ?? 1)));
    }
}
if (!$required) {
    json_error('Nenhum tipo de POI válido selecionado');
}

$speeds = ['foot-walking' => 80, 'cycling-regular' => 250, 'driving-car' => 500]; // metros/minuto
$mode = isset($speeds[$input['transport_mode'] ?? '']) ? $input['transport_mode'] : 'foot-walking';
$maxTime = max(1, min(60, (int) ($input['max_time'] ?? 15)));
$gridResolution = max(10, min(150, (int) ($input['grid_resolution'] ?? 75)));
$topCount = max(1, min(20, (int) ($input['top_locations'] ?? 5)));
$maxDistance = $speeds[$mode] * $maxTime;

$radiusDeg = 0.18; // ~20 km
$bounds = [$lat - $radiusDeg, $lat + $radiusDeg, $lng - $radiusDeg, $lng + $radiusDeg];

try {
    $conn = getDbConnection();
    // Uma consulta para todos os tipos; o filtro && usa o índice espacial
    $areaSql = 'ST_Transform(ST_MakeEnvelope($1, $2, $3, $4, 4326), 3857)';
    $result = executeQuery($conn, poi_union_sql(array_keys($required), $areaSql),
        [$bounds[2], $bounds[0], $bounds[3], $bounds[1]]);
} catch (Exception $e) {
    json_error($e->getMessage(), 503);
}

// Índice espacial simples: células de ~maxDistance; cada ponto só compara com as 9 células vizinhas
$cellLat = $maxDistance / 111320;
$cellLng = $maxDistance / (111320 * cos(deg2rad($lat)));
$buckets = array_fill_keys(array_keys($required), []);
while ($row = pg_fetch_assoc($result)) {
    $pLat = (float) $row['lat'];
    $pLng = (float) $row['lng'];
    $buckets[$row['type']][(int) floor($pLat / $cellLat) . ':' . (int) floor($pLng / $cellLng)][] = [$pLat, $pLng];
}

function haversine($lat1, $lng1, $lat2, $lng2) {
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
    return 6371000 * 2 * atan2(sqrt($a), sqrt(1 - $a));
}

function nearest_within(array $grid, $lat, $lng, $cellLat, $cellLng, $maxDistance) {
    $ci = (int) floor($lat / $cellLat);
    $cj = (int) floor($lng / $cellLng);
    $best = null;
    for ($di = -1; $di <= 1; $di++) {
        for ($dj = -1; $dj <= 1; $dj++) {
            foreach ($grid[($ci + $di) . ':' . ($cj + $dj)] ?? [] as [$pLat, $pLng]) {
                $d = haversine($lat, $lng, $pLat, $pLng);
                if ($d <= $maxDistance && ($best === null || $d < $best)) {
                    $best = $d;
                }
            }
        }
    }
    return $best;
}

$maxTotal = array_sum($required) * 25;
$latStep = 2 * $radiusDeg / $gridResolution;
$lngStep = 2 * $radiusDeg / $gridResolution;
$heatmap = [];
$scored = [];

for ($i = 0; $i < $gridResolution; $i++) {
    for ($j = 0; $j < $gridResolution; $j++) {
        $pLat = $bounds[0] + $i * $latStep;
        $pLng = $bounds[2] + $j * $lngStep;
        $total = 0;
        $details = [];
        foreach ($required as $type => $importance) {
            $maxScore = $importance * 25;
            $d = nearest_within($buckets[$type], $pLat, $pLng, $cellLat, $cellLng, $maxDistance);
            // Decaimento linear: mais perto = mais pontos
            $score = $d === null ? 0 : (($maxDistance - $d) / $maxDistance) * $maxScore;
            $total += $score;
            $details[] = ['type' => $type, 'score' => $score, 'max_score' => $maxScore, 'nearest_distance' => $d];
        }
        $normalized = $total / $maxTotal * 100;
        if ($normalized > 0) {
            $heatmap[] = [$pLat, $pLng, $normalized / 100];
            $scored[] = ['lat' => $pLat, 'lng' => $pLng, 'total_score' => $normalized, 'poi_scores' => $details];
        }
    }
}

usort($scored, function ($a, $b) {
    return $b['total_score'] <=> $a['total_score'];
});

json_response([
    'success' => true,
    'data' => [
        'heatmap' => $heatmap,
        'top_locations' => array_slice($scored, 0, $topCount),
        'analysis_info' => [
            'grid_resolution' => $gridResolution,
            'max_distance_meters' => $maxDistance,
            'poi_count' => count($required),
            'total_grid_points' => $gridResolution * $gridResolution,
        ],
    ],
]);
