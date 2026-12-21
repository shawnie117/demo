<?php

if (PHP_SAPI !== 'cli') { exit(1); }
define('BASEPATH', __DIR__);
require __DIR__ . '/../_build/application/libraries/DemoAccounts.php';

// Generate a fresh password without passing a secret in the command arguments.
$readPassword = ($argv[1] ?? '') === '--stdin';
$password = $readPassword ? rtrim((string) fgets(STDIN), "\r\n") : bin2hex(random_bytes(16));
if (strlen($password) < 8 || strlen($password) > 72 || strpos($password, "\0") !== false) {
    fwrite(STDERR, "Use an admin password of 8–72 bytes.\n");
    exit(1);
}
DemoAccounts::configureAdmin($password);
echo $readPassword ? "Admin password updated.\n" : "New demo access admin password (shown once): " . $password . PHP_EOL;
