<?php
/**
 * Página de Gestão de Cache da Administração
 * 
 * Esta página fornece acesso à interface de gestão de cache.
 */

require_once __DIR__ . '/config/api_config.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Strict']);
}

$isAuthenticated = !empty($_SESSION['admin_authenticated']);

// Credenciais em config/local_config.php (ADMIN_USER + ADMIN_PASSWORD_HASH); sem elas o login fica desativado
if (!$isAuthenticated && isset($_POST['username'], $_POST['password'])) {
    if (ADMIN_USER !== '' && ADMIN_PASSWORD_HASH !== ''
        && hash_equals(ADMIN_USER, (string) $_POST['username'])
        && password_verify((string) $_POST['password'], ADMIN_PASSWORD_HASH)) {
        session_regenerate_id(true);
        $_SESSION['admin_authenticated'] = true;
        header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?'));
        exit;
    }
    sleep(1); // trava tentativas em força bruta
    $loginError = ADMIN_PASSWORD_HASH === ''
        ? 'Login de administração não configurado (ver config/local_config.example.php)'
        : 'Nome de utilizador ou palavra-passe inválidos';
}

// Lida com o logout
if (isset($_GET['logout']) && $_GET['logout'] === '1') {
    // Limpa a sessão
    $_SESSION = [];
    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000,
            $params["path"], $params["domain"],
            $params["secure"], $params["httponly"]
        );
    }
    session_destroy();
    header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?'));
    exit;
}

// Se autenticado, redireciona para o script de gestão de cache
if ($isAuthenticated && !isset($_GET['view'])) {
    header('Location: scripts/common/clear_cache.php');
    exit;
}
?>
<!DOCTYPE html>
<html lang="pt">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin - Gestão de Cache</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            margin: 0;
            padding: 0;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            background-color: #f5f5f5;
        }
        .container {
            width: 100%;
            max-width: 400px;
            padding: 20px;
            background-color: white;
            border-radius: 5px;
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
        }
        h1 {
            margin-top: 0;
            color: #2c3e50;
            text-align: center;
        }
        .form-group {
            margin-bottom: 15px;
        }
        label {
            display: block;
            margin-bottom: 5px;
            font-weight: bold;
        }
        input[type="text"],
        input[type="password"] {
            width: 100%;
            padding: 10px;
            border: 1px solid #ddd;
            border-radius: 4px;
            box-sizing: border-box;
        }
        .btn {
            display: inline-block;
            background-color: #3498db;
            color: white;
            padding: 10px 15px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 16px;
            width: 100%;
        }
        .btn:hover {
            background-color: #2980b9;
        }
        .error {
            color: #e74c3c;
            margin-bottom: 15px;
        }
        .links {
            margin-top: 20px;
            text-align: center;
        }
        .links a {
            color: #3498db;
            text-decoration: none;
        }
        .links a:hover {
            text-decoration: underline;
        }
    </style>
</head>
<body>
    <div class="container">
        <?php if (!$isAuthenticated): ?>
            <h1>Admin Login</h1>
            
            <?php if (isset($loginError)): ?>
                <div class="error"><?php echo htmlspecialchars($loginError); ?></div>
            <?php endif; ?>
            
            <form method="post" action="">
                <div class="form-group">
                    <label for="username">Username</label>
                    <input type="text" id="username" name="username" required>
                </div>
                
                <div class="form-group">
                    <label for="password">Password</label>
                    <input type="password" id="password" name="password" required>
                </div>
                
                <button type="submit" class="btn">Login</button>
            </form>
            
            <div class="links">
                <a href="index.html">Back to Home</a>
            </div>
        <?php else: ?>
            <h1>Admin Panel</h1>
            
            <p>You are logged in as an administrator.</p>
            
            <div class="links">
                <p><a href="scripts/common/clear_cache.php">Manage Cache</a></p>
                <p><a href="?logout=1">Logout</a></p>
                <p><a href="index.html">Back to Home</a></p>
            </div>
        <?php endif; ?>
    </div>
</body>
</html> 