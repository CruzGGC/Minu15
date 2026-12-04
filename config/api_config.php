<?php
/**
 * Configuração das APIs externas e da área de administração.
 *
 * Os segredos NÃO ficam neste ficheiro: são lidos de variáveis de ambiente
 * ou de config/local_config.php (ignorado pelo Git). Ver config/local_config.example.php.
 */

if (file_exists(__DIR__ . '/local_config.php')) {
    require_once __DIR__ . '/local_config.php';
}

function minu15_setting($name, $default = '') {
    if (defined($name)) {
        return constant($name);
    }
    $env = getenv($name);
    return ($env !== false && $env !== '') ? $env : $default;
}

// OpenRouteService (isócronas). api.openrouteservice.org foi desligado a 2026-11-24 em favor de api.heigit.org
if (!defined('ORS_API_URL')) {
    define('ORS_API_URL', rtrim(minu15_setting('ORS_API_URL', 'https://api.heigit.org/openrouteservice'), '/'));
}
if (!defined('ORS_API_KEY')) {
    define('ORS_API_KEY', minu15_setting('ORS_API_KEY'));
}

// GeoAPI.pt (dados administrativos e Censos). Pode apontar para uma instância local.
if (!defined('GEOAPI_URL')) {
    define('GEOAPI_URL', rtrim(minu15_setting('GEOAPI_URL', 'https://json.geoapi.pt'), '/'));
}

// Credenciais de administração (hash gerado com password_hash()).
if (!defined('ADMIN_USER')) {
    define('ADMIN_USER', minu15_setting('ADMIN_USER'));
}
if (!defined('ADMIN_PASSWORD_HASH')) {
    define('ADMIN_PASSWORD_HASH', minu15_setting('ADMIN_PASSWORD_HASH'));
}
