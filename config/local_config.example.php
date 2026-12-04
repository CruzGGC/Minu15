<?php
/**
 * Copie este ficheiro para config/local_config.php e preencha os valores.
 * config/local_config.php é ignorado pelo Git. Em alternativa, use variáveis de ambiente
 * com os mesmos nomes.
 */

define('ORS_API_KEY', 'A_SUA_CHAVE_OPENROUTESERVICE');

// Instância pública por defeito; use http://json.localhost:9090 se correr a GeoAPI localmente.
define('GEOAPI_URL', 'https://json.geoapi.pt');

// Base de dados PostgreSQL/PostGIS com os dados OSM
define('DB_HOST', 'localhost');
define('DB_PORT', '5432');
define('DB_NAME', 'minu15');
define('DB_USER', 'postgres');
define('DB_PASSWORD', 'a_sua_password');

// Administração da cache. Gere o hash com:
//   php -r "echo password_hash('a_sua_password', PASSWORD_DEFAULT), PHP_EOL;"
define('ADMIN_USER', 'admin');
define('ADMIN_PASSWORD_HASH', '');
