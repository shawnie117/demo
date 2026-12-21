<?php

defined('BASEPATH') OR exit('No direct script access allowed');

class DemoAccounts
{
    private static function directory()
    {
        return getenv('MIB_DEMO_ACCESS_DIR') ?: dirname(__DIR__, 3) . '/.demo-access';
    }

    private static function read($path)
    {
        if (!is_file($path)) {
            return array('admin' => null, 'next_id' => 11000, 'accounts' => array());
        }
        $data = json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        foreach ($data['accounts'] as $username => $account) {
            // Remove the old built-in identities while preserving accounts created in the panel.
            if (in_array((string) $account['user_id'], array('9001', '9002'), true)) {
                unset($data['accounts'][$username]);
            }
        }
        return $data;
    }

    private static function update(callable $change)
    {
        $dir = self::directory();
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            throw new RuntimeException('Could not create the demo account store.');
        }
        $htaccess = $dir . '/.htaccess';
        if (!is_file($htaccess)) {
            @file_put_contents($htaccess, "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\nOptions -Indexes\n");
        }
        $lock = fopen($dir . '/accounts.lock', 'c');
        if (!$lock) { throw new RuntimeException('Could not open the demo account store.'); }
        try {
            if (!flock($lock, LOCK_EX)) { throw new RuntimeException('Could not lock the demo account store.'); }
            $path = $dir . '/accounts.json';
            $data = self::read($path);
            $change($data);
            $tmp = tempnam($dir, 'accounts-');
            if ($tmp === false) { throw new RuntimeException('Could not stage demo account changes.'); }
            try {
                $json = json_encode($data, JSON_THROW_ON_ERROR);
                if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $path)) {
                    throw new RuntimeException('Could not save demo account changes.');
                }
            } finally {
                if (is_file($tmp)) { unlink($tmp); }
            }
        } finally {
            fclose($lock);
        }
    }

    private static function load()
    {
        return self::read(self::directory() . '/accounts.json');
    }

    public static function listAccounts()
    {
        return self::load()['accounts'];
    }

    private static function encryptionKey($create = false)
    {
        if (!extension_loaded('openssl')) {
            throw new RuntimeException('Enable the PHP OpenSSL extension to manage viewable passwords.');
        }
        $path = self::directory() . '/password.key';
        // Only writers holding the account-store lock may create the key.
        if ($create && !is_file($path)) {
            if (file_put_contents($path, random_bytes(32), LOCK_EX) !== 32) {
                throw new RuntimeException('Could not save the password encryption key.');
            }
            @chmod($path, 0600);
        }
        $key = is_file($path) ? file_get_contents($path) : false;
        if ($key === false || strlen($key) !== 32) {
            throw new RuntimeException('The password encryption key is unavailable.');
        }
        return $key;
    }

    private static function setPassword(&$account, $password)
    {
        $nonce = random_bytes(12);
        $encrypted = openssl_encrypt($password, 'aes-256-gcm', self::encryptionKey(true),
            OPENSSL_RAW_DATA, $nonce, $tag, (string) $account['user_id']);
        if ($encrypted === false) { throw new RuntimeException('Could not encrypt the CRM password.'); }
        $account['hash'] = password_hash($password, PASSWORD_DEFAULT);
        $account['secret'] = base64_encode($nonce . $tag . $encrypted);
    }

    public static function revealPassword($username)
    {
        $account = self::listAccounts()[$username] ?? null;
        if (empty($account['secret'])) { throw new InvalidArgumentException('Reset this password once to make it viewable.'); }
        $secret = base64_decode($account['secret'], true);
        if ($secret === false || strlen($secret) <= 28) { throw new RuntimeException('Invalid encrypted password.'); }
        $password = openssl_decrypt(substr($secret, 28), 'aes-256-gcm', self::encryptionKey(),
            OPENSSL_RAW_DATA, substr($secret, 0, 12), substr($secret, 12, 16), (string) $account['user_id']);
        if ($password === false) { throw new RuntimeException('Could not decrypt the CRM password.'); }
        return $password;
    }

    public static function status($account)
    {
        if ($account['revoked']) { return 'Revoked'; }
        if ($account['expires'] !== null && $account['expires'] <= time()) { return 'Expired'; }
        return 'Active';
    }

    public static function authenticate($username, $password)
    {
        $account = self::load()['accounts'][$username] ?? null;
        if (!$account || self::status($account) !== 'Active') { return null; }
        if (!isset($account['hash']) || !password_verify($password, $account['hash'])) { return null; }
        return array(
            'user_id' => $account['user_id'], 'emp_id' => '5001', 'permission_id' => '1',
            'person_name' => $username, 'designation' => 'Demo Viewer', 'mobile' => '', 'email' => '',
            'demo_username' => $username, 'demo_version' => $account['version'],
            'demo_industry' => $account['industry'] ?? '',
        );
    }

    public static function sessionIsActive($vendor)
    {
        $username = $vendor['demo_username'] ?? '';
        $account = self::load()['accounts'][$username] ?? null;
        return $account && self::status($account) === 'Active' &&
            (string) $account['user_id'] === ($vendor['user_id'] ?? null) &&
            $account['version'] === ($vendor['demo_version'] ?? null);
    }

    public static function change($action, $username, $password, $expires, $newUsername = '', $industry = '')
    {
        require_once __DIR__ . '/DemoIndustry.php';
        if ($industry !== '' && !isset(DemoIndustry::profiles()[$industry])) {
            throw new InvalidArgumentException('Choose a valid demo industry.');
        }
        $username = strtolower(trim($username));
        if (!preg_match('/\A[a-z][a-z0-9_.-]{2,39}\z/', $username)) {
            throw new InvalidArgumentException('Use 3–40 letters, numbers, dots, dashes or underscores. Start with a letter.');
        }
        $newUsername = strtolower(trim($newUsername));
        if ($action === 'edit' && !preg_match('/\A[a-z][a-z0-9_.-]{2,39}\z/', $newUsername)) {
            throw new InvalidArgumentException('Enter a valid new login ID.');
        }
        if (($action === 'create' || $action === 'password' || ($action === 'edit' && $password !== '')) &&
            (strlen($password) < 8 || strlen($password) > 72 || trim($password) !== $password || strpos($password, "\0") !== false)) {
            throw new InvalidArgumentException('Use a password of 8–72 bytes with no leading or trailing spaces.');
        }
        if (in_array($action, array('create', 'extend'), true) || ($action === 'edit' && $expires !== '')) {
            $zone = new DateTimeZone('Asia/Kolkata');
            $date = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $expires, $zone);
            if (!$date || $date->format('Y-m-d\TH:i') !== $expires || $date->getTimestamp() <= time()) {
                throw new InvalidArgumentException('Choose an expiration date and time in the future.');
            }
            $expiry = $date->getTimestamp();
        } else {
            $expiry = null;
        }
        self::update(function (&$data) use ($action, $username, $password, $expiry, $newUsername, $industry) {
            $account = $data['accounts'][$username] ?? null;
            if ($action === 'create') {
                if ($account) { throw new InvalidArgumentException('That login ID already exists.'); }
                $account = array(
                    'user_id' => (string) $data['next_id']++, 'expires' => $expiry, 'revoked' => false,
                    'version' => 1, 'industry' => $industry,
                );
                self::setPassword($account, $password);
                $data['accounts'][$username] = $account;
                return;
            }
            if (!$account) { throw new InvalidArgumentException('That login ID was not found.'); }
            if ($action === 'delete') {
                unset($data['accounts'][$username]);
                return;
            }
            if ($action === 'password') {
                self::setPassword($account, $password);
            } elseif ($action === 'edit') {
                if ($newUsername !== $username && isset($data['accounts'][$newUsername])) {
                    throw new InvalidArgumentException('That login ID already exists.');
                }
                if ($password !== '') { self::setPassword($account, $password); }
                if ($expiry !== null) { $account['expires'] = $expiry; }
                $account['industry'] = $industry;
                unset($data['accounts'][$username]);
                $username = $newUsername;
            } elseif ($action === 'revoke') {
                $account['revoked'] = true;
            } elseif ($action === 'extend') {
                $account['expires'] = $expiry;
                $account['revoked'] = false;
            } else {
                throw new InvalidArgumentException('Unknown account action.');
            }
            $account['version']++;
            $data['accounts'][$username] = $account;
        });
    }

    public static function configureAdmin($password)
    {
        self::update(function (&$data) use ($password) {
            $data['admin'] = array(
                'hash' => password_hash($password, PASSWORD_DEFAULT),
                'version' => ($data['admin']['version'] ?? 0) + 1,
            );
        });
    }

    public static function adminSignIn($password)
    {
        $admin = self::load()['admin'];
        return $admin && password_verify($password, $admin['hash']) ? $admin['version'] : null;
    }

    public static function adminSessionIsActive($version)
    {
        return is_int($version) && (self::load()['admin']['version'] ?? null) === $version;
    }
}
