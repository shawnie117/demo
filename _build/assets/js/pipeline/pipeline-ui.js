/*
 * MI-Btrack Lead Pipeline – small UI helpers shared by the board and the stage settings page:
 * accessible Bootstrap 3 modals (focus in, Tab trap, focus return), toast, alerts.
 */
// Updated by Shawn Arakal — 2026-10-17 00:37 IST
(function (root) {
	'use strict';

	var P = root.MIPipeline;
	var ui = P.ui = {};

	var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

	function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }

	/**
	 * Opens a Bootstrap 3 modal, focuses `focusSel` (or the first control) when shown, keeps Tab
	 * inside the dialog and returns focus to `opener` (or fallback()) when it closes.
	 */
	ui.openModal = function ($m, opener, focusSel, fallback) {
		var el = $m[0];
		// Updated by Shawn Arakal — 2026-10-17 01:13 IST
		// Re-opening while the previous close is still animating would confuse Bootstrap's backdrop: wait for it.
		if (el._plHiding) {
			$m.one('hidden.bs.modal', function () { ui.openModal($m, opener, focusSel, fallback); });
			return;
		}
		el._plOpener = opener || root.document.activeElement;
		el._plFallback = fallback || null;
		if (!el._plBound) {
			el._plBound = true;
			// Updated by Shawn Arakal — 2026-10-27 21:23 IST
			// Bootstrap 3 race: closing a modal while its opening animation still runs leaves it visible but marked hidden,
			// so it can no longer be closed (seen when the follow-up form loads fast and Close is pressed at once).
			// A close request during the opening is held and carried out as soon as the modal is shown.
			$m.on('show.bs.modal', function (e) { if (!e.isDefaultPrevented()) { el._plShowing = true; } });
			$m.on('shown.bs.modal', function () {
				el._plShowing = false;
				if (el._plHideAfterShow) { el._plHideAfterShow = false; $m.modal('hide'); }
			});
			$m.on('hide.bs.modal', function (e) {
				if (el._plShowing && !e.isDefaultPrevented()) { e.preventDefault(); el._plHideAfterShow = true; }
			});
			$m.on('hide.bs.modal', function (e) { if (!e.isDefaultPrevented()) { el._plHiding = true; } });
			$m.on('hidden.bs.modal', function () { el._plHiding = false; });
			$m.on('shown.bs.modal', function () {
				var target = (el._plFocusSel && $m.find(el._plFocusSel).filter(function () { return visible(this) && !this.disabled; })[0]) ||
					$m.find('.modal-body').find(FOCUSABLE).filter(function () { return visible(this); })[0] ||
					$m.find('button.close')[0];
				if (target) { target.focus(); }
			});
			$m.on('hidden.bs.modal', function () {
				var o = el._plOpener;
				el._plOpener = null;
				if (o && root.document.body.contains(o) && visible(o)) { o.focus(); return; }
				var f = el._plFallback ? el._plFallback() : null;
				if (f) { f.focus(); }
			});
			$m.on('keydown', function (e) {
				if (e.key !== 'Tab' && e.keyCode !== 9) { return; }
				var items = $m.find(FOCUSABLE).filter(function () { return visible(this); });
				if (!items.length) { return; }
				var first = items[0], last = items[items.length - 1];
				if (e.shiftKey && root.document.activeElement === first) { e.preventDefault(); last.focus(); }
				else if (!e.shiftKey && root.document.activeElement === last) { e.preventDefault(); first.focus(); }
			});
		}
		el._plFocusSel = focusSel || null;
		$m.modal('show');
	};

	/** Non-blocking status message (theme alert, role=status). */
	ui.toast = function ($t, text, kind) {
		var el = $t[0];
		$t.attr('class', 'alert pl-toast alert-' + (kind || 'success')).find('.pl-toast-text').text(text);
		$t.show();
		clearTimeout(el._plTimer);
		el._plTimer = setTimeout(function () { $t.fadeOut(200); }, 5000);
	};

	/** Shows/hides a theme alert box; message is plain text. */
	ui.alert = function ($a, text, kind) {
		if (!text) { $a.hide().empty(); return; }
		$a.attr('class', 'alert alert-' + (kind || 'danger') + ' pl-alert').text(text).show();
	};

	/** Reads the JSON config rendered by the PHP view. */
	ui.config = function (id) {
		var el = root.document.getElementById(id);
		if (!el) { return null; }
		try { return JSON.parse(el.textContent || el.innerText || '{}'); } catch (e) { return null; }
	};

	// Updated by Shawn Arakal — 2026-10-17 08:46 IST : demo failure simulation (?pipeline_demo_fail=) removed.

	// Updated by Shawn Arakal — 2026-10-28 01:21 IST
	/** Reloads the page (the server renders the data again). A separate function so the offline tests can replace it. */
	ui.reload = function () { root.location.reload(); };

	/** Runs fn once jQuery + Bootstrap (loaded by the CRM footer after the view) are available. */
	ui.whenReady = function (fn) {
		function go() {
			var $ = root.jQuery;
			if (!$ || !$.fn || !$.fn.modal) { fn(null); return; }
			fn($);
		}
		if (root.document.readyState === 'complete') { go(); } else { root.addEventListener('load', go); }
	};
})(window);
