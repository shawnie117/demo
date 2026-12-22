<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Demo access admin</title>
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; background: #f1f5fa; color: #182c46; font: 15px/1.45 system-ui, sans-serif; }
        main { max-width: 1040px; margin: 32px auto; padding: 0 16px; }
        header, .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        header { justify-content: space-between; background: #132e50; color: #fff; padding: 24px; border-radius: 14px; }
        header h1 { margin: 0; }
        h1, h2, h3 { margin: 0 0 10px; }
        .card { padding: 20px; margin: 14px 0; background: white; border: 1px solid #d6e0ec; border-radius: 12px; }
        label { display: grid; gap: 4px; }
        input, button { font: inherit; padding: 8px 10px; border: 1px solid #aabbd1; border-radius: 6px; }
        input { max-width: 100%; }
        button { cursor: pointer; background: #1558bc; border-color: #1558bc; color: white; }
        button.secondary { background: white; border-color: #aabbd1; color: #182c46; }
        .actions { align-items: end; }
        .muted { color: #53677e; }
        .error { color: #931b27; }
        details { margin: 8px 0; }
        summary { cursor: pointer; }
        .table-wrap { overflow-x: auto; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #dce5ef; }
        thead { background: #f1f5fa; }
        tbody th, td code { overflow-wrap: anywhere; }
        td form { margin: 0; }
        td:last-child { white-space: nowrap; }
        .editor form, .editor details { margin: 12px 0; }
        a { color: #1558bc; }
        .badge { padding: 4px 10px; border-radius: 20px; background: #f3e9e9; color: #892b36; font-size: 13px; }
        .badge.active { background: #e2f4eb; color: #176447; }
        .danger { color: #931b27 !important; }
    </style>
</head>
<body>
<main>
    <header>
        <h1>Demo access admin</h1>
        <?php if ($authorized): ?>
            <form method="post">
                <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                <button class="secondary" name="action" value="sign-out">Sign out</button>
            </form>
        <?php endif; ?>
    </header>
    <?php if ($notice): ?><p role="status"><?php echo html_escape($notice); ?></p><?php endif; ?>
    <?php if ($error): ?><p role="alert" class="error"><?php echo html_escape($error); ?></p><?php endif; ?>
    <?php if (!$authorized): ?>
        <section class="card">
            <form method="post" class="actions">
                <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                <label>Admin password <input type="password" name="password" autocomplete="current-password" required></label>
                <button name="action" value="sign-in">Sign in</button>
            </form>
            <?php if (empty($has_admin)): ?>
                <p class="muted" style="margin:12px 0 0">First time setup: sign in with default password <code>admin123</code> to set your permanent admin password.</p>
            <?php endif; ?>
        </section>
    <?php elseif (!empty($must_change)): ?>
        <section class="card">
            <h2>Set your permanent admin password (one-time setup)</h2>
            <p class="muted">You signed in with the temporary default password. Choose a permanent password (8–72 characters) different from <code>admin123</code> before managing CRM logins.</p>
            <form method="post" class="actions">
                <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                <label>New permanent password <input type="password" name="new_password" autocomplete="new-password" required minlength="8" maxlength="72"></label>
                <label>Confirm password <input type="password" name="confirm_password" autocomplete="new-password" required minlength="8" maxlength="72"></label>
                <button name="action" value="change-admin-password">Save permanent password</button>
            </form>
        </section>
    <?php else: ?>
        <section class="card">
            <h2>Create a CRM login</h2>
            <form method="post" class="actions">
                <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                <label>Login ID <input name="username" autocomplete="off" required minlength="3" maxlength="40"></label>
                <label>Password <input type="password" name="password" autocomplete="new-password" required minlength="8" maxlength="72"></label>
                <label>Industry <select name="industry"><option value="">Viewer can choose</option><?php foreach ($industries as $key => $profile): ?><option value="<?php echo html_escape($key); ?>"><?php echo html_escape($profile['label']); ?></option><?php endforeach; ?></select></label>
                <label>Expires at (IST) <input type="datetime-local" name="expires" required value="<?php echo (new DateTimeImmutable('+7 days', new DateTimeZone('Asia/Kolkata')))->format('Y-m-d\TH:i'); ?>"></label>
                <button name="action" value="create">Create login</button>
            </form>
        </section>
        <?php
            $panel = site_url('vendor/demo_access');
            $selected = (string) $this->input->get('edit');
            $editing = $accounts[$selected] ?? null;
            $zone = new DateTimeZone('Asia/Kolkata');
        ?>
        <section class="card">
            <h2>CRM logins</h2>
            <div class="table-wrap">
                <table aria-label="CRM logins">
                    <thead><tr><th scope="col">Login ID</th><th scope="col">Password</th><th scope="col">Industry</th><th scope="col">Expires (IST)</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                    <tbody>
                    <?php if (!$accounts): ?><tr><td colspan="6" class="muted">No CRM logins yet.</td></tr><?php endif; ?>
                    <?php foreach ($accounts as $username => $account): ?>
                        <?php $status = DemoAccounts::status($account); ?>
                        <tr>
                            <th scope="row"><?php echo html_escape($username); ?></th>
                            <td>
                                <?php if ($revealed && $revealed['username'] === $username): ?>
                                    <code><?php echo html_escape($revealed['password']); ?></code> · <a href="<?php echo html_escape($panel); ?>">Hide</a>
                                <?php elseif (!empty($account['secret'])): ?>
                                    <form method="post" action="<?php echo html_escape($panel); ?>">
                                        <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                                        <input type="hidden" name="username" value="<?php echo html_escape($username); ?>">
                                        <button class="secondary" name="action" value="reveal" aria-label="Show password for <?php echo html_escape($username); ?>">Show</button>
                                    </form>
                                <?php else: ?><span class="muted">Reset to view</span><?php endif; ?>
                            </td>
                            <td><?php echo html_escape($industries[$account['industry'] ?? '']['label'] ?? 'Viewer can choose'); ?></td>
                            <td><?php echo $account['expires'] === null ? '—' : (new DateTimeImmutable('@' . $account['expires']))->setTimezone($zone)->format('j M Y, H:i'); ?></td>
                            <td><span class="badge <?php echo strtolower($status); ?>"><?php echo $status; ?></span></td>
                            <td><a href="<?php echo html_escape($panel . '?edit=' . rawurlencode($username)); ?>#account-editor" aria-label="Manage <?php echo html_escape($username); ?>">Manage</a></td>
                        </tr>
                    <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </section>
        <?php if ($editing): ?>
            <section class="card editor" id="account-editor">
                <h2>Manage <?php echo html_escape($selected); ?></h2>
                <form method="post" class="actions">
                    <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                    <input type="hidden" name="username" value="<?php echo html_escape($selected); ?>">
                    <label>Login ID <input name="new_username" value="<?php echo html_escape($selected); ?>" required minlength="3" maxlength="40"></label>
                    <label>New password <input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="72" placeholder="Keep current"></label>
                    <label>Change expiration (IST) <input type="datetime-local" name="expires"></label>
                    <label>Industry <select name="industry"><option value="">Viewer can choose</option><?php foreach ($industries as $key => $profile): ?><option value="<?php echo html_escape($key); ?>"<?php echo ($editing['industry'] ?? '') === $key ? ' selected' : ''; ?>><?php echo html_escape($profile['label']); ?></option><?php endforeach; ?></select></label>
                    <button name="action" value="edit">Save changes</button>
                    <a href="<?php echo html_escape($panel); ?>">Cancel</a>
                </form>
                <?php if (DemoAccounts::status($editing) === 'Active'): ?>
                    <form method="post">
                        <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                        <input type="hidden" name="username" value="<?php echo html_escape($selected); ?>">
                        <button class="secondary" name="action" value="revoke">Revoke access</button>
                    </form>
                <?php else: ?>
                    <form method="post" class="actions">
                        <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                        <input type="hidden" name="username" value="<?php echo html_escape($selected); ?>">
                        <label>New expiration (IST) <input type="datetime-local" name="expires" required></label>
                        <button name="action" value="extend">Restore access</button>
                    </form>
                <?php endif; ?>
                <details>
                    <summary class="danger">Delete login</summary>
                    <form method="post">
                        <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                        <input type="hidden" name="username" value="<?php echo html_escape($selected); ?>">
                        <p>Delete this ID and end its access immediately.</p>
                        <button class="secondary danger" name="action" value="delete">Confirm deletion</button>
                    </form>
                </details>
            </section>
        <?php endif; ?>
        <section class="card">
            <details>
                <summary>Change admin password</summary>
                <form method="post" class="actions" style="margin-top:12px">
                    <input type="hidden" name="token" value="<?php echo html_escape($token); ?>">
                    <label>New permanent password <input type="password" name="new_password" autocomplete="new-password" required minlength="8" maxlength="72"></label>
                    <label>Confirm password <input type="password" name="confirm_password" autocomplete="new-password" required minlength="8" maxlength="72"></label>
                    <button class="secondary" name="action" value="change-admin-password">Update admin password</button>
                </form>
            </details>
        </section>
    <?php endif; ?>
</main>
</body>
</html>
