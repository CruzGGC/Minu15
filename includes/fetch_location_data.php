<?php
/**
 * Acesso à GeoAPI.pt (distritos, municípios, freguesias, Censos e limites).
 * Todos os métodos devolvem ['success' => true, 'data' => ...] ou ['success' => false, 'message' => ...].
 * As respostas ficam em cache (cache/geoapi) via geoapi_get().
 */

require_once __DIR__ . '/common.php';

class LocationFetcher {

    private function get($path) {
        $data = geoapi_get($path);
        if (!is_array($data)) {
            return ['success' => false, 'message' => 'A GeoAPI.pt não respondeu'];
        }
        if (isset($data['erro'])) {
            return ['success' => false, 'message' => $data['erro']];
        }
        return ['success' => true, 'data' => $data];
    }

    private static function seg($s) {
        return geoapi_segment(trim((string) $s));
    }

    public function fetchByGps($latitude, $longitude) {
        if (!is_numeric($latitude) || !is_numeric($longitude)) {
            return ['success' => false, 'message' => 'Coordenadas inválidas'];
        }
        $lat = round((float) $latitude, 6);
        $lng = round((float) $longitude, 6);
        $result = $this->get("gps/$lat,$lng/base/detalhes");
        if (!$result['success']) {
            return $result;
        }
        $data = $result['data'];
        $municipio = $data['concelho'] ?? ($data['detalhesMunicipio']['nome'] ?? null);
        $freguesia = $data['freguesia'] ?? null;
        $data['municipio'] = $municipio;

        // A freguesia completa traz Censos, área e o limite (geojson)
        if ($freguesia && $municipio) {
            $detail = $this->get('municipio/' . self::seg($municipio) . '/freguesia/' . self::seg($freguesia));
            if ($detail['success']) {
                $data = array_merge($detail['data'], $data);
            }
        }
        return ['success' => true, 'data' => $data];
    }

    public function fetchByFreguesiaAndMunicipio($freguesia, $municipio) {
        $result = $this->get('municipio/' . self::seg($municipio) . '/freguesia/' . self::seg($freguesia));
        if ($result['success']) {
            $result['data'] += ['freguesia' => $freguesia, 'municipio' => $municipio];
        }
        return $result;
    }

    public function fetchByMunicipio($municipio) {
        $result = $this->get('municipio/' . self::seg($municipio));
        if ($result['success']) {
            $result['data'] += ['municipio' => $municipio];
        }
        return $result;
    }

    public function fetchByDistrito($distrito) {
        $result = $this->get('distrito/' . self::seg($distrito));
        if ($result['success']) {
            $result['data'] += ['distrito' => $distrito];
        }
        return $result;
    }

    public function fetchAllDistritos() {
        // /distritos/base devolve só os nomes (a versão completa tem ~17 MB de geometrias)
        return $this->get('distritos/base');
    }

    public function fetchMunicipiosByDistrito($distrito) {
        $result = $this->get('distrito/' . self::seg($distrito) . '/municipios');
        if ($result['success']) {
            // Para a lista só são precisos nomes e códigos (a resposta original traz as geometrias)
            $result['data'] = [
                'distrito' => $result['data']['distrito'] ?? $distrito,
                'municipios' => array_map(function ($m) {
                    return ['nome' => $m['nome'] ?? '', 'codigoine' => $m['codigoine'] ?? null];
                }, $result['data']['municipios'] ?? []),
            ];
        }
        return $result;
    }

    public function fetchFreguesiasByMunicipio($municipio) {
        $result = $this->get('municipio/' . self::seg($municipio) . '/freguesias');
        if ($result['success']) {
            $result['data'] = [
                'nome' => $result['data']['nome'] ?? $municipio,
                'freguesias' => $result['data']['freguesias'] ?? [],
            ];
        }
        return $result;
    }
}
