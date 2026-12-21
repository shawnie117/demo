/*
 * MI-Btrack Lead Pipeline – board page (views/leads/lead_pipeline.php).
 * All data comes from the existing PHP endpoints (session identity -> Java /rest/pipeline -> Oracle).
 * On any failure the board shows the error and a retry; it never shows substitute data.
 */
// Updated by Shawn Arakal — 2026-10-17 00:37 IST
// Updated by Shawn Arakal — 2026-10-17 08:46 IST : demo mode removed; moves are offered only when the
// service reports writes_enabled (Move buttons / drag and drop hidden otherwise, with a notice).
// Updated by Shawn Arakal — 2026-10-27 02:35 IST : redesigned board (supplied design, same theme):
//   header search (debounced) + Filters panel applied with Apply / Enter, Stage View (single stage; on phones the
//   stage selector with stage chips), 6 summary cards from summary.totals, numbered stage columns with icon / count /
//   value and footer links, compact cards with a keyboard-operable action menu (replaces the Move button),
//   Add Follow-up / Add Note through the CRM's own follow-up form, "Update Lead Stage" dialog (remark always
//   required, final amount + won date for Won), Won next steps notice, report sections and a dynamic stage legend.
// Updated by Shawn Arakal — 2026-10-31 14:57 IST
//   No price logic for now: no final amount for Won, no "Won amount" key figure / outcome column / history text.
//   The confirmation shows lead, current stage and "Moving to". Horizontal scrolling: a scrollbar above the columns
//   kept in step with the board's own (bottom) scrollbar, auto-scroll at the board edges while dragging a card, and
//   on phones the stage chips scroll the board to a column (all columns stay side by side).
// Updated by Shawn Arakal — 2026-10-31 18:59 IST
//   Column height follows the window (fitColumns); the board no longer scrolls down into blank space.
// Updated by Shawn Arakal — 2026-10-31 19:40 IST
//   Hooks for the dashboard view (pipeline-dashboard.js): 'pl:loaded' / 'pl:failed' events on #pl_board_root, S.reports,
//   and filters() in the returned object. The board itself behaves as before.
(function (root) {
	'use strict';

	var P = root.MIPipeline;
	var util = P.util, rules = P.rules, ui = P.ui;
	var esc = util.esc;
	var UNSTAGED = '__unstaged__';
	var PAGE_DEFAULT = 100;
	var MOVE_FIELDS = '#pl_move_target, #pl_move_reason, #pl_move_remarks';

	function parseQueryLeadId() {
		var s = String((root.location && root.location.search) || '');
		if (!s) { return ''; }
		var m = /[?&]lead_id=([0-9]{1,18})(?:&|$)/.exec(s);
		if (m) { return m[1]; }
		m = /[?&]id=([^&]+)/.exec(s);
		if (m) {
			try {
				var dec = root.atob(decodeURIComponent(m[1].replace(/\+/g, ' ')));
				if (/^[0-9]{1,18}$/.test(dec)) { return dec; }
			} catch (e) {}
		}
		return '';
	}

	P.mountBoard = function ($, cfg, adapter) {
		var PAGE = cfg.pageSize > 0 ? cfg.pageSize : PAGE_DEFAULT;
		var urls = cfg.urls || {};
		var initLeadId = (cfg.leadId && /^[0-9]{1,18}$/.test(String(cfg.leadId))) ? String(cfg.leadId) : parseQueryLeadId();
		var S = { stages: [], byId: {}, leads: [], leadById: {}, summary: null, total: 0, hasMore: false, loading: false, seq: 0,
			reasons: P.REASONS, outcomes: false, writes: false, canManage: false, isAdmin: !!cfg.isAdmin, ownerFilter: !!cfg.isAdmin, move: null, saving: false,
			focusLead: null, focusAfter: null, loadedOnce: false, applied: null, cols: [], meta: {}, view: '', pick: '', menu: null, formSeq: 0,
			leadId: initLeadId, leadScrolled: false };

		var $root = $('#pl_board_root'), $alert = $('#pl_alert'), $notice = $('#pl_notice'), $board = $('#board_columns_container'), $wrap = $('#board_wrapper');
		var $hbar = $('#pl_hscroll'), $hbarInner = $('#pl_hscroll_inner'); // Updated by Shawn Arakal — 2026-10-31 14:57 IST
		var $more = $('#pl_loadmore'), $empty = $('#pl_empty'), $toast = $('#pl_toast'), $status = $('#pl_status'), $tabs = $('#pl_stage_tabs');
		var $move = $('#pl_move_modal'), $detail = $('#pl_detail_modal'), $form = $('#pl_form_modal'), $panel = $('#pl_filters');

		function domId(prefix, id) { return prefix + String(id).replace(/[^A-Za-z0-9_-]/g, '_'); }
		function heading() { return root.document.getElementById('pl_board_heading'); }
		function b64(v) { try { return root.btoa(String(v)); } catch (e) { return ''; } }
		function leadName(l) { return l.name || ('Lead #' + l.id); }
		function isShown(el) { return !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length)); }
		function todayIso() { return util.isoDate(new Date()); }

		function showError(e) {
			if (e && e.code === 'SESSION') {
				$alert.attr('class', 'alert alert-danger pl-alert').empty()
					.append($('<span>').text(e.message + ' '))
					.append($('<a href="#" class="alert-link">Reload the page</a>').on('click', function (ev) { ev.preventDefault(); root.location.reload(); }))
					.show();
				return;
			}
			ui.alert($alert, e ? e.message : '', 'danger');
		}

		// ------------------------------------------------------------- filters

		/** Filter-panel values (applied with Apply / Enter, not on every change). */
		function readPanel() {
			return {
				owner_id: S.ownerFilter ? ($('#f_owner').val() || '') : '', source: $('#f_source').val() || '', priority: $('#f_priority').val() || '',
				stage_id: $('#f_stage').val() || '', followup: $('#f_followup').val() || '', followup_date: $('#f_followup_date').val() || '',
				from_date: $('#f_from').val() || '', to_date: $('#f_to').val() || '', crm_status: $('#f_crm_status').val() || '',
				sort: $('#f_sort').val() || 'newest'
			};
		}
		/** Request filters: the applied panel values + the header search (which applies as you type). */
		function filters() {
			var f = {}, k;
			for (k in S.applied) { if (S.applied.hasOwnProperty(k)) { f[k] = S.applied[k]; } }
			f.search = $.trim($('#f_search').val() || '');
			if (S.leadId) { f.lead_id = S.leadId; }
			return f;
		}
		function filtersActive() {
			var f = filters();
			return !!(f.search || f.lead_id || rules.activeFilterCount(f));
		}
		function filterCount() {
			var n = rules.activeFilterCount(S.applied);
			$('#pl_filters_count').html(n ? n + '<span class="sr-only"> active</span>' : '').toggle(n > 0);
		}
		function dateError(on) {
			$('#f_from, #f_to').attr('aria-invalid', on ? 'true' : null);
			$('#f_from, #f_to').closest('.pl-field').toggleClass('has-error', !!on);
		}
		function applyPanel() {
			var p = readPanel();
			if (p.from_date && p.to_date && p.from_date > p.to_date) {
				dateError(true);
				showError({ message: '"Created from" cannot be after "Created to".' });
				$('#f_from').focus();
				return;
			}
			dateError(false);
			S.applied = p;
			filterCount();
			load(true);
		}
		function stripLeadUrlParams() {
			if (!root.history || !root.history.replaceState || !root.location) { return; }
			try {
				var q = String(root.location.search || '');
				if (!/[?&](id|lead_id)=/.test(q)) { return; }
				var clean = q.replace(/([?&])(id|lead_id)=[^&]*&?/g, '$1').replace(/[?&]$/, '');
				root.history.replaceState(null, '', root.location.pathname + clean + (root.location.hash || ''));
			} catch (e) {}
		}
		function renderLeadBanner() {
			var $b = $('#pl_lead_filter_banner');
			if (!$b.length) { return; }
			if (!S.leadId) { $b.hide(); $('#pl_lead_history_btn').hide(); return; }
			var lead = S.leadById[S.leadId] || (S.leads.length === 1 ? S.leads[0] : null);
			var txt;
			if (lead) {
				txt = 'Showing only pipeline data for Lead #' + lead.id + (lead.name ? ' \u2014 ' + lead.name : '') + '.';
				$('#pl_lead_history_btn').show();
			} else if (S.loadedOnce) {
				txt = 'Showing pipeline filtered to Lead #' + S.leadId + ' (no matching lead found with current filters).';
				$('#pl_lead_history_btn').hide();
			} else {
				txt = 'Showing only pipeline data for Lead #' + S.leadId + '.';
				$('#pl_lead_history_btn').hide();
			}
			$('#pl_lead_filter_text').text(txt);
			$b.css('display', 'flex');
		}
		function clearLeadFilter() {
			S.leadId = '';
			S.leadScrolled = false;
			stripLeadUrlParams();
			renderLeadBanner();
			load(true);
		}
		function clearFilters() {
			$panel[0].reset();
			$('#f_sort').val('newest');
			$('#f_search').val('');
			dateError(false);
			S.leadId = '';
			S.leadScrolled = false;
			stripLeadUrlParams();
			renderLeadBanner();
			S.applied = readPanel();
			S.view = ''; S.pick = '';
			$('#pl_stage_view').val('');
			filterCount();
			load(true);
		}
		function togglePanel(open) {
			var show = typeof open === 'boolean' ? open : !$panel.is(':visible');
			$panel.toggle(show);
			$('#pl_filters_toggle').attr('aria-expanded', show ? 'true' : 'false');
			if (show) { $panel.find('select, input').filter(':visible').first().focus(); }
		}

		// ---------------------------------------------------------------- load

		function busy(on) {
			$wrap.attr('aria-busy', on ? 'true' : 'false');
			$('#pl_refresh_icon').toggleClass('fa-spin', !!on);
		}

		function load(reset) {
			if (S.loading && !reset) { return; }
			var seq = ++S.seq;
			S.loading = true;
			busy(true);
			var f = filters();
			if (f.from_date && f.to_date && f.from_date > f.to_date) {
				S.loading = false; busy(false);
				showError({ message: '"Created from" cannot be after "Created to".' });
				return;
			}
			if (reset && !S.loadedOnce) {
				$board.html('<div class="pl-state" role="status"><i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Loading pipeline\u2026</div>');
			}
			if (!reset) { $('#pl_more').prop('disabled', true).text('Loading\u2026'); }
			adapter.getBoard(f, { limit: PAGE, offset: reset ? 0 : S.leads.length }).then(function (d) {
				if (seq !== S.seq) { return; }
				showError(null);
				// A conflict message ("moved by someone else") must survive the reload it triggered.
				if (S.pendingNotice) { ui.alert($alert, S.pendingNotice, 'warning'); S.pendingNotice = null; }
				apply(d, reset);
			}, function (e) {
				if (seq !== S.seq) { return; }
				showError(e);
				if (reset) {
					closeMenu(false);
					S.leads = []; S.leadById = {}; S.summary = null; S.total = 0;
					$board.html('<div class="pl-state pl-state-error"><i class="fa fa-exclamation-triangle" aria-hidden="true"></i> The pipeline could not be loaded. ' +
						'<button type="button" class="btn btn-default btn-sm" data-action="retry">Try again</button></div>');
					$empty.hide(); $more.empty(); $tabs.empty();
					renderKpis();
					S.reports = null;
					$root.trigger('pl:failed', [e]); // Updated by Shawn Arakal — 2026-10-31 19:40 IST : the dashboard shows the reason too
				} else {
					renderMore();
				}
			}).then(function () {
				if (seq === S.seq) { S.loading = false; busy(false); }
			});
		}

		function apply(d, reset) {
			S.loadedOnce = true;
			S.stages = d.stages || [];
			S.byId = {};
			$.each(S.stages, function (i, s) { S.byId[s.id] = s; });
			S.reasons = d.reasons || P.REASONS;
			S.outcomes = !!d.outcomes_enabled;
			S.writes = d.writes_enabled === true;
			S.canManage = !!d.can_manage;
			// Updated by Shawn Arakal — 2026-10-27 21:49 IST : Salesperson filter for admins and team managers (server decides).
			S.ownerFilter = d.owner_filter === undefined ? S.isAdmin : !!d.owner_filter;
			S.summary = d.summary || null;
			S.total = d.total || 0;
			S.hasMore = !!d.has_more;
			if (reset) { S.leads = []; S.leadById = {}; }
			$.each(d.leads || [], function (i, l) { if (!S.leadById[l.id]) { S.leads.push(l); S.leadById[l.id] = l; } });
			fillStageFilter();
			if (d.owners) { fillOwnerFilter(d.owners); }
			var notes = [];
			if (!S.stages.length) {
				notes.push(S.canManage ? 'No pipeline stages exist yet. Create them in Pipeline Stages.' : 'No pipeline stages exist yet. Ask an admin to set them up.');
			}
			if (!S.writes) {
				notes.push('Moving leads between stages is not enabled on this server yet, so the board is read-only. Leads, stages and totals shown here are from the CRM.');
			} else if (!S.outcomes) {
				notes.push('Won / Lost / Junk moves are disabled until the pending database update (V001) is applied.');
			}
			if (notes.length) { $notice.text(notes.join(' ')).show(); } else { $notice.hide().empty(); }
			render();
			renderLeadBanner();
			if (S.leadId && !S.leadScrolled && !S.view && S.leads.length) {
				var targetLead = S.leadById[S.leadId] || S.leads[0];
				if (targetLead) {
					S.leadScrolled = true;
					var targetColId = targetLead.stage_id || UNSTAGED;
					var colEl = $board.find('.pl-col').filter(function () { return this.getAttribute('data-stage-id') === targetColId; })[0];
					if ($wrap[0] && colEl) {
						var wr = $wrap[0].getBoundingClientRect(), cr = colEl.getBoundingClientRect();
						if (cr.right > wr.right || cr.left < wr.left) { scrollToColumn(targetColId); }
					}
				}
			}
			renderKpis();
			renderSummaryReports();
			if (d.reports) { S.reports = d.reports; renderReports(d.reports); } // Updated by Shawn Arakal — 2026-10-31 19:40 IST : kept for the dashboard
			$status.text('Showing ' + S.leads.length + ' of ' + S.total + ' leads.');
			// Updated by Shawn Arakal — 2026-10-31 19:40 IST : tells the dashboard (pipeline-dashboard.js) that new data arrived.
			$root.trigger('pl:loaded', [reset]);
		}

		function fillStageFilter() {
			var cur = $('#f_stage').val();
			var html = '<option value="">All stages</option>';
			$.each(S.stages, function (i, s) { html += '<option value="' + esc(s.id) + '">' + esc(s.name) + (s.status !== 'Active' ? ' (deactivated)' : '') + '</option>'; });
			$('#f_stage').html(html).val(S.byId[cur] ? cur : '');
		}

		function fillOwnerFilter(owners) {
			if (!S.ownerFilter) { $('#f_owner_wrap').hide(); return; }
			var cur = $('#f_owner').val();
			var html = '<option value="">All salespersons</option>';
			$.each(owners, function (i, o) { html += '<option value="' + esc(o.id) + '">' + esc(o.name || ('User ' + o.id)) + '</option>'; });
			$('#f_owner').html(html).val(cur || '');
			$('#f_owner_wrap').show();
		}

		/** Stage View: All stages or one column (board order, server names). */
		function fillStageView() {
			var html = '<option value="">All stages</option>', found = false;
			$.each(S.cols, function (i, s) {
				var m = S.meta[s.id] || {};
				if (s.id === S.view) { found = true; }
				html += '<option value="' + esc(s.id) + '">' + (m.num ? m.num + '. ' : '') + esc(s.name) + '</option>';
			});
			if (!found) { S.view = ''; }
			$('#pl_stage_view').html(html).val(S.view);
		}

		// -------------------------------------------------------------- render

		function stageCount(id) {
			var r = { count: 0, overdue: 0 };
			$.each(S.summary ? S.summary.stages : [], function (i, x) {
				if ((x.stage_id || UNSTAGED) === id) { r.count += x.count; r.overdue += x.overdue_followups || 0; }
			});
			return r;
		}

		function catTag(s) {
			if (s.virtual) { return '<span class="pl-tag pl-tag-off">No stage</span>'; }
			var t = '';
			if (s.category === 'won') { t += '<span class="pl-tag pl-tag-won"><i class="fa fa-trophy" aria-hidden="true"></i> Won</span>'; }
			if (s.category === 'lost') { t += '<span class="pl-tag pl-tag-lost"><i class="fa fa-times-circle" aria-hidden="true"></i> Lost</span>'; }
			if (s.category === 'junk') { t += '<span class="pl-tag pl-tag-junk"><i class="fa fa-ban" aria-hidden="true"></i> Junk</span>'; }
			if (s.status !== 'Active') { t += '<span class="pl-tag pl-tag-off">Deactivated</span>'; }
			return t;
		}

		function render() {
			closeMenu(false);
			var cols = S.cols = rules.columns(S.stages, S.summary, { hideEmpty: filtersActive() });
			S.meta = rules.columnMeta(cols);
			fillStageView();
			renderLegend();
			$root.toggleClass('pl-view-single', !!S.view);
			$('.pl-board-tools', $root).toggle(cols.length > 0);
			if (!S.stages.length && !cols.length) {
				$board.html('<div class="pl-state"><i class="fa fa-columns" aria-hidden="true"></i> No stages to show.' +
					(S.canManage && urls.stages ? ' <a class="btn btn-success btn-sm" href="' + esc(urls.stages) + '">Set up pipeline stages</a>' : '') + '</div>');
				$empty.hide(); $more.empty(); $tabs.empty();
				return;
			}
			if (S.total === 0) {
				$empty.find('.pl-empty-text').text(filtersActive() ? 'No leads match the current filters.' : 'There are no leads to show yet.');
				$empty.find('[data-action=clear]').toggle(filtersActive());
				$empty.show();
			} else {
				$empty.hide();
			}
			var byCol = rules.groupByColumn(S.leads);
			var cur = rules.currentColumn(cols, S.view, S.pick);
			var html = '';
			$.each(cols, function (i, s) { html += column(s, byCol[s.id] || [], cur); });
			$board.html(html).toggleClass('pl-single', !!S.view);
			renderTabs(cur);
			renderMore();
			layout(); // Updated by Shawn Arakal — 2026-10-31 18:59 IST : top scrollbar + column height
			restoreFocus();
		}

		// Updated by Shawn Arakal — 2026-10-31 14:57 IST
		// Horizontal scrolling. The board (#board_wrapper) scrolls sideways when its columns are wider than the screen; its
		// own scrollbar is under the columns, often below the window. #pl_hscroll is a second scrollbar above the columns,
		// as wide as the board's content, shown only while the board overflows, and kept at the same position both ways.
		function syncScrollbar() {
			var w = $wrap[0], bar = $hbar[0];
			if (!w || !bar) { return; }
			var overflow = w.scrollWidth > w.clientWidth + 1;
			$hbarInner.css('width', w.scrollWidth + 'px');
			$hbar.toggleClass('pl-hscroll-on', overflow);
			$root.toggleClass('pl-board-overflow', overflow);
			if (overflow && bar.scrollLeft !== w.scrollLeft) { bar.scrollLeft = w.scrollLeft; }
		}

		// Updated by Shawn Arakal — 2026-10-31 18:59 IST
		// Column height follows the window (CSS variable --pl-col-max, read by .pl-col): window height minus the CRM's fixed
		// header and footer and minus what belongs to the board below and above the columns (pan buttons, top scrollbar, the
		// board's own scrollbar, "Load more"). With the board at the top of the window, its columns, scrollbar and "Load more"
		// then fit on one screen at any window size or zoom. Each column stays as short as its cards; a longer list scrolls
		// inside its column. At least 280 px, so a column always shows its header and one card.
		function fixedHeight(sel, edge) {
			var el = root.document.querySelector(sel);
			if (!el || !root.getComputedStyle) { return 0; }
			var cs = root.getComputedStyle(el);
			return cs.position === 'fixed' && cs.display !== 'none' && cs.visibility !== 'hidden' && cs[edge] !== 'auto' ? el.offsetHeight : 0;
		}
		function outer($el) { return $el.length && $el.is(':visible') ? $el.outerHeight(true) : 0; }
		function fitColumns() {
			var w = $wrap[0], vh = root.innerHeight || root.document.documentElement.clientHeight || 0;
			if (!w || !vh || !$root[0].style.setProperty) { return; }
			var pad = parseFloat(root.getComputedStyle ? root.getComputedStyle(w).paddingBottom : 0) || 0;
			var below = (w.offsetHeight - w.clientHeight) + pad + outer($more);
			var above = outer($('.pl-board-tools', $root)) + outer($hbar);
			var avail = vh - fixedHeight('.page-header.navbar-fixed-top', 'top') - fixedHeight('.page-footer', 'bottom') - above - below - 12;
			// Phones: at most 75 % of the screen, so a swipe beside a column still scrolls the page.
			if ((root.innerWidth || 0) < 768) { avail = Math.min(avail, vh * 0.75); }
			var px = Math.max(280, Math.floor(avail));
			if (S.colMax !== px) { S.colMax = px; $root[0].style.setProperty('--pl-col-max', px + 'px'); }
		}
		function layout() { syncScrollbar(); fitColumns(); }

		/** Scrolls the board so that a column starts at the left edge (phones: stage chips; keeps the other columns). */
		function scrollToColumn(id) {
			var w = $wrap[0];
			var col = $board.find('.pl-col').filter(function () { return this.getAttribute('data-stage-id') === id; })[0];
			if (!w || !col) { return; }
			w.scrollLeft = Math.max(0, col.getBoundingClientRect().left - w.getBoundingClientRect().left + w.scrollLeft);
		}

		function scrollMotion() { return !(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'smooth' : 'auto'; }

		function restoreFocus() {
			var target = null;
			if (S.focusLead) {
				target = menuButton(S.focusLead);
				S.focusLead = null;
				(isShown(target) ? target : heading()).focus();
			} else if (S.focusAfter) {
				target = $board.find('.pl-col[data-stage-id="' + S.focusAfter + '"] [data-action=viewall]')[0];
				S.focusAfter = null;
				if (isShown(target)) { target.focus(); }
			}
		}

		function column(s, leads, cur) {
			var t = stageCount(s.id), shown = leads.length, m = S.meta[s.id] || { num: '', icon: 'fa-circle-o' };
			var droppable = S.writes && !s.virtual && s.status === 'Active';
			var hid = domId('pl-col-h-', s.id);
			var color = s.virtual ? '#94a3b8' : util.color(s.color);
			var cls = 'pl-col' + (s.category !== 'open' ? ' pl-col-' + s.category : '') + (s.status !== 'Active' ? ' pl-col-off' : '') + (droppable ? '' : ' pl-col-nodrop') +
				(s.id === cur ? ' pl-col-current' : '') + (S.view && S.view !== s.id ? ' pl-col-hidden' : '');
			var h = '<section class="' + cls + '" data-stage-id="' + esc(s.id) + '" data-droppable="' + (droppable ? '1' : '0') + '" aria-labelledby="' + hid + '">' +
				'<header class="pl-col-head" style="border-top-color:' + color + ';">' +
				'<div class="pl-col-title">' +
				(m.num ? '<span class="pl-col-num" aria-hidden="true">' + m.num + '</span>' : '') +
				'<span class="pl-col-icon" style="color:' + color + ';" aria-hidden="true"><i class="fa ' + m.icon + '"></i></span>' +
				'<h3 id="' + hid + '">' + (m.num ? '<span class="sr-only">Stage ' + m.num + ': </span>' : '') + esc(s.name) + '</h3>' +
				'<span class="badge pl-col-count" title="Leads in this stage (all pages)">' + t.count + '<span class="sr-only"> leads</span></span></div>' +
				// Updated by Shawn Arakal — 2026-10-30 01:24 IST : no lead value here (the CRM records no lead amount, so it was always ₹0).
				(catTag(s) ? '<div class="pl-col-sub">' + catTag(s) + '</div>' : '') +
				(shown < t.count ? '<div class="pl-col-partial">Showing ' + shown + ' of ' + t.count + '</div>' : '') +
				'</header><div class="pl-col-body" data-stage-id="' + esc(s.id) + '">';
			if (!shown) { h += '<div class="pl-col-empty">No leads here</div>'; }
			$.each(leads, function (j, l) { h += card(l); });
			h += '</div><footer class="pl-col-foot">';
			if (urls.addLead && !s.virtual && s.category === 'open' && s.status === 'Active') {
				h += '<a class="pl-col-link" href="' + esc(urls.addLead) + '"><i class="fa fa-plus" aria-hidden="true"></i> Add Lead<span class="sr-only"> (opens the Add Lead form)</span></a>';
			}
			// Start: added by anjali on 8/12/26
			h += '<button type="button" class="pl-col-link pl-col-download" data-action="download" data-stage-id="' + esc(s.id) + '"' +
				(t.count === 0 ? ' disabled' : '') + ' aria-label="Download leads in ' + esc(s.name) + '"><i class="fa fa-download" aria-hidden="true"></i> Download</button>';
			// End: added by anjali on 8/12/26
			if (S.view === s.id) {
				h += '<button type="button" class="pl-col-link pl-col-viewall" data-action="viewall" data-stage-id="">Show all stages</button>';
			} else {
				h += '<button type="button" class="pl-col-link pl-col-viewall" data-action="viewall" data-stage-id="' + esc(s.id) + '" aria-label="View all leads in ' + esc(s.name) + '">View All</button>';
			}
			return h + '</footer></section>';
		}

		// Start: added by anjali on 8/12/26
		// ----------------------------------------------------------- download

		function csvCell(v) {
			var s = String(v === null || v === undefined ? '' : v);
			return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
		}

		function buildStageCsv(stage, leads) {
			var stageName = stage ? stage.name : 'Not staged';
			var today = todayIso();
			var headers = ['Lead Name', 'Company', 'Contact Person', 'Mobile', 'Email', 'Stage', 'Priority', 'Source', 'Salesperson', 'CRM Status', 'Created On', 'Next Follow-up', 'Follow-ups'];
			var lines = [headers.map(csvCell).join(',')];
			$.each(leads, function (i, l) {
				var fu = rules.followupText(l.followup, today);
				var f = l.followup || {};
				var row = [
					leadName(l),
					l.company || '',
					l.contact_person || '',
					l.contact || '',
					l.email || '',
					stageName,
					l.priority || '',
					util.sourceLabel(l.source || 'MANUAL'),
					l.owner_name || '',
					util.statusLabel(l.crm_status),
					util.fmtDate(l.created_on),
					fu.text || '',
					(f.count === undefined || f.count === null) ? '' : String(f.count)
				];
				lines.push(row.map(csvCell).join(','));
			});
			return '\uFEFF' + lines.join('\r\n');
		}

		function triggerCsvDownload(filename, csv) {
			var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
			if (root.navigator && typeof root.navigator.msSaveOrOpenBlob === 'function') {
				root.navigator.msSaveOrOpenBlob(blob, filename);
				return;
			}
			var url = (root.URL || root.webkitURL).createObjectURL(blob);
			var a = root.document.createElement('a');
			a.href = url;
			a.download = filename;
			a.style.display = 'none';
			root.document.body.appendChild(a);
			a.click();
			setTimeout(function () {
				root.document.body.removeChild(a);
				(root.URL || root.webkitURL).revokeObjectURL(url);
			}, 100);
		}

		function fetchAllStageLeads(stageId) {
			if (!S.hasMore) {
				return Promise.resolve($.grep(S.leads, function (l) {
					return (l.stage_id || UNSTAGED) === stageId;
				}));
			}
			var f = filters();
			if (stageId !== UNSTAGED) { f.stage_id = stageId; }
			var collected = [], seen = {}, offset = 0, limit = 200;
			function nextPage() {
				return adapter.getBoard(f, { limit: limit, offset: offset }).then(function (d) {
					var batch = d.leads || [];
					$.each(batch, function (i, l) {
						if (!seen[l.id]) {
							seen[l.id] = true;
							if ((l.stage_id || UNSTAGED) === stageId) { collected.push(l); }
						}
					});
					offset += batch.length;
					if (d.has_more && batch.length > 0 && offset < 20000) {
						return nextPage();
					}
					return collected;
				});
			}
			return nextPage();
		}

		function downloadStage(stageId, btn) {
			var $btn = $(btn);
			if ($btn.prop('disabled')) { return; }
			var stage = null;
			$.each(S.cols, function (i, c) { if (c.id === stageId) { stage = c; return false; } });
			var origHtml = $btn.html();
			$btn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Downloading\u2026');
			fetchAllStageLeads(stageId).then(function (leads) {
				if (!leads.length) {
					ui.toast($toast, 'No leads to download in "' + (stage ? stage.name : 'Not staged') + '".');
					return;
				}
				var safeName = String((stage ? stage.name : 'Not_staged') || 'stage').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'stage';
				var filename = 'leads_' + safeName + '_' + todayIso() + '.csv';
				triggerCsvDownload(filename, buildStageCsv(stage, leads));
				ui.toast($toast, 'Downloaded ' + leads.length + ' lead' + (leads.length === 1 ? '' : 's') + ' from "' + (stage ? stage.name : 'Not staged') + '".');
			}, function (e) {
				showError(e);
			}).then(function () {
				$btn.prop('disabled', false).html(origHtml);
			});
		}
		// End: added by anjali on 8/12/26

		function renderMore() {
			var remaining = S.total - S.leads.length;
			if (S.total === 0) { $more.empty(); return; }
			$more.html('<span>Showing ' + S.leads.length + ' of ' + S.total + ' leads.</span> ' +
				(S.hasMore ? '<button type="button" class="btn btn-default btn-sm" id="pl_more">Load ' + Math.min(PAGE, remaining) + ' more</button>' : ''));
		}

		/** Stage chips (phones, "All stages"): pick which single column is shown. */
		function renderTabs(cur) {
			var h = '';
			$.each(S.cols, function (i, s) {
				var m = S.meta[s.id] || {}, on = s.id === cur;
				h += '<button type="button" class="pl-tab' + (on ? ' pl-tab-on' : '') + '" data-action="tab" data-stage-id="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
					'<span class="pl-tab-dot" style="background:' + (s.virtual ? '#94a3b8' : util.color(s.color)) + ';" aria-hidden="true"></span>' +
					(m.num ? m.num + ' ' : '') + esc(s.name) + ' <span class="pl-tab-count">' + stageCount(s.id).count + '<span class="sr-only"> leads</span></span></button>';
			});
			$tabs.html(h);
		}

		function pickColumn(id) {
			S.pick = id;
			var cur = rules.currentColumn(S.cols, S.view, S.pick);
			$board.find('.pl-col').each(function () { $(this).toggleClass('pl-col-current', this.getAttribute('data-stage-id') === cur); });
			$tabs.find('.pl-tab').each(function () {
				var on = this.getAttribute('data-stage-id') === cur;
				$(this).toggleClass('pl-tab-on', on).attr('aria-pressed', on ? 'true' : 'false');
			});
			var s = S.byId[cur];
			$status.text('Showing ' + (s ? s.name : 'Not staged') + '.');
			scrollToColumn(cur); // Updated by Shawn Arakal — 2026-10-31 14:57 IST : the other columns stay; the board scrolls to it
		}

		function setView(id, focusCol) {
			S.view = id || '';
			S.pick = '';
			$('#pl_stage_view').val(S.view);
			S.focusAfter = focusCol || null;
			render();
			var s = S.byId[S.view];
			$status.text(S.view ? 'Showing only ' + (s ? s.name : 'Not staged') + '.' : 'Showing all stages.');
		}

		function renderLegend() {
			var items = rules.legend(S.stages, S.meta), h = '';
			$.each(items, function (i, it) {
				h += '<li><span class="pl-legend-dot" style="background:' + it.color + ';" aria-hidden="true"></span>' +
					(it.num ? '<span class="pl-legend-num">' + it.num + '</span> ' : '') + esc(it.name) + '</li>';
			});
			$('#pl_legend').html(h || '<li class="pl-legend-empty">No active stages yet.</li>');
		}

		// Updated by Shawn Arakal — 2026-10-27 21:49 IST
		// A lead can be moved when writes are on and the server marks it can_move (admins, or the lead's owner; a manager's
		// team leads are view only). Older services send no flag: then the server alone decides.
		function canMove(l) { return S.writes && !!l && l.can_move !== false; }

		function card(l) {
			var fu = rules.followupText(l.followup, todayIso());
			var p = util.lower(l.priority);
			var name = leadName(l);
			var nid = domId('pl-card-n-', l.id);
			var tel = util.telHref(l.contact);
			var meta = function (icon, label, v) {
				return '<div class="pl-card-meta"><i class="fa ' + icon + '" aria-hidden="true"></i> <span class="sr-only">' + label + '</span>' + esc(v) + '</div>';
			};
			var tags = '';
			if (l.crm_status && l.crm_status !== 'Active') { tags += '<span class="pl-chip pl-chip-status"><span class="sr-only">CRM status: </span>' + esc(util.statusLabel(l.crm_status)) + '</span>'; }
			if (!l.is_staged) { tags += '<span class="pl-chip pl-chip-unstaged">Not staged</span>'; }
			// Start: added by anjali on 8/12/26
			return '<article class="pl-card' + (l.priority ? '' : ' pl-card-noprio') + '" draggable="' + (canMove(l) ? 'true' : 'false') + '" data-lead-id="' + esc(l.id) + '" aria-labelledby="' + nid + '">' +
				'<div class="pl-card-top">' +
				(l.priority ? '<span class="pl-prio pl-prio-' + esc(p) + '">' + esc(l.priority) + '<span class="sr-only"> priority</span></span>' : '') +
				'<span class="pl-card-top-r">' +
				// '<span class="pl-card-id">#' + esc(l.id) + '</span>' +
				// End: added by anjali on 8/12/26
				'<button type="button" class="pl-card-menu-btn" data-action="menu" data-lead-id="' + esc(l.id) + '" aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ' + esc(name) + '">' +
				'<i class="fa fa-ellipsis-v" aria-hidden="true"></i></button></span></div>' +
				'<button type="button" class="pl-card-name" id="' + nid + '" data-action="details" data-lead-id="' + esc(l.id) + '">' + esc(name) + '</button>' +
				(l.company ? meta('fa-building-o', 'Company: ', l.company) : '') +
				(l.contact_person ? meta('fa-user', 'Contact person: ', l.contact_person) : '') +
				(l.contact ? (tel ? '<div class="pl-card-meta"><a class="pl-card-tel" href="' + esc(tel) + '" aria-label="Call ' + esc(l.contact) + ' (' + esc(name) + ')">' +
					'<i class="fa fa-phone" aria-hidden="true"></i> ' + esc(l.contact) + '</a></div>' : meta('fa-phone', 'Mobile: ', l.contact)) : '') +
				// Updated by Shawn Arakal — 2026-10-30 01:24 IST : expected value removed from the card (no lead amounts in the CRM).
				(fu.text ? '<div class="pl-chip pl-chip-fu' + (fu.state === 'overdue' ? ' pl-chip-overdue' : '') + '"><i class="fa fa-calendar" aria-hidden="true"></i> ' + esc(fu.text) + '</div>' : '') +
				'<div class="pl-card-meta pl-card-source">Source: ' + esc(util.sourceLabel(l.source || 'MANUAL')) + '</div>' +
				(tags ? '<div class="pl-card-chips">' + tags + '</div>' : '') +
				// Updated by Shawn Arakal — 2026-10-27 21:24 IST : fa-user (fa-user-circle-o needs Font Awesome 4.7; the CRM has 4.4.0).
				(l.owner_name ? '<div class="pl-card-owner"><i class="fa fa-user" aria-hidden="true"></i> <span class="sr-only">Salesperson: </span>' + esc(l.owner_name) + '</div>' : '') +
				'</article>';
		}

		function renderKpis() {
			var t = S.summary ? S.summary.totals : null;
			var k = rules.kpiText(t);
			$('#pl_total_badge').text(t ? (t.total + ' leads') : '\u2013');
			$('#kpi_total').text(k.total); $('#kpi_total_sub').text(k.totalSub);
			$('#kpi_open').text(k.open); $('#kpi_open_sub').text(k.openSub);
			$('#kpi_won').text(k.won); $('#kpi_won_sub').text(k.wonSub);
			$('#kpi_lost').text(k.lost); $('#kpi_lost_sub').text(k.lostSub);
			$('#kpi_conv_time').text(k.convTime); $('#kpi_conv_time_sub').text(k.convTimeSub);
			$('#kpi_conv').text(k.conv); $('#kpi_conv_sub').text(k.convSub);
		}

		// ------------------------------------------------------------- reports

		// Updated by Shawn Arakal — 2026-10-30 01:24 IST : the "Open value" and "Won value" columns are removed (lead amounts, always ₹0).
		function repTable(rows, label, nameOf) {
			var h = '<thead><tr><th scope="col">' + esc(label) + '</th><th scope="col">Total</th><th scope="col">Open</th><th scope="col">Won</th>' +
				'<th scope="col">Lost</th><th scope="col">Junk</th><th scope="col">Conversion</th></tr></thead><tbody>';
			if (!rows.length) { h += '<tr><td colspan="7">No data</td></tr>'; }
			$.each(rows, function (i, r) {
				h += '<tr><th scope="row">' + esc(nameOf(r)) + '</th><td>' + r.total + '</td><td>' + r.open + '</td><td>' + r.won +
					'</td><td>' + r.lost + '</td><td>' + r.junk + '</td><td>' + (r.conversion_rate === null ? 'n/a' : r.conversion_rate + '%') + '</td></tr>';
			});
			return h + '</tbody>';
		}

		// Updated by Shawn Arakal — 2026-10-30 01:24 IST
		// Salesperson-wise Pipeline: 10 salespersons at a time (most leads first), with Previous / Next.
		var OWNER_PAGE_SIZE = 10;
		function ownerName(r) { return r.owner_name || ('User ' + r.owner_id); }
		function renderOwnerPage() {
			var pg = rules.pageRows(S.ownerRows || [], S.ownerPage || 0, OWNER_PAGE_SIZE);
			S.ownerPage = pg.page;
			$('#rep_owner').html(repTable(pg.rows, 'Salesperson', ownerName));
			var $p = $('#rep_owner_pager');
			if (pg.pages <= 1) { $p.hide().empty(); return; }
			$p.html('<span class="pl-pager-info" id="rep_owner_info">Showing ' + pg.from + '\u2013' + pg.to + ' of ' + pg.total + ' salespersons</span> ' +
				'<button type="button" class="btn btn-default btn-xs" data-owner-page="prev" aria-describedby="rep_owner_info"' + (pg.page === 0 ? ' disabled' : '') + '>' +
				'<i class="fa fa-chevron-left" aria-hidden="true"></i> Previous</button> ' +
				'<button type="button" class="btn btn-default btn-xs" data-owner-page="next" aria-describedby="rep_owner_info"' + (pg.page >= pg.pages - 1 ? ' disabled' : '') + '>' +
				'Next <i class="fa fa-chevron-right" aria-hidden="true"></i></button>').show();
		}

		/** Salesperson / source tables (sent with the first page only). */
		function renderReports(rep) {
			S.ownerRows = rules.sortByTotal(rep.by_owner || [], ownerName);
			S.ownerPage = 0;
			renderOwnerPage();
			$('#rep_source').html(repTable(rep.by_source || [], 'Source', function (r) { return util.sourceLabel(r.source); }));
		}

		/** Funnel, stage table, outcome analysis and key figures from summary (server totals). */
		function renderSummaryReports() {
			var t = S.summary ? (S.summary.totals || {}) : {};
			var na = function (v, suffix) { return v === null || v === undefined ? 'n/a' : util.dec1(v) + (suffix || ''); };

			var fr = rules.funnel(S.stages, S.summary), h = '';
			$.each(fr, function (i, r) {
				var m = S.meta[r.id] || {};
				h += '<li class="pl-funnel-row"><span class="pl-funnel-label">' + (m.num ? '<span class="pl-legend-num">' + m.num + '</span> ' : '') + esc(r.name) +
					(r.category === 'won' ? ' <span class="pl-tag pl-tag-won">Won</span>' : '') + '</span>' +
					'<span class="pl-funnel-track" aria-hidden="true"><span class="pl-funnel-bar" style="width:' + (r.count > 0 ? Math.max(r.pct, 2) : 0) + '%;background:' + r.color + ';"></span></span>' +
					'<span class="pl-funnel-num">' + r.count + '<span class="sr-only"> leads</span></span></li>'; // Updated by Shawn Arakal — 2026-10-30 01:24 IST : no ₹ value
			});
			$('#rep_funnel').html(h || '<li class="text-muted">No active stages.</li>');

			// Updated by Shawn Arakal — 2026-10-30 01:24 IST : no "Business value" column (lead amounts, always ₹0).
			h = '<thead><tr><th scope="col">Stage</th><th scope="col">Type</th><th scope="col">Leads</th><th scope="col">Overdue follow-ups</th></tr></thead><tbody>';
			$.each(S.cols, function (i, s) {
				var c = stageCount(s.id);
				h += '<tr><th scope="row">' + esc(s.name) + '</th><td>' + esc(s.virtual ? '\u2014' : P.CATEGORY_LABELS[s.category]) + '</td><td>' + c.count + '</td><td>' + c.overdue + '</td></tr>';
			});
			$('#rep_stage').html(h + '</tbody>');

			// Updated by Shawn Arakal — 2026-10-31 14:57 IST : no "Won amount" column (no price logic in the pipeline for now).
			var groups = rules.outcomeGroups(S.summary ? S.summary.outcomes : []);
			h = '<thead><tr><th scope="col">Outcome</th><th scope="col">Reason</th><th scope="col">Leads</th></tr></thead><tbody>';
			if (!groups.length) { h += '<tr><td colspan="3">No Won, Lost or Junk leads in view.</td></tr>'; }
			$.each(groups, function (i, g) {
				h += '<tr class="pl-out-group"><th scope="row">' + esc(g.label) + '</th><td>All reasons</td><td>' + g.count + '</td></tr>';
				$.each(g.reasons, function (j, r) {
					h += '<tr><td><span class="sr-only">' + esc(g.label) + '</span></td><td>' + esc(r.reason) + '</td><td>' + r.count + '</td></tr>';
				});
			});
			$('#rep_outcomes').html(h + '</tbody>');
			$('#rep_outcomes_note').text(S.summary && t.outcomes_tracked === false
				? 'Won / Lost / Junk reasons are not tracked on this server yet (pending database update), so this analysis can be incomplete.' : '')
				.toggle(!!(S.summary && t.outcomes_tracked === false));

			var kf = [
				['kf_age', 'Average Lead Age', na(t.avg_lead_age_days, ' days'), 'Average days since creation of the open leads in view.'],
				['kf_conv_time', 'Average Conversion Time', na(t.avg_conversion_days, ' days'), 'Average days from lead creation to the move into a Won stage.'],
				['kf_conv', 'Conversion Rate', na(t.conversion_rate, '%'), 'Won \u00f7 (Won + Lost).'],
				// Updated by Shawn Arakal — 2026-10-30 01:24 IST : "Expected vs Won Value" and "Weighted open value" removed (both were
				// built on lead amounts, which the CRM does not record).
				// Updated by Shawn Arakal — 2026-10-31 14:57 IST : "Won amount" removed too (no price logic in the pipeline for now).
				['kf_overdue', 'Overdue follow-ups', t.overdue_followups === undefined || t.overdue_followups === null ? 'n/a' : String(t.overdue_followups), 'Pending follow-ups whose date has passed.']
			];
			h = '';
			$.each(kf, function (i, k) {
				h += '<div class="pl-kf"><dt>' + esc(k[1]) + '</dt><dd><span class="pl-kf-value" id="' + k[0] + '">' + esc(S.summary ? k[2] : '\u2013') + '</span>' +
					'<span class="pl-kf-def">' + esc(k[3]) + '</span></dd></div>';
			});
			$('#rep_keyfigs').html(h);
		}

		// ---------------------------------------------------------------- menu

		function menuButton(leadId) { return $board.find('[data-action=menu][data-lead-id="' + String(leadId) + '"]')[0] || null; }
		function menuItemsEls() { return S.menu ? $(S.menu.el).find('[role=menuitem]').toArray() : []; }

		function openMenu(btn, focusLast) {
			var id = String(btn.getAttribute('data-lead-id'));
			if (S.menu && S.menu.btn === btn) { closeMenu(true); return; }
			closeMenu(false);
			var l = S.leadById[id];
			if (!l) { return; }
			var items = rules.menuItems(l, { stages: S.stages, byId: S.byId, writes: canMove(l), outcomes: S.outcomes, hasView: !!urls.view, hasCustomerView: !!urls.customerView });
			var h = '<ul class="dropdown-menu pl-menu" id="pl_menu" role="menu" aria-label="Actions for ' + esc(leadName(l)) + '">', divided = false;
			$.each(items, function (i, it) {
				var a = ' role="menuitem" tabindex="-1" data-lead-id="' + esc(id) + '"', icon = '<i class="fa ' + it.icon + '" aria-hidden="true"></i> ';
				if (it.key === 'mark' && !divided) { h += '<li role="separator" class="divider"></li>'; divided = true; }
				if (it.key === 'view') {
					h += '<li role="none"><a href="' + esc(urls.view + encodeURIComponent(b64(id))) + '" target="_blank" rel="noopener" data-action="view"' + a + '>' + icon + esc(it.label) +
						'<span class="sr-only"> (opens in a new tab)</span></a></li>';
				} else if (it.key === 'customer') {
					h += '<li role="none"><a href="' + esc(urls.customerView + encodeURIComponent(b64(l.customer_id))) + '" target="_blank" rel="noopener" data-action="customer"' + a + '>' + icon + esc(it.label) +
						'<span class="sr-only"> (opens in a new tab)</span></a></li>';
				} else if (it.key === 'edit') {
					h += '<li role="none"><a href="' + esc(urls.edit + encodeURIComponent(b64(id))) + '" data-action="edit"' + a + '>' + icon + esc(it.label) + '</a></li>';
				} else if (it.key === 'mark') {
					h += '<li role="none"><button type="button" data-action="mark" data-category="' + it.category + '" data-stage-id="' + esc(it.stageId) + '"' + a + '>' + icon + esc(it.label) + '</button></li>';
				} else {
					h += '<li role="none"><button type="button" data-action="' + it.key + '"' + a + '>' + icon + esc(it.label) + '</button></li>';
				}
			});
			var $m = $(h + '</ul>').appendTo(root.document.body);
			S.menu = { el: $m[0], btn: btn, leadId: id };
			btn.setAttribute('aria-expanded', 'true');
			btn.setAttribute('aria-controls', 'pl_menu');
			placeMenu($m[0], btn);
			$m.on('keydown', menuKeys);
			$m.on('click', '[data-action]', menuClick);
			var els = menuItemsEls();
			if (els.length) { (focusLast ? els[els.length - 1] : els[0]).focus(); }
		}

		function placeMenu(m, btn) {
			var r = btn.getBoundingClientRect(), doc = root.document.documentElement;
			var sx = root.pageXOffset || doc.scrollLeft || 0, sy = root.pageYOffset || doc.scrollTop || 0;
			var w = m.offsetWidth, hgt = m.offsetHeight, vw = doc.clientWidth || root.innerWidth, vh = root.innerHeight || doc.clientHeight;
			var left = Math.max(8, Math.min(r.right - w, vw - w - 8));
			var top = r.bottom + 2;
			if (top + hgt > vh - 4 && r.top - hgt - 2 > 4) { top = r.top - hgt - 2; }
			m.style.left = (left + sx) + 'px';
			m.style.top = (top + sy) + 'px';
		}

		function closeMenu(returnFocus) {
			if (!S.menu) { return; }
			var m = S.menu;
			S.menu = null;
			$(m.el).remove();
			if (m.btn) {
				m.btn.setAttribute('aria-expanded', 'false');
				m.btn.removeAttribute('aria-controls');
				if (returnFocus && root.document.body.contains(m.btn)) { m.btn.focus(); }
			}
		}

		function menuKeys(e) {
			var els = menuItemsEls(), i = els.indexOf(root.document.activeElement), k = e.key || '';
			if (k === 'ArrowDown' || e.keyCode === 40) { e.preventDefault(); els[(i + 1) % els.length].focus(); }
			else if (k === 'ArrowUp' || e.keyCode === 38) { e.preventDefault(); els[(i - 1 + els.length) % els.length].focus(); }
			else if (k === 'Home' || e.keyCode === 36) { e.preventDefault(); els[0].focus(); }
			else if (k === 'End' || e.keyCode === 35) { e.preventDefault(); els[els.length - 1].focus(); }
			else if (k === 'Escape' || k === 'Esc' || e.keyCode === 27) { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
			else if (k === 'Tab' || e.keyCode === 9) { e.preventDefault(); closeMenu(true); }
			else if ((k === ' ' || k === 'Spacebar' || e.keyCode === 32) && root.document.activeElement && root.document.activeElement.tagName === 'A') {
				e.preventDefault(); root.document.activeElement.click();
			}
		}

		function menuClick(e) {
			if (!S.menu) { return; }
			var act = this.getAttribute('data-action'), id = S.menu.leadId, btn = S.menu.btn;
			if (act === 'view' || act === 'edit' || act === 'customer') {
				// Let the link navigate; remove the menu right after.
				setTimeout(function () { closeMenu(act === 'view' || act === 'customer'); }, 0);
				return;
			}
			e.preventDefault();
			closeMenu(false);
			if (act === 'move') { openMove(id, null, btn); }
			else if (act === 'mark') { openMove(id, this.getAttribute('data-stage-id'), btn); }
			else if (act === 'history') { openDetails(id, btn, true); }
			else if (act === 'followup' || act === 'note') { openForm(id, act, btn); }
		}

		// ---------------------------------------------------------------- move

		function moveFallback(leadId) { return function () { var b = menuButton(leadId); return isShown(b) ? b : heading(); }; }

		// Updated by Shawn Arakal — 2026-10-27 21:24 IST : no "(Won)" suffix when the stage name already says it ("Converted (Won)").
		// Updated by Shawn Arakal — 2026-10-31 14:57 IST : shared by the stage list and the "Moving to" line of the confirmation.
		function stageLabel(s) {
			var lbl = P.CATEGORY_LABELS[s.category];
			return s.name + (s.category !== 'open' && String(s.name).toLowerCase().indexOf(String(lbl).toLowerCase()) === -1 ? ' (' + lbl + ')' : '');
		}

		function resetMoveErrors() {
			$(MOVE_FIELDS).removeAttr('aria-invalid');
			$('#pl_move_target, #pl_move_reason').removeAttr('aria-describedby');
			$('#pl_move_remarks').attr('aria-describedby', 'pl_move_remarks_help');
		}

		function openMove(leadId, targetId, opener) {
			var l = S.leadById[leadId];
			if (!l || !canMove(l)) { return; }
			var cur = l.is_staged ? S.byId[l.stage_id] : null;
			if (targetId && cur && cur.id === targetId) { return; }
			S.move = { lead: l, current: cur };
			$('#pl_move_lead').text(leadName(l));
			$('#pl_move_from').text(cur ? cur.name : 'Not staged');
			var opts = '<option value="">Select a stage</option>';
			$.each(S.stages, function (i, s) {
				if (s.status === 'Active' && (!cur || s.id !== cur.id)) {
					opts += '<option value="' + esc(s.id) + '">' + esc(stageLabel(s)) + '</option>';
				}
			});
			$('#pl_move_target').html(opts).val(targetId && S.byId[targetId] ? targetId : '');
			$('#pl_move_remarks').val('');
			$('#pl_move_won_date_val').text(util.fmtDate(new Date()));
			$('#pl_move_error').hide().empty();
			resetMoveErrors();
			$('#pl_move_confirm').text('Update Stage');
			refreshPlan();
			var t = targetId ? S.byId[targetId] : null;
			var focusSel = !t ? '#pl_move_target' : (t.category === 'lost' || t.category === 'junk' ? '#pl_move_reason' : '#pl_move_remarks');
			ui.openModal($move, opener || menuButton(leadId), focusSel, moveFallback(leadId));
		}

		// Updated by Shawn Arakal — 2026-10-17 01:13 IST (review fixes: field-level dialog errors, conflict notice kept, history race)
		/** Shows a dialog error; marks and focuses the field it belongs to (if any). */
		function moveError(text, fieldSel) {
			resetMoveErrors();
			$('#pl_move_error').text(text).show();
			if (fieldSel) {
				var $f = $(fieldSel).attr('aria-invalid', 'true');
				$f.attr('aria-describedby', fieldSel === '#pl_move_remarks' ? 'pl_move_error pl_move_remarks_help' : 'pl_move_error').focus();
			}
		}

		function currentPlan() {
			var m = S.move;
			var t = S.byId[$('#pl_move_target').val()];
			if (!m || !t) { return null; }
			return rules.planMove(m.lead, m.current, t, { isAdmin: S.isAdmin, outcomesEnabled: S.outcomes });
		}

		function refreshPlan() {
			var t = S.byId[$('#pl_move_target').val()];
			var plan = currentPlan();
			var reasons = t ? S.reasons[t.category] : null;
			var showReason = !!(plan && plan.needsReason && reasons);
			if (showReason) {
				var cur = $('#pl_move_reason').val();
				var o = '<option value="">Select a reason</option>';
				$.each(reasons, function (code, label) { o += '<option value="' + esc(code) + '">' + esc(label) + '</option>'; });
				$('#pl_move_reason').html(o).val(reasons[cur] ? cur : '');
			}
			$('#pl_move_reason_group').toggle(showReason);
			// Updated by Shawn Arakal — 2026-10-31 14:57 IST : Won shows only the Won date (no final amount); the confirmation
			// names the destination stage.
			$('#pl_move_won_group').toggle(!!(plan && plan.allowed && t && t.category === 'won'));
			$('#pl_move_to').text(t ? stageLabel(t) : '\u2014');
			var hint = !t ? 'Choose the stage this lead should move to.' : (plan.allowed ? plan.hint : plan.blocked);
			$('#pl_move_hint').text(hint || '').toggleClass('text-danger', !!(plan && !plan.allowed));
			$('#pl_move_confirm').prop('disabled', !plan || !plan.allowed || S.saving);
		}

		function confirmMove() {
			if (S.saving || !S.move) { return; }
			var plan = currentPlan();
			var t = S.byId[$('#pl_move_target').val()];
			var input = {
				lead_id: S.move.lead.id, stage_id: t ? t.id : '', expected_stage_id: S.move.lead.is_staged ? S.move.lead.stage_id : '',
				reason_code: plan && plan.needsReason ? ($('#pl_move_reason').val() || '') : '', remarks: $.trim($('#pl_move_remarks').val() || '')
			};
			var err = !plan ? 'Choose a stage.' : rules.validateMove(plan, input);
			if (err) {
				moveError(err, !plan ? '#pl_move_target' : (err === 'Select a reason.' ? '#pl_move_reason' :
					(err === 'Add a remark.' || /Remarks/.test(err) ? '#pl_move_remarks' : null)));
				return;
			}
			S.saving = true;
			var leadId = S.move.lead.id, lead = S.move.lead, leadNameText = leadName(S.move.lead);
			var $b = $('#pl_move_confirm').prop('disabled', true).html('<i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Saving\u2026');
			$('#pl_move_cancel, #pl_move_modal .close').prop('disabled', true);
			adapter.moveLead(input).then(function (d) {
				S.saving = false;
				S.move = null;
				$('#pl_move_cancel, #pl_move_modal .close').prop('disabled', false);
				S.focusLead = leadId;
				$move.modal('hide');
				ui.toast($toast, (d.changed ? 'Moved ' + leadNameText + ' to ' + d.stage_name : leadNameText + ' is already in ' + d.stage_name) + '.');
				if (d.changed && (d.category || t.category) === 'won') { wonNotice(lead); }
				load(true);
			}, function (e) {
				S.saving = false;
				$('#pl_move_cancel, #pl_move_modal .close').prop('disabled', false);
				$b.text('Update Stage');
				if (e.code === 'STAGE_CHANGED') {
					S.move = null;
					$move.modal('hide');
					S.pendingNotice = e.message;
					load(true);
					return;
				}
				if (e.code === 'SESSION') { showError(e); }
				moveError((e.message || 'The stage could not be updated.') + ' The lead was not moved.', null);
				refreshPlan();
			});
		}

		/** Persistent next steps after a Won move (the CRM creates customers / invoices on its own pages). */
		function wonNotice(l) {
			var $n = $('#pl_won_notice').empty();
			$n.append('<button type="button" class="close" data-action="dismiss-won" aria-label="Dismiss this message">&times;</button>');
			$n.append($('<strong>').text(leadName(l) + ' is marked Won. '));
			$n.append(root.document.createTextNode('Next step: '));
			if (l.customer_id && urls.customerView) {
				$n.append($('<a class="alert-link" data-action="won-customer">').attr('href', urls.customerView + encodeURIComponent(b64(l.customer_id))).text('View customer'));
			} else if (urls.customerCreate) {
				$n.append($('<a class="alert-link" data-action="won-customer">').attr('href', urls.customerCreate + encodeURIComponent(b64(l.id))).text('Create customer from this lead'));
			}
			$n.append(root.document.createTextNode('. Invoices are created from the customer record (Customers \u2192 Create Invoice). Customer onboarding is not available in this CRM.'));
			$n.show();
		}

		// ------------------------------------------------------------- details

		function openDetails(leadId, opener, focusHistory) {
			var l = S.leadById[leadId];
			if (!l) { return; }
			var cur = l.is_staged ? S.byId[l.stage_id] : null;
			var cat = rules.leadCategory(l, S.byId);
			var fu = rules.followupText(l.followup, todayIso());
			var f = l.followup || {};
			var fuText = fu.text ? fu.when + ' \u00b7 ' + (fu.state === 'overdue' ? 'Overdue' : (fu.state === 'today' ? 'Due today' : 'Pending'))
				: ('None pending' + (f.last_status ? ' (last status: ' + f.last_status + ')' : ''));
			var tel = util.telHref(l.contact);
			var mail = /^[^\s@<>"']+@[^\s@<>"']+$/.test(String(l.email || '')) ? 'mailto:' + l.email : '';
			$('#pl_detail_title').text(leadName(l));
			var stageHtml = cur ? esc(cur.name) + ' ' + catTag(cur) : '<span class="pl-tag pl-tag-off">Not staged</span>' +
				(l.stage_id && S.byId[l.stage_id] ? ' <span class="text-muted">(shown in ' + esc(S.byId[l.stage_id].name) + ')</span>' : '');
			var rows = [
				['Lead #', esc('#' + l.id)], ['Company', esc(l.company)], ['Contact person', esc(l.contact_person)],
				['Mobile', l.contact ? (tel ? '<a href="' + esc(tel) + '">' + esc(l.contact) + '</a>' : esc(l.contact)) : ''],
				['Email', l.email ? (mail ? '<a href="' + esc(mail) + '">' + esc(l.email) + '</a>' : esc(l.email)) : ''],
				// Updated by Shawn Arakal — 2026-10-30 01:24 IST : "Expected value" row removed (no lead amounts in the CRM).
				['Source', esc(util.sourceLabel(l.source || 'MANUAL'))], ['Priority', esc(l.priority)],
				['Salesperson', esc(l.owner_name)], ['CRM status', esc(util.statusLabel(l.crm_status))], ['Created on', esc(util.fmtDate(l.created_on))],
				['Linked customer', l.customer_id ? ('Customer #' + esc(l.customer_id)) : ''],
				['Current pipeline stage', '<span id="pl_detail_stage">' + stageHtml + '</span>'],
				['Next follow-up', esc(fuText)],
				['Follow-ups', f.count === undefined || f.count === null ? '' : esc(String(f.count))]
			];
			var h = '';
			$.each(rows, function (i, r) { if (r[1]) { h += '<dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd>'; } });
			$('#pl_detail_fields').html(h);
			$('#pl_detail_open').attr('href', urls.view ? urls.view + encodeURIComponent(b64(l.id)) : '#').toggle(!!urls.view);
			$('#pl_detail_edit').attr('href', urls.edit ? urls.edit + encodeURIComponent(b64(l.id)) : '#').toggle(!!urls.edit && rules.canEditLead(l));
			$('#pl_detail_customer').attr('href', (urls.customerView && l.customer_id) ? urls.customerView + encodeURIComponent(b64(l.customer_id)) : '#').toggle(!!(urls.customerView && l.customer_id));
			$('#pl_detail_followup').attr('data-lead-id', l.id).toggle(!!urls.followup && rules.canFollowup(l, cat));
			$('#pl_detail_move').attr('data-lead-id', l.id).toggle(canMove(l));
			var $hist = $('#pl_detail_history').attr('aria-busy', 'true').html('<li class="pl-state"><i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Loading history\u2026</li>');
			ui.openModal($detail, opener, focusHistory ? '#pl_detail_history' : (canMove(l) ? '#pl_detail_move' : '#pl_detail_open'), moveFallback(leadId));
			var hseq = S.historySeq = (S.historySeq || 0) + 1;
			adapter.getHistory(l.id).then(function (d) {
				if (hseq !== S.historySeq) { return; } // a newer details request owns the dialog
				var list = (d.history || []).slice().reverse();
				if (!list.length) { $hist.html('<li class="text-muted">No stage changes recorded for this lead yet.</li>'); return; }
				var out = '';
				$.each(list, function (i, r) {
					var bits = []; // Updated by Shawn Arakal — 2026-10-31 14:57 IST : no "Final amount" (no price logic for now)
					if (r.reason) { bits.push('Reason: ' + r.reason); }
					out += '<li class="pl-history-row"><div><strong>' + esc(r.from_stage_name || 'Not staged') + '</strong> <i class="fa fa-long-arrow-right" aria-hidden="true"></i><span class="sr-only"> to </span> <strong>' +
						esc(r.to_stage_name) + '</strong></div><div class="text-muted">' + esc(r.changed_at) + ' by ' + esc(r.changed_by || ('user ' + r.changed_by_id)) + '</div>' +
						(bits.length ? '<div>' + esc(bits.join(' | ')) + '</div>' : '') + (r.remarks ? '<div class="pl-history-remarks">' + esc(r.remarks) + '</div>' : '') + '</li>';
				});
				$hist.html(out);
			}, function (e) {
				if (hseq !== S.historySeq) { return; }
				$hist.html('<li class="alert alert-danger">' + esc(e.message || 'The history could not be loaded.') + '</li>');
			}).then(function () { if (hseq === S.historySeq) { $hist.attr('aria-busy', 'false'); } });
		}

		// ------------------------------------------------- follow-up / note form

		/**
		 * Loads the CRM's own Add Follow-up form (GET leads/add_lead_follwoup/?id=, modal-content HTML as used by
		 * view_lead.php #form_modal) and marks it to return to the board after saving (pl_return=pipeline).
		 * "Add Note" is the same form: the CRM stores lead notes as follow-up feedback.
		 */
		function openForm(leadId, kind, opener) {
			var l = S.leadById[leadId];
			if (!l || !urls.followup) { return; }
			var isNote = kind === 'note';
			var $c = $form.find('.modal-content');
			$c.html('<div class="modal-header"><button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button>' +
				'<h4 class="modal-title" id="pl_form_title">' + (isNote ? 'Add Note' : 'Add Follow-up') + '</h4></div>' +
				'<div class="modal-body"><div class="pl-state" role="status"><i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Loading the form\u2026</div></div>');
			var fseq = ++S.formSeq;
			// Focus: the first form field once the form is in (or the close button while loading / on a message).
			ui.openModal($form, opener || menuButton(leadId), 'textarea, select, input[type=text], input[type=number], .modal-header .close', moveFallback(leadId));
			$.ajax({ url: urls.followup + encodeURIComponent(b64(l.id)), type: 'GET', dataType: 'html', timeout: 30000, cache: false })
				.done(function (html) {
					if (fseq !== S.formSeq) { return; }
					html = String(html || '');
					if (!/id=["']?add_form\b/.test(html) && !/class=["'][^"']*\bmodal-header\b/.test(html)) {
						formError($c, 'The form could not be loaded. Your session may have expired: reload the page and try again.');
						return;
					}
					// The CRM footer already loaded jQuery + Bootstrap; a second jquery.min.js would replace them (and their plugins).
					html = html.replace(/<script\b[^>]*\bsrc=["'][^"']*\/jquery(\.min)?\.js[^"']*["'][^>]*>\s*<\/script>/gi, '');
					// Updated by Shawn Arakal — 2026-10-27 21:14 IST
					// The form's inline script declares "const button" at top level. Loaded a second time on the same page
					// (Add Follow-up, then Add Note) that is a redeclaration SyntaxError, so each inline script runs in its own
					// function scope. The form's inline scripts define no globals that other code uses.
					html = html.replace(/<script\b(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi, function (m, attrs, body) {
						if (/\btype=["'](?!text\/javascript|application\/javascript)[^"']*["']/i.test(attrs)) { return m; }
						return '<script' + attrs + '>(function () {\n' + body + '\n})();</script>';
					});
					$c.html(html);
					prepareForm($c, l, isNote);
				})
				.fail(function (xhr, status) {
					if (fseq !== S.formSeq) { return; }
					formError($c, status === 'timeout' ? 'The server took too long to respond. Try again.' : 'The form could not be loaded' + (xhr && xhr.status ? ' (HTTP ' + xhr.status + ')' : '') + '. Try again.');
				});
		}

		function formError($c, text) {
			$c.find('.modal-body').html('<div class="alert alert-danger" role="alert" style="margin: 0;">' + esc(text) + '</div>');
			var c = $c.find('button.close')[0];
			if (c) { c.focus(); }
		}

		function prepareForm($c, l, isNote) {
			var $f = $c.find('form').first();
			var $t = $c.find('.modal-title, .caption-subject').first();
			$c.find('[id=pl_form_title]').removeAttr('id');
			$t.attr('id', 'pl_form_title');
			$c.find('button.close').attr('aria-label', 'Close');
			if ($f.length) {
				$f.find('input[name=pl_return]').remove();
				$('<input type="hidden" name="pl_return" value="pipeline">').appendTo($f);
				// The form takes the WhatsApp number from the last lead page opened in this session; use this lead's mobile.
				if (l.contact) { $f.find('#wpnumber').val(l.contact); }
				$('<p class="pl-form-lead"></p>').append($('<strong>').text('Lead: ')).append(root.document.createTextNode(leadName(l) + ' (#' + l.id + ')')).insertBefore($f);
				if (isNote) {
					$t.text('Add Note');
					$('<p class="alert alert-info pl-note-info" role="note"></p>')
						.text('The CRM stores lead notes as follow-up feedback. Choose \'No Need\' as the status if no further follow-up is planned.').insertBefore($f);
				}
			} else if (isNote) {
				$t.text('Add Note');
			}
			var first = $c.find('textarea, select, input').filter(function () { return this.type !== 'hidden' && !this.disabled && isShown(this); })[0];
			(first || $c.find('button.close')[0] || $c[0]).focus();
		}

		// -------------------------------------------------------------- events

		function bind() {
			var timer = null;
			function reloadSoon(ms) { clearTimeout(timer); timer = setTimeout(function () { load(true); }, ms); }
			$panel.on('submit', function (e) { e.preventDefault(); applyPanel(); });
			$panel.on('keydown', function (e) {
				if (e.key === 'Escape' || e.keyCode === 27) { togglePanel(false); $('#pl_filters_toggle').focus(); }
				else if ((e.key === 'Enter' || e.keyCode === 13) && e.target.tagName === 'SELECT') { e.preventDefault(); applyPanel(); }
			});
			$('#f_search').on('input', function () { reloadSoon(400); });
			$('#f_search').on('keydown', function (e) { if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); clearTimeout(timer); load(true); } });
			$('#pl_filters_toggle').on('click', function () { togglePanel(); });
			$('#pl_clear').on('click', clearFilters);
			$('#pl_lead_filter_clear').on('click', clearLeadFilter);
			$('#pl_lead_history_btn').on('click', function () {
				var lead = S.leadId ? (S.leadById[S.leadId] || (S.leads.length === 1 ? S.leads[0] : null)) : null;
				if (lead) { openDetails(lead.id, this, true); }
			});
			$empty.on('click', '[data-action=clear]', clearFilters);
			$('#pl_stage_view').on('change', function () { setView($(this).val() || '', null); });
			$('#pl_refresh').on('click', function () { load(true); });
			// Updated by Shawn Arakal — 2026-10-30 01:24 IST : Previous / Next of the Salesperson-wise Pipeline (10 per page).
			$('#rep_owner_pager').on('click', '[data-owner-page]', function () {
				S.ownerPage = (S.ownerPage || 0) + ($(this).attr('data-owner-page') === 'next' ? 1 : -1);
				renderOwnerPage();
				var $b = $('#rep_owner_pager [data-owner-page="' + $(this).attr('data-owner-page') + '"]');
				($b.prop('disabled') ? $('#rep_owner_pager [data-owner-page]:not([disabled])') : $b).first().focus();
			});
			$('#pl_toggle_reports').on('click', function () {
				var open = $('#pl_reports').is(':visible');
				$('#pl_reports').toggle(!open);
				$(this).attr('aria-expanded', open ? 'false' : 'true');
			});
			var motion = scrollMotion();
			$('#pl_pan_left').on('click', function () { $wrap[0].scrollBy({ left: -300, behavior: motion }); });
			$('#pl_pan_right').on('click', function () { $wrap[0].scrollBy({ left: 300, behavior: motion }); });
			// Updated by Shawn Arakal — 2026-10-31 14:57 IST : the scrollbar above the columns and the board's own scrollbar move
			// together (a value is only written when it differs, so the two scroll events cannot loop).
			$hbar.on('scroll', function () { if ($wrap[0].scrollLeft !== this.scrollLeft) { $wrap[0].scrollLeft = this.scrollLeft; } });
			// Updated by Shawn Arakal — 2026-10-31 18:59 IST : the board never stays scrolled down (it only scrolls sideways;
			// a focus() into a card could otherwise move it); window resize and zoom refit the column height.
			$wrap.on('scroll', function () {
				if (this.scrollTop) { this.scrollTop = 0; }
				if ($hbar[0] && $hbar[0].scrollLeft !== this.scrollLeft) { $hbar[0].scrollLeft = this.scrollLeft; }
			});
			var resizeTimer = null;
			$(root).on('resize orientationchange', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 120); });
			$more.on('click', '#pl_more', function () { load(false); });
			$board.on('click', '[data-action=retry]', function () { load(true); });
			$board.on('click', '[data-action=menu]', function () { openMenu(this, false); });
			$board.on('keydown', '[data-action=menu]', function (e) {
				if (e.key === 'ArrowDown' || e.keyCode === 40) { e.preventDefault(); if (!S.menu || S.menu.btn !== this) { openMenu(this, false); } }
				else if (e.key === 'ArrowUp' || e.keyCode === 38) { e.preventDefault(); if (!S.menu || S.menu.btn !== this) { openMenu(this, true); } }
			});
			$board.on('click', '[data-action=details]', function () { openDetails(String(this.getAttribute('data-lead-id')), this, false); });
			// Start: added by anjali on 8/12/26
			$board.on('click', '[data-action=download]', function () {
				var id = this.getAttribute('data-stage-id') || '';
				if (id) { downloadStage(id, this); }
			});
			// End: added by anjali on 8/12/26
			$board.on('click', '[data-action=viewall]', function () {
				var id = this.getAttribute('data-stage-id') || '';
				var col = $(this).closest('.pl-col').attr('data-stage-id');
				setView(id, col);
			});
			$tabs.on('click', '[data-action=tab]', function () { pickColumn(this.getAttribute('data-stage-id')); });
			$('#pl_won_notice').on('click', '[data-action=dismiss-won]', function () { $('#pl_won_notice').hide().empty(); heading().focus(); });

			// Card menu: close on outside press, resize and scrolling of the board / columns.
			$(root.document).on('mousedown touchstart', function (e) {
				if (S.menu && !S.menu.el.contains(e.target) && !S.menu.btn.contains(e.target)) { closeMenu(false); }
			});
			$(root).on('resize', function () { closeMenu(false); });
			root.document.addEventListener('scroll', function (e) {
				if (S.menu && e.target !== root.document && !S.menu.el.contains(e.target)) { closeMenu(false); }
			}, true);

			$('#pl_move_target').on('change', function () { $('#pl_move_error').hide(); refreshPlan(); });
			$('#pl_move_reason').on('change', function () { $('#pl_move_error').hide(); refreshPlan(); });
			$('#pl_move_confirm').on('click', confirmMove);
			$move.on('hide.bs.modal', function (e) { if (S.saving) { e.preventDefault(); } });
			$move.on('hidden.bs.modal', function () { if (!S.saving) { S.move = null; } });
			$('#pl_detail_move').on('click', function () {
				var id = String(this.getAttribute('data-lead-id'));
				$detail.one('hidden.bs.modal', function () { openMove(id, null, menuButton(id)); });
				$detail.modal('hide');
			});
			$('#pl_detail_followup').on('click', function () {
				var id = String(this.getAttribute('data-lead-id'));
				$detail.one('hidden.bs.modal', function () { openForm(id, 'followup', menuButton(id)); });
				$detail.modal('hide');
			});
			$form.on('hidden.bs.modal', function () { S.formSeq++; $form.find('.modal-content').empty(); });

			var el = $board[0];
			el.addEventListener('dragstart', function (e) {
				var c = e.target.closest ? e.target.closest('.pl-card') : null;
				if (!c || !S.writes) { return; }
				closeMenu(false);
				e.dataTransfer.setData('text/plain', c.getAttribute('data-lead-id'));
				e.dataTransfer.effectAllowed = 'move';
				c.classList.add('pl-dragging');
			});
			el.addEventListener('dragend', function (e) {
				var c = e.target.closest ? e.target.closest('.pl-card') : null;
				if (c) { c.classList.remove('pl-dragging'); }
				$board.find('.pl-drop-over').removeClass('pl-drop-over');
			});
			el.addEventListener('dragover', function (e) {
				var col = e.target.closest ? e.target.closest('.pl-col') : null;
				if (col && col.getAttribute('data-droppable') === '1') { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('pl-drop-over'); }
			});
			// Updated by Shawn Arakal — 2026-10-31 14:57 IST : while a card is dragged near the left or right edge of the board,
			// the board scrolls that way, so a card can be dropped on a column that is not on screen yet.
			$wrap[0].addEventListener('dragover', function (e) {
				var w = $wrap[0], r = w.getBoundingClientRect(), edge = Math.min(80, r.width / 4);
				if (e.clientX < r.left + edge) { w.scrollLeft -= Math.ceil((r.left + edge - e.clientX) / 4); }
				else if (e.clientX > r.right - edge) { w.scrollLeft += Math.ceil((e.clientX - (r.right - edge)) / 4); }
			});
			el.addEventListener('dragleave', function (e) {
				var col = e.target.closest ? e.target.closest('.pl-col') : null;
				if (col && !col.contains(e.relatedTarget)) { col.classList.remove('pl-drop-over'); }
			});
			el.addEventListener('drop', function (e) {
				var col = e.target.closest ? e.target.closest('.pl-col') : null;
				$board.find('.pl-drop-over').removeClass('pl-drop-over');
				if (!S.writes || !col || col.getAttribute('data-droppable') !== '1') { return; }
				e.preventDefault();
				var id = e.dataTransfer.getData('text/plain');
				var l = S.leadById[id];
				var target = col.getAttribute('data-stage-id');
				if (!l || !canMove(l) || (l.is_staged && l.stage_id === target)) { return; }
				openMove(String(id), target, menuButton(id));
			});
		}

		S.applied = readPanel();
		filterCount();
		renderLeadBanner();
		bind();
		load(true);
		// Exposed for the browser tests only (no effect on behaviour).
		return { state: S, load: load, openMove: openMove, openDetails: openDetails, openMenu: openMenu, closeMenu: closeMenu, openForm: openForm,
			setView: setView, adapter: adapter, syncScrollbar: syncScrollbar, scrollToColumn: scrollToColumn, layout: layout,
			filters: filters }; // Updated by Shawn Arakal — 2026-10-31 19:40 IST : the dashboard asks with the board's filters
	};

	// Auto-mount when the board page is present.
	ui.whenReady(function ($) {
		var rootEl = root.document.getElementById('pl_board_root');
		if (!rootEl) { return; }
		var cfg = ui.config('pl_config');
		if (!$ || !cfg) {
			var a = root.document.getElementById('pl_alert');
			if (a) { a.textContent = 'The page did not finish loading. Reload the page.'; a.style.display = 'block'; }
			return;
		}
		P.board = P.mountBoard($, cfg, P.createLiveAdapter(cfg));
	});
})(window);
