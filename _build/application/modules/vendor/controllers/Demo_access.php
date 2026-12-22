<?php

defined('BASEPATH') OR exit('No direct script access allowed');

class Demo_access extends MY_Controller
{
    public function index()
    {
        require_once APPPATH . 'libraries/DemoAccounts.php';
        require_once APPPATH . 'libraries/DemoIndustry.php';
        $this->output->set_header('Cache-Control: no-store');
        $this->output->set_header('X-Frame-Options: DENY');
        $this->output->set_header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
        $token = $this->session->userdata('demo_access_token');
        if (!$token) {
            $token = bin2hex(random_bytes(32));
            $this->session->set_userdata('demo_access_token', $token);
        }
        $authorized = DemoAccounts::adminSessionIsActive($this->session->userdata('demo_access_admin'));
        $revealed = null;
        if ($this->input->method() === 'post') {
            if (!hash_equals($token, (string) $this->input->post('token'))) {
                show_error('Reload the page before submitting the form.', 403);
                return;
            }
            $action = (string) $this->input->post('action');
            try {
                if ($action === 'sign-in') {
                    $version = DemoAccounts::adminSignIn((string) $this->input->post('password'));
                    if ($version === null) { throw new InvalidArgumentException('Incorrect admin password.'); }
                    $this->session->sess_regenerate(true);
                    $this->session->set_userdata(array(
                        'demo_access_admin' => $version,
                        'demo_access_token' => bin2hex(random_bytes(32)),
                    ));
                } elseif (!$authorized) {
                    show_error('Sign in to manage demo access.', 403);
                    return;
                } elseif ($action === 'sign-out') {
                    $this->session->unset_userdata(array('demo_access_admin', 'demo_access_token'));
                    $this->session->sess_regenerate(true);
                } elseif ($action === 'change-admin-password') {
                    $newVersion = DemoAccounts::changeAdminPassword(
                        (string) $this->input->post('new_password'),
                        (string) $this->input->post('confirm_password')
                    );
                    $this->session->sess_regenerate(true);
                    $this->session->set_userdata(array(
                        'demo_access_admin' => $newVersion,
                        'demo_access_token' => bin2hex(random_bytes(32)),
                    ));
                    $this->session->set_flashdata('demo_access_notice', 'Permanent admin password saved.');
                } elseif (DemoAccounts::adminMustChangePassword()) {
                    throw new InvalidArgumentException('Set your permanent admin password before managing logins.');
                } elseif ($action === 'reveal') {
                    $username = (string) $this->input->post('username');
                    $revealed = array('username' => $username, 'password' => DemoAccounts::revealPassword($username));
                } else {
                    DemoAccounts::change(
                        $action, (string) $this->input->post('username'),
                        (string) $this->input->post('password'), (string) $this->input->post('expires'),
                        (string) $this->input->post('new_username'), (string) $this->input->post('industry')
                    );
                    $this->session->set_flashdata('demo_access_notice', 'Access updated.');
                }
            } catch (InvalidArgumentException $error) {
                $this->session->set_flashdata('demo_access_error', $error->getMessage());
            } catch (RuntimeException $error) {
                log_message('error', $error->getMessage());
                $this->session->set_flashdata('demo_access_error', 'Could not save the change. Try again.');
            }
            if ($revealed === null) {
                redirect('vendor/demo_access', 'location', 303);
                return;
            }
        }
        $mustChange = $authorized && DemoAccounts::adminMustChangePassword();
        $this->load->view('dashboard/demo_access', array(
            'token' => $token,
            'authorized' => $authorized,
            'must_change' => $mustChange,
            'has_admin' => DemoAccounts::hasConfiguredAdmin(),
            'accounts' => ($authorized && !$mustChange) ? DemoAccounts::listAccounts() : array(),
            'industries' => DemoIndustry::profiles(),
            'revealed' => $revealed,
            'notice' => $this->session->flashdata('demo_access_notice'),
            'error' => $this->session->flashdata('demo_access_error'),
        ));
    }
}
