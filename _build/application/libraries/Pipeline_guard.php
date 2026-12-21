<?php
defined('BASEPATH') OR exit('No direct script access allowed');

/**
 * Shawn Arakal | 16-Oct-2026 | Lead Pipeline
 *
 * Request guard for pipeline AJAX endpoints:
 *  - per-session anti-CSRF token (the CRM has csrf_protection = FALSE globally,
 *    so pipeline state-changing calls carry their own token),
 *  - JSON responses with real HTTP status codes,
 *  - small input normalisers. The Java service re-validates everything.
 *
 * Pure helpers are static so they can be unit tested without CodeIgniter
 * (tests/pipeline/run_tests.php).
 */
class Pipeline_guard
{
	const SESSION_KEY = 'pipeline_csrf_token';
	const HEADER = 'HTTP_X_PIPELINE_TOKEN';

	// Updated by Shawn Arakal Ã¢â‚¬â€ 2026-10-28 01:19 IST
	// Seconds allowed for a pipeline READ made while a CRM page is being rendered (lead add/edit/view, follow-up form,
	// stage settings). The default of Api::call_pipeline_api (20 s) stays for the AJAX calls and for writes.
	const PAGE_READ_TIMEOUT = 8;

	// Failure kinds of an Api::call_pipeline_api() result (failure_kind()).
	const KIND_UNAVAILABLE = 'unavailable';
	const KIND_WRITES_DISABLED = 'writes_disabled';
	const KIND_UNAUTHORIZED = 'unauthorized';
	const KIND_VALIDATION = 'validation';
	const KIND_CONFLICT = 'conflict';
	const KIND_ERROR = 'error';

	// Updated by Shawn Arakal Ã¢â‚¬â€ 2026-10-17 08:46 IST : demo mode removed; the pipeline pages always use the CRM data.

	/** Cache-busting version for the pipeline assets (newest mtime of the files, or '1'). */
	public static function asset_version($root = null)
	{
		$root = $root !== null ? $root : (defined('FCPATH') ? FCPATH : '');
		// Updated by Shawn Arakal Ã¢â‚¬â€ 2026-10-31 19:44 IST : + pipeline-dashboard.js.
		$files = array('assets/css/pipeline.css', 'assets/js/pipeline/pipeline-core.js', 'assets/js/pipeline/pipeline-ui.js',
			'assets/js/pipeline/pipeline-board.js', 'assets/js/pipeline/pipeline-stages.js', 'assets/js/pipeline/pipeline-dashboard.js');
		$v = 0;
		foreach ($files as $f) {
			$p = rtrim($root, '/\\') . '/' . $f;
			if (is_file($p)) {
				$v = max($v, (int) filemtime($p));
			}
		}
		return $v > 0 ? (string) $v : '1';
	}

	/** Returns the session token, creating it once per session. */
	public function token()
	{
		$CI =& get_instance();
		$token = $CI->session->userdata(self::SESSION_KEY);
		if (!is_string($token) || strlen($token) !== 64) {
			$token = bin2hex(random_bytes(32));
			$CI->session->set_userdata(self::SESSION_KEY, $token);
		}
		return $token;
	}

	/** True when the request carries the session token in the X-Pipeline-Token header. */
	public function verify()
	{
		$CI =& get_instance();
		$expected = $CI->session->userdata(self::SESSION_KEY);
		$given = isset($_SERVER[self::HEADER]) ? $_SERVER[self::HEADER] : '';
		return self::tokens_match($expected, $given);
	}

	public static function tokens_match($expected, $given)
	{
		return is_string($expected) && strlen($expected) === 64 && is_string($given) && hash_equals($expected, $given);
	}

	/** Sends a JSON response with the given HTTP status. */
	public function respond($http, array $payload)
	{
		$CI =& get_instance();
		$CI->output
			->set_status_header((int) $http)
			->set_content_type('application/json', 'utf-8')
			->set_header('Cache-Control: no-store')
			->set_output(json_encode($payload));
	}

	/** Converts an Api::call_pipeline_api() result to the browser envelope. */
	public function respond_api(array $res)
	{
		$payload = array(
			'status' => $res['ok'] ? 'Success' : 'Error',
			'code' => $res['code'],
			'message' => $res['message'],
		);
		if ($res['ok']) {
			$payload['data'] = $res['data'];
		}
		if (!empty($res['detail'])) {
			$payload['detail'] = $res['detail'];
		}
		$this->respond($res['ok'] ? 200 : self::browser_status($res['http']), $payload);
	}

	/** Maps backend status codes to what the browser should see. */
	public static function browser_status($http)
	{
		$http = (int) $http;
		if (in_array($http, array(400, 401, 403, 404, 409, 503), true)) {
			return $http;
		}
		return 502;
	}

	public function reject($http, $code, $message)
	{
		$this->respond($http, array('status' => 'Error', 'code' => $code, 'message' => $message));
	}

	// ------------------------------------------------------------ helpers

	public static function is_admin_role($role_id)
	{
		return in_array((string) $role_id, array((string) SUPER_ADMIN_ROLE_ID, (string) ADMIN_ROLE_ID), true);
	}

