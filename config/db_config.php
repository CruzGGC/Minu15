<?php
/**
 * Ligação à base de dados PostgreSQL/PostGIS com os dados OSM.
 * Credenciais vêm de config/local_config.php ou de variáveis de ambiente.
 */

require_once __DIR__ . '/api_config.php';

foreach (['DB_HOST' => 'localhost', 'DB_PORT' => '5432', 'DB_NAME' => 'minu15', 'DB_USER' => 'postgres', 'DB_PASSWORD' => ''] as $k => $v) {
    if (!defined($k)) {
        define($k, minu15_setting($k, $v));
    }
}
if (!defined('DB_PASS')) {
    define('DB_PASS', DB_PASSWORD); // nome usado pelos scripts de importação
}

/**
 * @return \PgSql\Connection|resource
 * @throws Exception se a ligação falhar
 */
function getDbConnection() {
    static $conn = null;
    if ($conn) {
        return $conn;
    }
    if (!extension_loaded('pgsql')) {
        throw new Exception('A extensão PostgreSQL (pgsql) não está ativa no PHP');
    }

    $parts = [
        'host' => DB_HOST,
        'port' => DB_PORT,
        'dbname' => DB_NAME,
        'user' => DB_USER,
        'password' => DB_PASSWORD,
        'connect_timeout' => '5',
    ];
    $connString = '';
    foreach ($parts as $k => $v) {
        $connString .= $k . "='" . addcslashes($v, "'\\") . "' ";
    }

    $conn = @pg_connect($connString);
    if (!$conn) {
        error_log('Minu15: falha na ligação à base de dados PostgreSQL');
        throw new Exception('Não foi possível ligar à base de dados');
    }
    pg_set_client_encoding($conn, 'UTF8');
    return $conn;
}

/**
 * Executa uma consulta parametrizada.
 * @throws Exception se a consulta falhar
 */
function executeQuery($conn, $query, array $params = []) {
    $result = @pg_query_params($conn, $query, $params);
    if (!$result) {
        $msg = pg_last_error($conn);
        error_log('Minu15: consulta falhou: ' . $msg);
        throw new Exception('A consulta à base de dados falhou');
    }
    return $result;
}
