/*
 * MI-Btrack Lead Pipeline – shared core.
 * Namespace window.MIPipeline: constants, helpers, pure UI rules, and the data adapter that
 * calls the existing PHP endpoints (which call the Java /rest/pipeline service).
 *
 * Data-adapter interface (Promises; errors are {code, message, http?, detail?}):
 *   getBoard(filters, page)   -> board payload (stages, leads, summary, total, has_more, owners, reports, reasons, writes_enabled, ...)
 *   getAnalytics(filters)     -> dashboard figures {months[], followups{}, total, staged, stage_time[], outcomes_tracked} (31-Oct-2026)
 *   moveLead(input)           -> {changed, stage_id, stage_name, category}
 *   getHistory(leadId)        -> {lead_id, current, history[]}
 *   getStages()               -> {stages[], can_manage, writes_enabled, reasons, missing_default_stages[]}
 *   saveStages(rows, deleted) -> {stages[], deleted}  (deleted: ids of stages to delete; 30-Oct-2026)
 *   createDefaultStages()     -> {stages[], added[], missing_default_stages[]}  (only the missing standard stages)
 */
// Updated by Shawn Arakal — 2026-10-17 00:37 IST
// Updated by Shawn Arakal — 2026-10-17 08:46 IST : demo adapter and its client-side lead
// filtering/sorting/summary helpers removed; all counts and totals come from the server.
// Updated by Shawn Arakal — 2026-10-27 02:25 IST : remark required for every move, final amount required
// for Won, DUPLICATE lost reason, active-only name uniqueness, and pure helpers for the redesigned board
// (column numbers/icons, legend, follow-up text, card menu rules, funnel, outcome groups, filter count).
// Updated by Shawn Arakal — 2026-10-31 14:45 IST : no price logic in the pipeline for now: the Won final amount, its
// validation, the money helpers (inr, money) and every amount in the funnel, outcome groups and card texts are removed.
(function (root) {
	'use strict';

	var P = root.MIPipeline = root.MIPipeline || {};

	P.CATEGORIES = ['open', 'won', 'lost', 'junk'];
	P.CATEGORY_LABELS = { open: 'Open', won: 'Won', lost: 'Lost', junk: 'Junk' };
	P.SOURCES = [['MANUAL', 'Manual / other'], ['INDIAMART', 'IndiaMART'], ['TRADEINDIA', 'TradeIndia'], ['META', 'Meta'], ['GOOGLE', 'Google'], ['WHATSAPP_ADS', 'WhatsApp Ads']];
	P.CRM_STATUS_LABELS = { Active: 'Active', FS: 'Approval requested', Approved: 'Approved', Rejected: 'Rejected', Deactivated: 'Deactivated' };

	/** Requested defaults (same ids, names and types as the Java PipelineValidator.defaultStages()). */
	P.DEFAULT_STAGES = [
		{ id: 'stg_new_lead', name: 'New Lead', description: 'A new enquiry captured in the CRM', color: '#0073e6', probability: 10, category: 'open' },
		{ id: 'stg_contacted', name: 'Contacted', description: 'Initial contact has been made', color: '#00a389', probability: 20, category: 'open' },
		{ id: 'stg_qualified', name: 'Qualified', description: 'Requirements, budget, timeline and interest checked', color: '#7c3aed', probability: 40, category: 'open' },
		{ id: 'stg_proposal_sent', name: 'Proposal Sent', description: 'Quotation or proposal shared', color: '#d91480', probability: 60, category: 'open' },
		{ id: 'stg_negotiation', name: 'Negotiation', description: 'Customer reviewing the proposal and discussing terms', color: '#f59e0b', probability: 80, category: 'open' },
		{ id: 'stg_won', name: 'Converted (Won)', description: 'Lead converted into a customer', color: '#10b981', probability: 100, category: 'won' },
		{ id: 'stg_lost', name: 'Closed Lost', description: 'The opportunity will not proceed', color: '#ef4444', probability: 0, category: 'lost' },
		{ id: 'stg_junk', name: 'Dropped / Junk', description: 'Invalid, irrelevant, duplicate or unusable lead', color: '#64748b', probability: 0, category: 'junk' }
	];

	/** Reason catalogue (same codes as the Java service; the board uses the server's list when it has one). */
	// Updated by Shawn Arakal — 2026-10-27 02:25 IST : DUPLICATE added to the lost reasons (before OTHER), as on the server.
	P.REASONS = {
		lost: { PRICE_TOO_HIGH: 'Price too high', COMPETITOR_SELECTED: 'Competitor selected', NOT_INTERESTED: 'Customer not interested',
			NO_RESPONSE: 'No response', REQUIREMENT_CANCELLED: 'Requirement cancelled', DUPLICATE: 'Duplicate lead', OTHER: 'Other' },
		junk: { DUPLICATE: 'Duplicate lead', INVALID_CONTACT: 'Invalid / unreachable contact', IRRELEVANT: 'Irrelevant enquiry',
			SPAM: 'Spam / test entry', OTHER: 'Other' }
	};

	// ------------------------------------------------------------------ helpers

	var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	var util = P.util = {
		esc: function (v) {
			return String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
				.replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
		},
		color: function (c) { return /^#[0-9a-fA-F]{6}$/.test(c || '') ? String(c).toLowerCase() : '#0073e6'; },
		pad2: function (n) { return (n < 10 ? '0' : '') + n; },
		isoDate: function (d) { return d.getFullYear() + '-' + util.pad2(d.getMonth() + 1) + '-' + util.pad2(d.getDate()); },
		isTerminal: function (cat) { return cat === 'won' || cat === 'lost' || cat === 'junk'; },
		sourceLabel: function (s) {
			for (var i = 0; i < P.SOURCES.length; i++) { if (P.SOURCES[i][0] === s) { return P.SOURCES[i][1]; } }
			if (!s) { return 'Manual / other'; }
			return String(s).replace(/[_-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/\B\w+/g, function (w) { return w.toLowerCase(); });
		},
		statusLabel: function (s) { return P.CRM_STATUS_LABELS[s] || s || ''; },
		lower: function (s) { return String(s === null || s === undefined ? '' : s).toLowerCase(); },
		// Updated by Shawn Arakal — 2026-10-27 02:25 IST : display formats for the redesigned board.
		/** 'YYYY-MM-DD' (or a Date) -> '22 Aug 2026'; any other text is returned unchanged. */
		fmtDate: function (v) {
			if (v instanceof Date) { return util.pad2(v.getDate()) + ' ' + MONTHS[v.getMonth()] + ' ' + v.getFullYear(); }
			var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v === null || v === undefined ? '' : v));
			if (!m || +m[2] < 1 || +m[2] > 12) { return String(v === null || v === undefined ? '' : v); }
			return m[3] + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1];
		},
		/** '11:30', '11:30:00', '23:05' or '11:30 am' -> '11:30 AM' / '11:05 PM'; any other text is returned trimmed. */
		fmtTime: function (v) {
			var s = String(v === null || v === undefined ? '' : v).replace(/^\s+|\s+$/g, '');
			var m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/.exec(s);
			if (!m) { return s; }
			var h = +m[1], ap = m[3] ? m[3].toUpperCase() : '';
			if (h > 23 || +m[2] > 59 || (ap && (h < 1 || h > 12))) { return s; }
			if (!ap) { ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; }
			return util.pad2(h) + ':' + m[2] + ' ' + ap;
		},
		/** tel: link for a phone number ('' when it has fewer than 3 digits). */
		telHref: function (v) {
			var s = String(v === null || v === undefined ? '' : v).replace(/[^\d+]/g, '');
			s = s.charAt(0) + s.slice(1).replace(/\+/g, '');
			return /\d{3,}/.test(s) ? 'tel:' + s : '';
		},
		/** One decimal at most (12 -> '12', 12.345 -> '12.3'). */
		dec1: function (n) { return String(Math.round((Number(n) || 0) * 10) / 10); },
		// Updated by Shawn Arakal — 2026-10-21 20:31 IST
		// UTF-8 length: the Oracle columns are BYTE-sized (AL32UTF8, NLS_LENGTH_SEMANTICS=BYTE), same check as PipelineValidator.storedText.
		utf8Len: function (s) {
			s = String(s === null || s === undefined ? '' : s);
			var n = 0;
			for (var i = 0; i < s.length; i++) {
				var c = s.charCodeAt(i);
				if (c < 0x80) { n += 1; }
				else if (c < 0x800) { n += 2; }
				else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { n += 4; i++; }
				else { n += 3; }
			}
			return n;
		},
		clone: function (o) { return JSON.parse(JSON.stringify(o)); },
		error: function (code, message, http, detail) { return { code: code, message: message, http: http || 0, detail: detail || null }; }
	};

	// -------------------------------------------------------------- pure rules

	var rules = P.rules = {};

	rules.followupState = function (fu, today) {
		if (!fu || fu.last_status !== 'Following' || !fu.next_on) { return 'none'; }
		if (fu.next_on < today) { return 'overdue'; }
		if (fu.next_on === today) { return 'today'; }
		return 'upcoming';
	};

	/**
	 * Board columns: active stages in order, plus deactivated stages that still hold leads,
	 * plus a virtual "Not staged" column only when unstaged leads exist.
	 * When opts.hideEmpty is true (filters active), only stages with matching filtered leads
	 * (count > 0 across all pages in summary.stages) are included, keeping original stage order.
	 */
	rules.columns = function (stages, summary, opts) {
		var hideEmpty = !!(opts && opts.hideEmpty);
		var hasLeads = {}, cols = [], i;
		var rows = summary ? summary.stages : [];
		for (i = 0; i < rows.length; i++) { if (rows[i].count > 0) { hasLeads[rows[i].stage_id || '__unstaged__'] = true; } }
		if (hasLeads.__unstaged__) {
			cols.push({ id: '__unstaged__', name: 'Not staged', category: 'open', status: 'Active', probability: 0, color: '#94a3b8', virtual: true });
		}
		for (i = 0; i < stages.length; i++) {
			if (hasLeads[stages[i].id] || (!hideEmpty && stages[i].status === 'Active')) { cols.push(stages[i]); }
		}
		return cols;
	};

	rules.groupByColumn = function (leads) {
		var g = {};
		for (var i = 0; i < leads.length; i++) {
			var k = leads[i].stage_id || '__unstaged__';
			(g[k] = g[k] || []).push(leads[i]);
		}
		return g;
	};

	/**
	 * What a move from the lead's stored stage to target means (same rules as the Java service).
	 * ctx: {isAdmin, outcomesEnabled}
	 */
	// Updated by Shawn Arakal — 2026-10-27 02:25 IST : the server requires a remark for EVERY stage change
	// (400 "Add a remark for this stage change.").
	// Updated by Shawn Arakal — 2026-10-31 14:45 IST : no final amount for Won (no price logic in the pipeline for now).
	rules.planMove = function (lead, current, target, ctx) {
		var plan = { allowed: true, noop: false, reopen: false, terminal: false, needsReason: false, needsRemark: true, hint: '', blocked: '' };
		if (!target || target.status !== 'Active') { plan.allowed = false; plan.blocked = 'Choose an active stage.'; return plan; }
		if (current && current.id === target.id) { plan.noop = true; plan.allowed = false; plan.blocked = 'The lead is already in this stage.'; return plan; }
		var curCat = current ? current.category : 'open';
		plan.terminal = util.isTerminal(target.category);
		plan.reopen = util.isTerminal(curCat) && !plan.terminal;
		plan.needsReason = target.category === 'lost' || target.category === 'junk';
		if (plan.terminal && !ctx.outcomesEnabled) {
			plan.allowed = false;
			plan.blocked = 'Won / Lost / Junk moves are disabled until the pending database update (V001) is applied.';
		} else if (plan.reopen && !ctx.isAdmin) {
			plan.allowed = false;
			plan.blocked = 'Only an admin can reopen a lead that is Won, Lost or Junk.';
		} else if (plan.reopen) {
			plan.hint = 'This reopens a closed lead. Explain why in the remark.';
		} else if (target.category === 'won') {
			plan.hint = 'Add a remark. After the update the board shows the next step: create the customer from this lead (or open the linked customer).';
		} else if (plan.needsReason) {
			plan.hint = 'Closing a lead as ' + P.CATEGORY_LABELS[target.category] + ' needs a reason and a remark.';
		}
		return plan;
	};

	/** Validates the confirmation form for a plan (field order: reason, remark). Returns '' when valid. */
	rules.validateMove = function (plan, input) {
		input = input || {};
		if (!plan.allowed) { return plan.blocked || 'This move is not allowed.'; }
		if (plan.needsReason && !input.reason_code) { return 'Select a reason.'; }
		var remarks = String(input.remarks || '').replace(/^\s+|\s+$/g, '');
		if (!remarks) { return 'Add a remark.'; }
		if (remarks.length > 500) { return 'Remarks can be at most 500 characters.'; }
		if (util.utf8Len(remarks) > 500) { return 'Remarks are too long for the database (letters outside English count as 2-3). Shorten them.'; }
		return '';
	};

	// ------------------------------------------- board presentation (pure)
	// Updated by Shawn Arakal — 2026-10-27 02:25 IST : helpers for the redesigned board; stage names, colours and
	// order always come from the server stages (nothing here knows a stage name).

	// Updated by Shawn Arakal — 2026-10-27 21:20 IST : the CRM ships Font Awesome 4.4.0, which has no fa-handshake-o (4.7);
	// fa-comments-o (discussion / negotiation) is used for the fifth open stage.
	P.OPEN_ICONS = ['fa-user-plus', 'fa-phone', 'fa-check-square-o', 'fa-file-text-o', 'fa-comments-o'];
	P.CLOSED_ICONS = { won: 'fa-trophy', lost: 'fa-times-circle', junk: 'fa-trash' };

	/**
	 * Column number ('01'.. in board order) and icon per column id. Open stages get their icon by position
	 * among the open columns (then fa-circle-o); Won/Lost/Junk by type. The virtual "Not staged" column has no number.
	 */
	rules.columnMeta = function (cols) {
		var out = {}, n = 0, open = 0;
		for (var i = 0; i < cols.length; i++) {
			var s = cols[i];
			if (s.virtual) { out[s.id] = { num: '', icon: 'fa-inbox' }; continue; }
			n++;
			var icon = P.CLOSED_ICONS[s.category];
			if (!icon) { icon = P.OPEN_ICONS[open] || 'fa-circle-o'; open++; }
			out[s.id] = { num: util.pad2(n), icon: icon };
		}
		return out;
	};

	/** Stage legend: the active stages in board order with their column number and colour. */
	rules.legend = function (stages, meta) {
		var out = [];
		for (var i = 0; i < (stages || []).length; i++) {
			var s = stages[i];
			if (s.status !== 'Active') { continue; }
			out.push({ id: s.id, name: s.name, color: util.color(s.color), num: meta && meta[s.id] ? meta[s.id].num : '' });
		}
		return out;
	};

	/** Next follow-up for a card / details: {state, when, text}; text '' when nothing is pending. */
	rules.followupText = function (fu, today) {
		var state = rules.followupState(fu, today);
		if (state === 'none') { return { state: state, when: '', text: '' }; }
		var when = util.fmtDate(fu.next_on) + (fu.next_time ? ', ' + util.fmtTime(fu.next_time) : '');
		return { state: state, when: when, text: 'Follow-up: ' + when + (state === 'overdue' ? ' (overdue)' : (state === 'today' ? ' (today)' : '')) };
	};

	/** Category of the lead's stored stage ('open' when not staged or the stage is unknown). */
	rules.leadCategory = function (lead, byId) {
		var s = lead && lead.is_staged && byId ? byId[lead.stage_id] : null;
		return s ? s.category : 'open';
	};

	/** Same rule as view_lead.php (Edit / Add Follow-up shown for Active and FS leads) plus: no follow-ups for Junk. */
	rules.canEditLead = function (lead) { return !!lead && (lead.crm_status === 'Active' || lead.crm_status === 'FS'); };
	rules.canFollowup = function (lead, category) { return rules.canEditLead(lead) && category !== 'junk'; };

	/** First ACTIVE stage of a category in board order, or null. */
	rules.firstActiveStage = function (stages, category) {
		for (var i = 0; i < (stages || []).length; i++) { if (stages[i].status === 'Active' && stages[i].category === category) { return stages[i]; } }
		return null;
	};

	/**
	 * Card menu items for a lead. ctx: {stages, byId, writes, outcomes, hasView, hasCustomerView}.
	 * Returns [{key, label, icon, category?, stageId?}] in menu order.
	 */
	rules.menuItems = function (lead, ctx) {
		var cat = rules.leadCategory(lead, ctx.byId), items = [];
		if (ctx.hasView !== false) { items.push({ key: 'view', label: 'View Lead', icon: 'fa-external-link' }); }
		if (lead && lead.customer_id && ctx.hasCustomerView) { items.push({ key: 'customer', label: 'View Customer', icon: 'fa-user' }); }
		if (rules.canEditLead(lead)) { items.push({ key: 'edit', label: 'Edit Lead', icon: 'fa-pencil' }); }
		if (rules.canFollowup(lead, cat)) {
			items.push({ key: 'followup', label: 'Add Follow-up', icon: 'fa-phone' });
			items.push({ key: 'note', label: 'Add Note', icon: 'fa-sticky-note-o' });
		}
		if (ctx.writes) { items.push({ key: 'move', label: 'Change Stage', icon: 'fa-exchange' }); }
		items.push({ key: 'history', label: 'View History', icon: 'fa-history' });
		if (ctx.writes && ctx.outcomes) {
			var marks = [['won', 'Mark as Won', 'fa-trophy'], ['lost', 'Mark as Lost', 'fa-times-circle'], ['junk', 'Mark as Junk', 'fa-trash']];
			for (var i = 0; i < marks.length; i++) {
				var st = rules.firstActiveStage(ctx.stages, marks[i][0]);
				if (st && cat !== marks[i][0]) { items.push({ key: 'mark', label: marks[i][1], icon: marks[i][2], category: marks[i][0], stageId: st.id }); }
			}
		}
		return items;
	};

	/** Funnel rows: active open stages in board order, then active won stages; pct relative to the largest count. */
	// Updated by Shawn Arakal — 2026-10-31 14:45 IST : lead counts only (no amounts).
	rules.funnel = function (stages, summary) {
		var by = {}, rows = [], max = 0, i;
		var srows = summary && summary.stages ? summary.stages : [];
		for (i = 0; i < srows.length; i++) {
			var k = srows[i].stage_id || '';
			by[k] = by[k] || { count: 0 };
			by[k].count += srows[i].count || 0;
		}
		var pick = function (cat) {
			for (var j = 0; j < (stages || []).length; j++) {
				var s = stages[j];
				if (s.status === 'Active' && s.category === cat) {
					var t = by[s.id] || { count: 0 };
					rows.push({ id: s.id, name: s.name, color: util.color(s.color), category: cat, count: t.count });
					if (t.count > max) { max = t.count; }
				}
			}
		};
		pick('open'); pick('won');
		for (i = 0; i < rows.length; i++) { rows[i].pct = max > 0 ? Math.round(rows[i].count / max * 100) : 0; }
		return rows;
	};

	/** summary.outcomes grouped by category (won, lost, junk) then reason; lead counts per group (no amounts, 31-Oct-2026). */
	rules.outcomeGroups = function (outcomes) {
		var order = ['won', 'lost', 'junk'], g = {}, out = [], i;
		for (i = 0; i < (outcomes || []).length; i++) {
			var o = outcomes[i], c = o.category;
			if (order.indexOf(c) === -1) { continue; }
			var grp = g[c] = g[c] || { category: c, label: P.CATEGORY_LABELS[c], count: 0, reasons: [], byCode: {} };
			var code = o.reason_code || '';
			var r = grp.byCode[code];
			if (!r) {
				r = grp.byCode[code] = { reason_code: code, reason: o.reason || (code ? code : (c === 'won' ? 'Converted' : 'No reason recorded')), count: 0 };
				grp.reasons.push(r);
			}
			r.count += o.count || 0;
			grp.count += o.count || 0;
		}
		for (i = 0; i < order.length; i++) {
			if (!g[order[i]]) { continue; }
			g[order[i]].reasons.sort(function (a, b) { return b.count - a.count; });
			delete g[order[i]].byCode;
			out.push(g[order[i]]);
		}
		return out;
	};

	/** Number of filled filter-panel fields (search and sort are not panel filters). */
	rules.activeFilterCount = function (f) {
		var keys = ['owner_id', 'source', 'priority', 'stage_id', 'followup', 'followup_date', 'from_date', 'to_date', 'crm_status'], n = 0;
		for (var i = 0; i < keys.length; i++) { if (f && f[keys[i]]) { n++; } }
		return n;
	};

	/** Column shown on narrow screens: the Stage View choice, else the chip the user picked, else the first column. */
	rules.currentColumn = function (cols, view, pick) {
		var has = function (id) { for (var i = 0; i < cols.length; i++) { if (cols[i].id === id) { return true; } } return false; };
		if (view && has(view)) { return view; }
		if (pick && has(pick)) { return pick; }
		return cols.length ? cols[0].id : '';
	};

	/** Summary card texts from summary.totals only ('–' while loading, 'n/a' when the server has no value). */
	rules.kpiText = function (t) {
		var dash = '\u2013', nbsp = '\u00a0';
		if (!t) {
			return { total: dash, totalSub: 'All leads in view', open: dash, openSub: nbsp, won: dash, wonSub: nbsp, lost: dash, lostSub: nbsp,
				convTime: dash, convTimeSub: 'Pipeline average (created \u2192 Won)', conv: dash, convSub: 'Won \u00f7 (Won + Lost)' };
		}
		var nn = function (v) { return v === null || v === undefined || v === '' ? 'n/a' : String(v); };
		// Updated by Shawn Arakal — 2026-10-30 01:16 IST : no lead-value money on the cards (the CRM records no lead amount, so it
		// was always ₹0).
		// Updated by Shawn Arakal — 2026-10-31 14:45 IST : no Won amount either (no price logic in the pipeline for now).
		return {
			total: nn(t.total), totalSub: 'All leads in view' + (t.unstaged > 0 ? ' \u00b7 ' + t.unstaged + ' not staged' : ''),
			open: nn(t.open), openSub: 'Leads in pipeline',
			won: nn(t.won), wonSub: nn(t.won_this_month) + ' this month',
			lost: nn(t.lost), lostSub: nn(t.lost_this_month) + ' this month \u00b7 ' + nn(t.junk) + ' junk',
			convTime: t.avg_conversion_days === null || t.avg_conversion_days === undefined ? 'n/a' : util.dec1(t.avg_conversion_days) + ' Days',
			convTimeSub: 'Pipeline average (created \u2192 Won)',
			conv: t.conversion_rate === null || t.conversion_rate === undefined ? 'n/a' : util.dec1(t.conversion_rate) + '%',
			convSub: 'Won \u00f7 (Won + Lost)'
		};
	};

	// Updated by Shawn Arakal — 2026-10-30 01:16 IST
	/** Report rows sorted by total leads (most first), then by name (A–Z). Does not change the input. */
	rules.sortByTotal = function (rows, nameOf) {
		var out = (rows || []).slice();
		out.sort(function (a, b) {
			var d = (Number(b.total) || 0) - (Number(a.total) || 0);
			if (d) { return d; }
			var x = String(nameOf(a) || '').toLowerCase(), y = String(nameOf(b) || '').toLowerCase();
			return x < y ? -1 : (x > y ? 1 : 0);
		});
		return out;
	};

	/** One page of rows: {rows, page (0-based, clamped), pages, from, to (1-based, 0 when empty), total}. */
	rules.pageRows = function (rows, page, size) {
		rows = rows || [];
		size = size > 0 ? size : 10;
		var pages = Math.max(1, Math.ceil(rows.length / size));
		var p = Math.min(Math.max(0, page | 0), pages - 1);
		var part = rows.slice(p * size, p * size + size);
		return { rows: part, page: p, pages: pages, from: part.length ? p * size + 1 : 0, to: p * size + part.length, total: rows.length };
	};

	/**
	 * Stage-list validation for the settings page (the Java service validates again).
	 * rows: [{id, name, description, category, probability, color, status, lead_count, orig_category}]
	 * Returns {ok, message, errors: [{index, field, message}]}.
	 */
	rules.validateStages = function (rows) {
		var errors = [], seen = {}, activeOpen = false, i;
		if (!rows || !rows.length) {
			return { ok: false, message: 'Add at least one stage.', errors: [{ index: -1, field: 'list', message: 'Add at least one stage.' }] };
		}
		if (rows.length > 30) { errors.push({ index: -1, field: 'list', message: 'A pipeline can have at most 30 stages.' }); }
		for (i = 0; i < rows.length; i++) {
			var r = rows[i];
			var name = String(r.name || '').replace(/^\s+|\s+$/g, '');
			if (!name) { errors.push({ index: i, field: 'name', message: 'Stage ' + (i + 1) + ' needs a name.' }); }
			else if (name.length > 150) { errors.push({ index: i, field: 'name', message: 'Stage ' + (i + 1) + ': the name can be at most 150 characters.' }); }
			else if (util.utf8Len(name) > 150) { errors.push({ index: i, field: 'name', message: 'Stage ' + (i + 1) + ': the name is too long for the database (letters outside English count as 2-3). Shorten it.' }); }
			else if (r.status === 'Active') {
				// Updated by Shawn Arakal — 2026-10-27 02:25 IST : uniqueness applies to ACTIVE stages only (as on the server);
				// a deactivated stage may share a name with an active one.
				var key = name.toLowerCase().replace(/\s+/g, ' ');
				if (seen.hasOwnProperty(key)) {
					errors.push({ index: i, field: 'name', message: 'Active stage names must be unique: "' + name + '" is used more than once.' });
				}
				seen[key] = i;
			}
			if (String(r.description || '').length > 500) { errors.push({ index: i, field: 'description', message: 'Stage ' + (i + 1) + ': the description can be at most 500 characters.' }); }
			else if (util.utf8Len(r.description) > 500) { errors.push({ index: i, field: 'description', message: 'Stage ' + (i + 1) + ': the description is too long for the database (letters outside English count as 2-3). Shorten it.' }); }
			var prob = Number(r.probability);
			if (r.probability === '' || r.probability === null || !isFinite(prob) || prob < 0 || prob > 100 || Math.round(prob) !== prob) {
				errors.push({ index: i, field: 'probability', message: 'Stage ' + (i + 1) + ': probability must be a whole number from 0 to 100.' });
			}
			if (P.CATEGORIES.indexOf(r.category) === -1) { errors.push({ index: i, field: 'category', message: 'Stage ' + (i + 1) + ': choose a type.' }); }
			var inUse = (r.lead_count | 0) > 0;
			if (inUse && r.status !== 'Active') { errors.push({ index: i, field: 'status', message: '"' + name + '" holds ' + r.lead_count + ' lead(s) and cannot be deactivated.' }); }
			// Updated by Shawn Peter Arakal — 2026-12-15 : allow changing Type even when leads exist in this stage (only delete/deactivate remain blocked).
			if (r.status === 'Active' && r.category === 'open') { activeOpen = true; }
		}
		if (!activeOpen) { errors.push({ index: -1, field: 'list', message: 'Keep at least one active stage of type Open.' }); }
		return { ok: errors.length === 0, message: errors.length ? errors[0].message : '', errors: errors };
	};

	/** Client-side parity check for API Lead Assignment rules (server re-validates all user IDs). */
	rules.validateApiAssignment = function (state) {
		var errors = [], i, s, eligibleMap = {};
		var users = state && state.users ? state.users : [];
		for (i = 0; i < users.length; i++) { eligibleMap[String(users[i].id)] = true; }
		var globalEnabled = !!(state && state.globalEnabled);
		var defaultUid = state && state.defaultUserId ? String(state.defaultUserId) : '';
		if (defaultUid && !eligibleMap[defaultUid]) {
			errors.push({ source: 'GLOBAL', field: 'default_user_id', message: 'Selected Default Assignee is not active or eligible for this branch.' });
		}
		var sources = state && state.sources ? state.sources : [];
		var anySource = false, allEnabled = sources.length > 0;
		for (i = 0; i < sources.length; i++) {
			s = sources[i];
			var uid = s.user_id ? String(s.user_id) : '';
			if (uid && !eligibleMap[uid]) {
				errors.push({ source: s.source, field: 'user_id', message: 'Selected assignee for ' + (s.label || s.source) + ' is not active or eligible for this branch.' });
			}
			if (s.enabled && !uid) {
				errors.push({ source: s.source, field: 'user_id', message: 'Select an assignee for ' + (s.label || s.source) + ' when source-wise assignment is enabled.' });
			}
			if (s.enabled && uid) { anySource = true; }
			if (!s.enabled) { allEnabled = false; }
		}
		if (globalEnabled && !defaultUid && (!anySource || !allEnabled)) {
			errors.push({ source: 'GLOBAL', field: 'default_user_id',
				message: !anySource
					? 'Select a Default Assignee (or configure at least one source) when Automatic Assignment is enabled.'
					: 'Select a Default Assignee to handle unconfigured sources while Automatic Assignment is enabled.' });
		}
		return { ok: errors.length === 0, message: errors.length ? errors[0].message : '', errors: errors };
	};

	// ---------------------------------------------------------------- adapter

	/**
	 * Data adapter: calls the existing PHP AJAX endpoints (which call the Java /rest/pipeline service).
	 * Failures are always rejected with the reason; there is no fallback data of any kind.
	 * cfg: {token, urls: {board, move, history, save, defaults}, initialStages, canManage, writesEnabled, loadError}
	 */
	P.createLiveAdapter = function (cfg) {
		// Updated by Shawn Arakal — 2026-10-17 01:13 IST
		// Stages rendered by the server; replaced by the latest save so "Discard changes" never goes back to stale data.
		var stagesCache = util.clone(cfg.initialStages || []);
		// Updated by Shawn Arakal — 2026-10-27 02:25 IST : standard stages the company does not have yet (from getStages /
		// createDefaultStages); kept in step with the latest server answer.
		var missingCache = util.clone(cfg.missingDefaults || []);
		function keep(d) {
			if (d && d.stages) { stagesCache = util.clone(d.stages); }
			if (d && Object.prototype.toString.call(d.missing_default_stages) === '[object Array]') { missingCache = util.clone(d.missing_default_stages); }
			return d;
		}
		function post(url, payload) {
			return new Promise(function (resolve, reject) {
				var $ = root.jQuery;
				if (!$ || !url) { reject(util.error('CLIENT', 'The page did not finish loading. Reload the page.')); return; }
				$.ajax({ url: url, type: 'POST', data: payload, dataType: 'json', timeout: 30000, headers: { 'X-Pipeline-Token': cfg.token } })
					.done(function (r) {
						if (r && r.status === 'Success') { resolve(r.data || {}); }
						else { reject(util.error((r && r.code) || 'ERROR', (r && r.message) || 'The request failed.', 200, r && r.detail)); }
					})
					.fail(function (xhr, textStatus) {
						var r = xhr && xhr.responseJSON;
						if (r && r.status === 'Error') { reject(util.error(r.code, r.message, xhr.status, r.detail)); return; }
						if (textStatus === 'timeout') { reject(util.error('TIMEOUT', 'The server took too long to respond. Nothing was changed on this page; refresh to check.')); return; }
						if (!xhr || xhr.status === 0) { reject(util.error('NETWORK', 'Network error. Check your connection and try again.')); return; }
						// An expired session is redirected to the HTML login page by the controller constructor.
						if (xhr.responseText && /^\s*</.test(xhr.responseText)) { reject(util.error('SESSION', 'Your session has expired. Reload the page and log in again.', xhr.status)); return; }
						reject(util.error('HTTP_' + xhr.status, 'The request failed (HTTP ' + xhr.status + ').', xhr.status));
					});
			});
		}
		return {
			getBoard: function (filters, page) {
				var p = {};
				for (var k in filters) { if (filters.hasOwnProperty(k)) { p[k] = filters[k]; } }
				p.limit = page.limit; p.offset = page.offset;
				return post(cfg.urls.board, p);
			},
			// Updated by Shawn Arakal — 2026-10-31 19:39 IST : dashboard figures with the same filters as the board (no page).
			getAnalytics: function (filters) {
				var p = {};
				for (var k in filters) { if (filters.hasOwnProperty(k)) { p[k] = filters[k]; } }
				return post(cfg.urls.analytics, p);
			},
			moveLead: function (input) { return post(cfg.urls.move, input); },
			getHistory: function (leadId) { return post(cfg.urls.history, { lead_id: leadId }); },
			getStages: function () {
				if (cfg.loadError) { return Promise.reject(util.error('LOAD', 'Pipeline stages could not be loaded: ' + cfg.loadError + ' Reload the page to try again.')); }
				return Promise.resolve({ stages: util.clone(stagesCache), can_manage: !!cfg.canManage, writes_enabled: cfg.writesEnabled === true, reasons: P.REASONS,
					missing_default_stages: util.clone(missingCache) });
			},
			// Updated by Shawn Arakal — 2026-10-30 01:16 IST : deleted = ids of existing stages deleted on the page.
			saveStages: function (rows, deleted) {
				var body = { stages: JSON.stringify(rows) };
				if (deleted && deleted.length) { body.deleted = JSON.stringify(deleted); }
				return post(cfg.urls.save, body).then(keep);
			},
			createDefaultStages: function () { return post(cfg.urls.defaults, {}).then(keep); },
			getApiAssignment: function (branchId) {
				var body = {};
				if (branchId) { body.branch_id = String(branchId); }
				return post(cfg.urls.load, body);
			},
			saveApiAssignment: function (settings, branchId) {
				var body = { settings: JSON.stringify(settings) };
				if (branchId) { body.branch_id = String(branchId); }
				return post(cfg.urls.save, body);
			}
		};
	};
})(window);