	// Updated by Shawn Arakal Ã¢â‚¬â€ 2026-10-28 01:19 IST
	/**
	 * Roles that may open the Lead Pipeline: every CRM role except Customer, and never an empty role.
	 * Same rule as the Java service (PipelineDao.resolveIdentity refuses USER_PERMISSIONID NULL and 5),
	 * checked here as well so a customer login gets the CRM's access-denied page instead of an empty board.
	 */
	public static function may_use_pipeline($role_id)
	{
		$r = is_scalar($role_id) ? trim((string) $role_id) : '';
		return $r !== '' && $r !== (string) CUSTOMER_ROLE_ID;
	}

	/**
	 * Kind of a failed Api::call_pipeline_api() result, so pages can tell the user what happened:
	 * the service is unavailable, stage writes are switched off, the caller lacks permission (or the lead
	 * is outside their scope: the service answers 404 so it does not reveal other leads), the request
	 * was not valid, or the record was changed by someone else.
	 */
	public static function failure_kind(array $res)
	{
		$code = isset($res['code']) ? (string) $res['code'] : '';
		$http = isset($res['http']) ? (int) $res['http'] : 0;
		if ($code === 'WRITES_DISABLED') {
			return self::KIND_WRITES_DISABLED;
		}
		if (in_array($code, array('AUTH', 'FORBIDDEN', 'CSRF', 'NOT_FOUND'), true) || in_array($http, array(401, 403, 404), true)) {
			return self::KIND_UNAUTHORIZED;
		}
		if ($code === 'VALIDATION' || $http === 400) {
			return self::KIND_VALIDATION;
		}
		if ($http === 409) {
			return self::KIND_CONFLICT;
		}
		if (in_array($code, array('NETWORK', 'NOT_DEPLOYED', 'BAD_RESPONSE', 'DB_UNAVAILABLE', 'SCHEMA_MISMATCH', 'DB_ERROR', 'SERVER_ERROR'), true)
				|| $http === 0 || $http >= 500) {
			return self::KIND_UNAVAILABLE;
		}
		return self::KIND_ERROR;
	}

	/** One plain sentence for the user by failure kind; the service's own message follows as the reason. */
	public static function failure_message(array $res)
	{
		$kind = self::failure_kind($res);
		$texts = array(
			self::KIND_UNAVAILABLE => 'The pipeline service is not available right now.',
			self::KIND_WRITES_DISABLED => 'Stage changes are not enabled on this server yet.',
			self::KIND_UNAUTHORIZED => 'You do not have permission for this pipeline action.',
			self::KIND_VALIDATION => 'The pipeline service did not accept the request.',
			self::KIND_CONFLICT => 'The record was changed by someone else.',
			self::KIND_ERROR => 'The pipeline request failed.',
		);
		$reason = isset($res['message']) ? trim((string) $res['message']) : '';
		if (!empty($res['timed_out'])) {
			$reason = 'No answer within the time limit.' . ($reason !== '' ? ' ' . $reason : '');
		}
		return $texts[$kind] . ($reason !== '' ? ' Reason: ' . $reason : '');
	}

	/** Trimmed string, truncated defensively; '' when missing. */
	public static function str($value, $max = 200)
	{
		if (!is_scalar($value)) {
			return '';
		}
		$v = trim((string) $value);
		return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
	}

	/** Digits-only id or ''. */
	public static function id($value)
	{
		$v = self::str($value, 20);
		return preg_match('/^[0-9]{1,18}$/', $v) ? $v : '';
	}

	/** Non-negative int with an upper bound. */
	public static function int_in_range($value, $min, $max, $default)
	{
		if (!is_scalar($value) || !preg_match('/^[0-9]{1,9}$/', (string) $value)) {
			return $default;
		}
		$v = (int) $value;
		return max($min, min($max, $v));
	}

	/** Board filter fields -> Java getBoard parameters (Java validates the values). */
	public static function board_params(array $post)
	{
		return array(
			'four' => self::str(isset($post['search']) ? $post['search'] : '', 100),
			'five' => self::str(isset($post['stage_id']) ? $post['stage_id'] : '', 50),
			'six' => self::id(isset($post['owner_id']) ? $post['owner_id'] : ''),
			'seven' => self::str(isset($post['priority']) ? $post['priority'] : '', 20),
			'eight' => self::str(isset($post['source']) ? $post['source'] : '', 30),
			'nine' => self::str(isset($post['crm_status']) ? $post['crm_status'] : '', 20),
			'ten' => self::str(isset($post['followup']) ? $post['followup'] : '', 20),
			'eleven' => self::str(isset($post['from_date']) ? $post['from_date'] : '', 10),
			'twelve' => self::str(isset($post['to_date']) ? $post['to_date'] : '', 10),
			'thirteen' => self::str(isset($post['sort']) ? $post['sort'] : '', 20),
			// Updated by Shawn Arakal Ã¢â‚¬â€ 2026-10-27 01:57 IST : follow-up planned on this date (YYYY-MM-DD).
			'fourteen' => self::str(isset($post['followup_date']) ? $post['followup_date'] : '', 10),
			'fifteen' => self::id(isset($post['lead_id']) ? $post['lead_id'] : ''),
			'limit' => self::int_in_range(isset($post['limit']) ? $post['limit'] : '', 1, 200, 100),
			'offset' => self::int_in_range(isset($post['offset']) ? $post['offset'] : '', 0, 1000000, 0),
		);
	}
}
