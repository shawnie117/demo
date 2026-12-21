/**
 * MI-Btrack Lead Pipeline: dashboard view (charts).
 * Author/Developer: Shawn Arakal. Created 31 October 2026, 19:44 IST.
 *
 * A "Board | Dashboard" switch on the Lead Pipeline page. The dashboard draws charts from the data the board already
 * loaded (summary + reports: server totals, same filters, same access scope) and from one extra read-only call,
 * getAnalytics (monthly trend, follow-up buckets, days in each stage). Charts use amCharts 4, the library of the CRM's
 * own analysis pages (assets/js/charts/*), loaded only when the dashboard is opened for the first time. Every chart has
 * "Show as table" with the same numbers. Nothing here writes data, and the board works exactly as before.
 */
(function (root) {
	'use strict';

	var P = root.MIPipeline = root.MIPipeline || {};
	var util = P.util, rules = P.rules, ui = P.ui;
	var UNSTAGED = '__unstaged__';
	var COLORS = { open: '#3598dc', won: '#10b981', lost: '#ef4444', junk: '#64748b', unstaged: '#94a3b8', created: '#3598dc', overdue: '#ef4444', today: '#f59e0b' };
	var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function esc(s) { return util.esc(s); }
	function n0(v) { return v | 0; }
	function hasNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }

	// --------------------------------------------------------------- data (pure; unit tested)

	var D = P.dash = {};

	/** "Leads by stage": the board's columns in board order (Not staged first), lead counts from the server totals. */
	D.stageBars = function (cols, summary, meta) {
		var counts = {}, out = [], i;
		var rows = summary && summary.stages ? summary.stages : [];
		for (i = 0; i < rows.length; i++) { var k = rows[i].stage_id || UNSTAGED; counts[k] = (counts[k] || 0) + n0(rows[i].count); }
		for (i = 0; i < (cols || []).length; i++) {
			var s = cols[i], m = (meta || {})[s.id] || {};
			out.push({ id: s.id, name: (m.num ? m.num + '. ' : '') + s.name, count: counts[s.id] || 0,
				color: s.virtual ? COLORS.unstaged : util.color(s.color), category: s.virtual ? 'unstaged' : s.category });
		}
		return out;
	};

	/** "Pipeline status": open leads with a stage, not staged, won, lost, junk (summary.totals; open includes not staged). */
	D.statusSlices = function (totals) {
		var t = totals || {}, uns = n0(t.unstaged);
		return [
			{ key: 'open', label: 'Open (in a stage)', value: Math.max(0, n0(t.open) - uns), color: COLORS.open },
			{ key: 'unstaged', label: 'Not staged', value: uns, color: COLORS.unstaged },
			{ key: 'won', label: 'Won', value: n0(t.won), color: COLORS.won },
			{ key: 'lost', label: 'Lost', value: n0(t.lost), color: COLORS.lost },
			{ key: 'junk', label: 'Junk', value: n0(t.junk), color: COLORS.junk }
		];
	};

	/** Staging coverage: leads with a stage out of all leads in view. */
	D.coverage = function (totals) {
		var t = totals || {}, total = n0(t.total), staged = Math.max(0, total - n0(t.unstaged));
		return { total: total, staged: staged, pct: total ? Math.round(staged * 1000 / total) / 10 : 0 };
	};

	function reportRow(r, name) {
		return { name: name, total: n0(r.total), open: n0(r.open), won: n0(r.won), lost: n0(r.lost), junk: n0(r.junk),
			rate: hasNum(r.conversion_rate) ? Number(r.conversion_rate) : null };
	}

	/** "Lead sources": per source, most leads first (reports.by_source). */
	D.sourceBars = function (rows) {
		var name = function (r) { return util.sourceLabel(r.source || 'MANUAL'); };
		return rules.sortByTotal(rows || [], name).map(function (r) { return reportRow(r, name(r)); });
	};

	/** "Salesperson performance": the `limit` salespersons with the most leads (reports.by_owner). */
	D.ownerBars = function (rows, limit) {
		var name = function (r) { return r.owner_name || (r.owner_id ? 'User ' + r.owner_id : 'No salesperson'); };
		return rules.sortByTotal(rows || [], name).slice(0, limit || 10).map(function (r) { return reportRow(r, name(r)); });
	};

	/** "Why leads are lost or junk": one bar per type + reason (summary.outcomes), most leads first. */
	D.reasonBars = function (outcomes) {
		var g = {}, out = [];
		(outcomes || []).forEach(function (o) {
			if (o.category !== 'lost' && o.category !== 'junk') { return; }
			var reason = o.reason || 'No reason recorded', k = o.category + '|' + reason;
			if (!g[k]) {
				g[k] = { category: o.category, reason: reason, name: (o.category === 'lost' ? 'Lost: ' : 'Junk: ') + reason, count: 0,
					color: o.category === 'lost' ? COLORS.lost : COLORS.junk };
				out.push(g[k]);
			}
			g[k].count += n0(o.count);
		});
		out.sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); });
		return out;
	};

	/** "Mmm YYYY" for "YYYY-MM". */
	D.monthLabel = function (ym) {
		var p = String(ym || '').split('-'), i = parseInt(p[1], 10) - 1;
		return MONTHS[i] ? MONTHS[i] + ' ' + p[0] : String(ym || '');
	};

	/** Monthly trend rows (getAnalytics months, oldest first). */
	D.monthRows = function (months) {
		return (months || []).map(function (m) {
			return { month: m.month, label: D.monthLabel(m.month), created: n0(m.created), won: n0(m.won), lost: n0(m.lost), junk: n0(m.junk) };
		});
	};

	/** Follow-up buckets (getAnalytics followups). */
	D.followupBars = function (fu) {
		var f = fu || {};
		return [
			{ key: 'overdue', name: 'Overdue', count: n0(f.overdue), color: COLORS.overdue },
			{ key: 'today', name: 'Due today', count: n0(f.today), color: COLORS.today },
			{ key: 'upcoming', name: 'Upcoming', count: n0(f.upcoming), color: COLORS.open },
			{ key: 'none', name: 'No pending follow-up', count: n0(f.none), color: COLORS.unstaged }
		];
	};

	/** "Average days in each stage" (getAnalytics stage_time), in board stage order; deleted stages last as "Removed stage". */
	D.stageTimeBars = function (rows, stages, meta) {
		var byId = {}, order = {};
		(stages || []).forEach(function (s, i) { byId[s.id] = s; order[s.id] = i; });
		var out = (rows || []).filter(function (r) { return n0(r.completed) + n0(r.current) > 0; }).map(function (r) {
			var s = byId[r.stage_id], m = (meta || {})[r.stage_id] || {};
			return { id: r.stage_id, name: s ? (m.num ? m.num + '. ' : '') + s.name : 'Removed stage', color: s ? util.color(s.color) : COLORS.unstaged,
				avg: hasNum(r.avg_days) ? Number(r.avg_days) : null, completed: n0(r.completed),
				avgCurrent: hasNum(r.avg_days_current) ? Number(r.avg_days_current) : null, current: n0(r.current),
				ord: s ? order[r.stage_id] : 9999 };
		});
		out.sort(function (a, b) { return a.ord - b.ord || (a.name < b.name ? -1 : 1); });
		return out;
	};

	/** Number formatting for tables: 1 decimal, or "n/a". */
	function dec(v) { return v === null || v === undefined ? 'n/a' : util.dec1(v); }
	function pct(v) { return v === null || v === undefined ? 'n/a' : util.dec1(v) + '%'; }

	// --------------------------------------------------------------- panels

	/**
	 * Panel definitions, in page order. span: grid columns of 3 (2 = wide). source: 'board' (data of the board answer)
	 * or 'analytics' (getAnalytics).
	 */
	var PANELS = [
		{ id: 'stage', title: 'Leads by stage', span: 2, source: 'board', note: 'The board columns, in board order. Click a bar to open that stage on the board.' },
		{ id: 'status', title: 'Pipeline status', span: 1, source: 'board' },
		{ id: 'trend', title: 'Leads created and closed, by month', span: 2, source: 'analytics', note: 'Created: leads added that month. Won / Lost / Junk: moves into a stage of that type that month.' },
		{ id: 'followups', title: 'Follow-ups', span: 1, source: 'analytics', note: 'Pending follow-ups by date, as the follow-up filter counts them.' },
		{ id: 'owners', title: 'Salesperson performance (top 10)', span: 2, source: 'board' },
		{ id: 'sources', title: 'Lead sources', span: 1, source: 'board' },
		{ id: 'stagetime', title: 'Average days in each stage', span: 2, source: 'analytics', note: 'From the stage history: how long leads stayed in a stage before the next change, and how long the leads still in it have been there.' },
		{ id: 'reasons', title: 'Why leads are lost or junk', span: 1, source: 'board' }
	];

	P.mountDashboard = function ($, cfg, board) {
		var S = board.state;
		var $root = $('#pl_board_root'), $dash = $('#pl_dash'), $grid = $('#pl_dash_grid'), $status = $('#pl_dash_status'), $cov = $('#pl_dash_coverage');
		var D2 = { mode: 'board', charts: {}, chartsReady: false, chartsFailed: false, chartsLoading: null, analytics: null, analyticsError: null,
			analyticsSeq: 0, analyticsStale: true, analyticsLoading: false };
		var reducedMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

		// ---- skeleton
		var h = '';
		$.each(PANELS, function (i, p) {
			h += '<figure class="pl-dash-panel pl-dash-span' + p.span + '" id="dash_' + p.id + '" aria-labelledby="dash_' + p.id + '_title">' +
				'<figcaption class="pl-dash-head"><h3 class="pl-dash-title" id="dash_' + p.id + '_title">' + esc(p.title) + '</h3>' +
				'<button type="button" class="btn btn-link btn-xs pl-dash-tbl-btn" data-table="' + p.id + '" aria-expanded="false" aria-controls="dash_' + p.id + '_table">Show as table</button></figcaption>' +
				(p.note ? '<p class="pl-dash-note">' + esc(p.note) + '</p>' : '') +
				'<div class="pl-dash-chart" id="dash_' + p.id + '_chart" role="img" aria-label="' + esc(p.title) + ' chart. Use Show as table for the numbers."></div>' +
				'<div class="pl-dash-msg" id="dash_' + p.id + '_msg" role="status"></div>' +
				'<div class="table-responsive pl-dash-table" id="dash_' + p.id + '_table" style="display: none;"></div>' +
				'</figure>';
		});
		$grid.html(h);

		// ---- chart library (amCharts 4), loaded once on first use with same-origin fallback
		function loadScript(src) {
			return new Promise(function (resolve, reject) {
				var existing = root.document.querySelector('script[data-pl-chart-src="' + src + '"]');
				if (existing && existing.getAttribute('data-loaded') === '1') { resolve(); return; }
				var s = root.document.createElement('script');
				s.src = src;
				s.async = false;
				s.setAttribute('data-pl-chart-src', src);
				s.onload = function () { s.setAttribute('data-loaded', '1'); resolve(); };
				s.onerror = function () {
					if (s.parentNode) { s.parentNode.removeChild(s); }
					reject(new Error('The chart library could not be loaded (' + src + ').'));
				};
				root.document.head.appendChild(s);
			});
		}
		function loadSequence(files) {
			var p = Promise.resolve();
			$.each(files, function (i, f) { p = p.then(function () { return loadScript(f); }); });
			return p.then(function () {
				if (!root.am4core || !root.am4charts) { throw new Error('The chart library did not start.'); }
				if (!reducedMotion && root.am4themes_animated) { root.am4core.useTheme(root.am4themes_animated); }
			});
		}
		function buildFallbackUrls(primaryFiles) {
			if (cfg.chartsFallback && cfg.chartsFallback.length) { return cfg.chartsFallback.slice(); }
			var out = [], i, m;
			for (i = 0; i < primaryFiles.length; i++) {
				m = String(primaryFiles[i] || '').replace(/^https?:\/\/[^/]+/i, '');
				if (m && m !== primaryFiles[i]) { out.push(m); }
			}
			return out;
		}
		function loadCharts() {
			if (root.am4core && root.am4charts) { return Promise.resolve(); }
			if (D2.chartsLoading) { return D2.chartsLoading; }
			var files = (cfg.charts || []).slice();
			if (!files.length) { return Promise.reject(new Error('No chart library is configured.')); }
			D2.chartsLoading = loadSequence(files).then(null, function (primaryErr) {
				var fallbackFiles = buildFallbackUrls(files);
				if (root.console && root.console.warn) {
					root.console.warn('[Lead Pipeline] Primary chart load failed:', primaryErr && primaryErr.message ? primaryErr.message : primaryErr);
				}
				if (!fallbackFiles.length || fallbackFiles.join('|') === files.join('|')) {
					throw primaryErr;
				}
				return loadSequence(fallbackFiles);
			});
			D2.chartsLoading.then(null, function () { D2.chartsLoading = null; });
			return D2.chartsLoading;
		}

		// ---- helpers
		function dispose(id) {
			if (D2.charts[id]) { try { D2.charts[id].dispose(); } catch (e) { /* already gone */ } delete D2.charts[id]; }
		}
		function msg(id, text, cls) {
			$('#dash_' + id + '_msg').attr('class', 'pl-dash-msg' + (cls ? ' ' + cls : '')).text(text || '').toggle(!!text);
			$('#dash_' + id + '_chart').toggle(!text);
		}
		function table(id, head, rows) {
			var t = '<table class="table table-striped table-bordered table-hover table-condensed"><thead><tr>';
			$.each(head, function (i, c) { t += '<th scope="col">' + esc(c) + '</th>'; });
			t += '</tr></thead><tbody>';
			$.each(rows, function (i, r) {
				t += '<tr>';
				$.each(r, function (j, c) { t += j === 0 ? '<th scope="row">' + esc(c) + '</th>' : '<td>' + esc(c) + '</td>'; });
				t += '</tr>';
			});
			if (!rows.length) { t += '<tr><td colspan="' + head.length + '">No data.</td></tr>'; }
			$('#dash_' + id + '_table').html(t + '</tbody></table>');
		}
		function setHeight(id, px) { $('#dash_' + id + '_chart').css('height', Math.max(180, Math.round(px)) + 'px'); }

		function am() { return { core: root.am4core, charts: root.am4charts }; }

		/** Horizontal bars, one colour per bar (field color). */
		function hbar(id, data, field, unit, onHit) {
			var A = am();
			setHeight(id, data.length * 30 + 50);
			var c = A.core.create('dash_' + id + '_chart', A.charts.XYChart);
			c.data = data;
			c.paddingRight = 28;
			var cat = c.yAxes.push(new A.charts.CategoryAxis());
			cat.dataFields.category = 'name';
			cat.renderer.inversed = true;
			cat.renderer.grid.template.location = 0;
			cat.renderer.minGridDistance = 8;
			cat.renderer.labels.template.fontSize = 12;
			cat.renderer.labels.template.truncate = true;
			cat.renderer.labels.template.maxWidth = 170;
			var val = c.xAxes.push(new A.charts.ValueAxis());
			val.min = 0;
			val.maxPrecision = field === 'count' ? 0 : 1;
			val.renderer.labels.template.fontSize = 11;
			var s = c.series.push(new A.charts.ColumnSeries());
			s.dataFields.valueX = field;
			s.dataFields.categoryY = 'name';
			s.columns.template.propertyFields.fill = 'color';
			s.columns.template.propertyFields.stroke = 'color';
			s.columns.template.height = A.core.percent(70);
			s.columns.template.tooltipText = '{categoryY}: [bold]{valueX}[/] ' + unit;
			var lb = s.bullets.push(new A.charts.LabelBullet());
			lb.label.text = '{valueX}';
			lb.label.fontSize = 11;
			lb.label.horizontalCenter = 'left';
			lb.label.dx = 4;
			lb.label.truncate = false;
			lb.label.hideOversized = false;
			lb.locationX = 1;
			if (onHit) {
				s.columns.template.cursorOverStyle = A.core.MouseCursorStyle.pointer;
				s.columns.template.events.on('hit', function (ev) { onHit(ev.target.dataItem.dataContext); });
			}
			return c;
		}

		/** Stacked horizontal bars: Open / Won / Lost / Junk per row. */
		function stacked(id, data) {
			var A = am();
			setHeight(id, data.length * 30 + 90);
			var c = A.core.create('dash_' + id + '_chart', A.charts.XYChart);
			c.data = data;
			var cat = c.yAxes.push(new A.charts.CategoryAxis());
			cat.dataFields.category = 'name';
			cat.renderer.inversed = true;
			cat.renderer.grid.template.location = 0;
			cat.renderer.minGridDistance = 8;
			cat.renderer.labels.template.fontSize = 12;
			cat.renderer.labels.template.truncate = true;
			cat.renderer.labels.template.maxWidth = 170;
			var val = c.xAxes.push(new A.charts.ValueAxis());
			val.min = 0;
			val.maxPrecision = 0;
			val.renderer.labels.template.fontSize = 11;
			$.each([['open', 'Open'], ['won', 'Won'], ['lost', 'Lost'], ['junk', 'Junk']], function (i, k) {
				var s = c.series.push(new A.charts.ColumnSeries());
				s.name = k[1];
				s.dataFields.valueX = k[0];
				s.dataFields.categoryY = 'name';
				s.stacked = true;
				s.columns.template.fill = A.core.color(COLORS[k[0]]);
				s.columns.template.stroke = A.core.color(COLORS[k[0]]);
				s.columns.template.height = A.core.percent(70);
				s.columns.template.tooltipText = '{categoryY}: {name} [bold]{valueX}[/]';
			});
			c.legend = new A.charts.Legend();
			c.legend.position = 'top';
			c.legend.fontSize = 12;
			c.legend.markers.template.width = 12;
			c.legend.markers.template.height = 12;
			return c;
		}

		function donut(id, data) {
			var A = am(), total = 0;
			$.each(data, function (i, d) { total += d.value; });
			setHeight(id, 260);
			var c = A.core.create('dash_' + id + '_chart', A.charts.PieChart);
			c.data = data.filter(function (d) { return d.value > 0; });
			c.innerRadius = A.core.percent(55);
			var s = c.series.push(new A.charts.PieSeries());
			s.dataFields.value = 'value';
			s.dataFields.category = 'label';
			s.slices.template.propertyFields.fill = 'color';
			s.slices.template.stroke = A.core.color('#fff');
			s.slices.template.strokeWidth = 2;
			s.slices.template.tooltipText = "{category}: [bold]{value}[/] ({value.percent.formatNumber('#.0')}%)";
			s.labels.template.disabled = true;
			s.ticks.template.disabled = true;
			var lbl = c.seriesContainer.createChild(A.core.Label);
			lbl.text = String(total) + '\nleads';
			lbl.textAlign = 'middle';
			lbl.horizontalCenter = 'middle';
			lbl.verticalCenter = 'middle';
			lbl.fontSize = 16;
			c.legend = new A.charts.Legend();
			c.legend.position = 'bottom';
			c.legend.fontSize = 12;
			c.legend.markers.template.width = 12;
			c.legend.markers.template.height = 12;
			return c;
		}

		function trendChart(id, data) {
			var A = am();
			setHeight(id, 300);
			var c = A.core.create('dash_' + id + '_chart', A.charts.XYChart);
			c.data = data;
			var cat = c.xAxes.push(new A.charts.CategoryAxis());
			cat.dataFields.category = 'label';
			cat.renderer.grid.template.location = 0;
			cat.renderer.minGridDistance = 30;
			cat.renderer.labels.template.fontSize = 11;
			var val = c.yAxes.push(new A.charts.ValueAxis());
			val.min = 0;
			val.maxPrecision = 0;
			val.renderer.labels.template.fontSize = 11;
			var col = c.series.push(new A.charts.ColumnSeries());
			col.name = 'Created';
			col.dataFields.valueY = 'created';
			col.dataFields.categoryX = 'label';
			col.columns.template.fill = A.core.color(COLORS.created);
			col.columns.template.stroke = A.core.color(COLORS.created);
			col.columns.template.width = A.core.percent(55);
			col.columns.template.tooltipText = '{categoryX}: created [bold]{valueY}[/]';
			$.each([['won', 'Won'], ['lost', 'Lost'], ['junk', 'Junk']], function (i, k) {
				var s = c.series.push(new A.charts.LineSeries());
				s.name = k[1];
				s.dataFields.valueY = k[0];
				s.dataFields.categoryX = 'label';
				s.stroke = A.core.color(COLORS[k[0]]);
				s.strokeWidth = 2;
				var b = s.bullets.push(new A.charts.CircleBullet());
				b.circle.fill = A.core.color(COLORS[k[0]]);
				b.circle.radius = 4;
				b.tooltipText = '{categoryX}: ' + k[1] + ' [bold]{valueY}[/]';
			});
			c.legend = new A.charts.Legend();
			c.legend.position = 'top';
			c.legend.fontSize = 12;
			c.legend.markers.template.width = 12;
			c.legend.markers.template.height = 12;
			return c;
		}

		function stageTimeChart(id, data) {
			var A = am();
			setHeight(id, data.length * 38 + 90);
			var c = A.core.create('dash_' + id + '_chart', A.charts.XYChart);
			c.data = data;
			var cat = c.yAxes.push(new A.charts.CategoryAxis());
			cat.dataFields.category = 'name';
			cat.renderer.inversed = true;
			cat.renderer.grid.template.location = 0;
			cat.renderer.minGridDistance = 8;
			cat.renderer.cellStartLocation = 0.1;
			cat.renderer.cellEndLocation = 0.9;
			cat.renderer.labels.template.fontSize = 12;
			cat.renderer.labels.template.truncate = true;
			cat.renderer.labels.template.maxWidth = 170;
			var val = c.xAxes.push(new A.charts.ValueAxis());
			val.min = 0;
			val.renderer.labels.template.fontSize = 11;
			$.each([['avg', 'Completed stays (avg days)', '#3598dc', 'completed'], ['avgCurrent', 'Leads still there (avg days so far)', '#f59e0b', 'current']], function (i, k) {
				var s = c.series.push(new A.charts.ColumnSeries());
				s.name = k[1];
				s.dataFields.valueX = k[0];
				s.dataFields.categoryY = 'name';
				s.columns.template.fill = A.core.color(k[2]);
				s.columns.template.stroke = A.core.color(k[2]);
				s.columns.template.tooltipText = '{categoryY}: {name} [bold]{valueX}[/] ({' + k[3] + '} leads)';
			});
			c.legend = new A.charts.Legend();
			c.legend.position = 'top';
			c.legend.fontSize = 12;
			c.legend.markers.template.width = 12;
			c.legend.markers.template.height = 12;
			return c;
		}

		// ---- one panel
		function draw(id, make) {
			dispose(id);
			if (!D2.chartsReady) { return; }
			try { D2.charts[id] = make(); } catch (e) {
				msg(id, 'This chart could not be drawn. The numbers are in the table.', 'pl-dash-msg-warn');
				$('#dash_' + id + '_table').show();
				$('.pl-dash-tbl-btn[data-table=' + id + ']').attr('aria-expanded', 'true').text('Hide table');
			}
		}

		function renderBoardPanels() {
			var t = S.summary ? (S.summary.totals || {}) : null;
			if (!S.summary) {
				$.each(PANELS, function (i, p) { if (p.source === 'board') { dispose(p.id); msg(p.id, 'No data: the pipeline could not be loaded.', 'pl-dash-msg-warn'); table(p.id, ['-'], []); } });
				$cov.empty();
				return;
			}
			// Coverage strip
			var cv = D.coverage(t);
			$cov.html('<span class="pl-dash-cov-label">Leads with a stage: <strong>' + cv.staged + '</strong> of <strong>' + cv.total + '</strong> (' + util.dec1(cv.pct) + '%)</span>' +
				'<span class="pl-dash-cov-track" aria-hidden="true"><span class="pl-dash-cov-bar" style="width:' + Math.min(100, cv.pct) + '%;"></span></span>' +
				(cv.total && cv.staged < cv.total ? '<span class="pl-dash-cov-hint">Charts by stage, outcome and time in stage cover only leads that have a stage. Move leads into stages on the board to fill them.</span>' : ''));

			// Leads by stage
			var sb = D.stageBars(S.cols, S.summary, S.meta);
			table('stage', ['Stage', 'Leads'], $.map(sb, function (r) { return [[r.name, r.count]]; }));
			if (!sb.length) { dispose('stage'); msg('stage', S.stages.length ? 'No leads match the filters.' : 'No pipeline stages exist yet.'); }
			else { msg('stage', ''); draw('stage', function () { return hbar('stage', sb, 'count', 'leads', function (d) { openStage(d.id); }); }); }

			// Pipeline status
			var ss = D.statusSlices(t), tot = n0(t.total);
			table('status', ['Status', 'Leads', 'Share'], $.map(ss, function (r) { return [[r.label, r.value, tot ? util.dec1(r.value * 100 / tot) + '%' : 'n/a']]; }));
			if (!tot) { dispose('status'); msg('status', 'No leads match the filters.'); }
			else { msg('status', ''); draw('status', function () { return donut('status', ss); }); }

			// Salesperson performance + sources (reports come with the first page)
			var rep = S.reports || {};
			var ob = D.ownerBars(rep.by_owner, 10);
			table('owners', ['Salesperson', 'Total', 'Open', 'Won', 'Lost', 'Junk', 'Conversion'], $.map(ob, function (r) { return [[r.name, r.total, r.open, r.won, r.lost, r.junk, pct(r.rate)]]; }));
			if (!ob.length) { dispose('owners'); msg('owners', 'No leads match the filters.'); }
			else { msg('owners', ''); draw('owners', function () { return stacked('owners', ob); }); }
			var sr = D.sourceBars(rep.by_source);
			table('sources', ['Source', 'Total', 'Open', 'Won', 'Lost', 'Junk', 'Conversion'], $.map(sr, function (r) { return [[r.name, r.total, r.open, r.won, r.lost, r.junk, pct(r.rate)]]; }));
			if (!sr.length) { dispose('sources'); msg('sources', 'No leads match the filters.'); }
			else { msg('sources', ''); draw('sources', function () { return stacked('sources', sr); }); }

			// Lost / junk reasons
			var rb = D.reasonBars(S.summary.outcomes);
			table('reasons', ['Reason', 'Leads'], $.map(rb, function (r) { return [[r.name, r.count]]; }));
			if (!rb.length) {
				dispose('reasons');
				msg('reasons', S.outcomes ? 'No lead in view is Lost or Junk.' : 'Lost and Junk reasons need the database update V001.');
			} else { msg('reasons', ''); draw('reasons', function () { return hbar('reasons', rb, 'count', 'leads'); }); }
		}

		function renderAnalyticsPanels() {
			var ids = ['trend', 'followups', 'stagetime'];
			if (D2.analyticsLoading && !D2.analytics) {
				$.each(ids, function (i, id) { dispose(id); msg(id, 'Loading\u2026'); });
				return;
			}
			if (D2.analyticsError) {
				var e = D2.analyticsError;
				// Updated by Shawn Arakal — 2026-10-31 20:17 IST : an older pipeline service has no getAnalytics; one plain
				// sentence (the service's own 404 text only repeated it).
				var why = (e.http === 404 || e.code === 'NOT_DEPLOYED' || e.code === 'NOT_FOUND')
					? 'Not available yet: this chart needs the updated pipeline service (Java).' : 'Not available: ' + (e.message || 'the request failed.');
				$.each(ids, function (i, id) { dispose(id); msg(id, why, 'pl-dash-msg-warn'); table(id, ['-'], []); });
				return;
			}
			var a = D2.analytics;
			if (!a) { return; }
			var mr = D.monthRows(a.months), any = false;
			$.each(mr, function (i, r) { if (r.created || r.won || r.lost || r.junk) { any = true; } });
			table('trend', ['Month', 'Created', 'Won', 'Lost', 'Junk'], $.map(mr, function (r) { return [[r.label, r.created, r.won, r.lost, r.junk]]; }));
			if (!any) { dispose('trend'); msg('trend', 'No lead was created or closed in the last 6 months.'); }
			else { msg('trend', ''); draw('trend', function () { return trendChart('trend', mr); }); }

			var fb = D.followupBars(a.followups);
			table('followups', ['Follow-up', 'Leads'], $.map(fb, function (r) { return [[r.name, r.count]]; }));
			if (!n0(a.total)) { dispose('followups'); msg('followups', 'No leads match the filters.'); }
			else { msg('followups', ''); draw('followups', function () { return hbar('followups', fb, 'count', 'leads'); }); }

			var tb = D.stageTimeBars(a.stage_time, S.stages, S.meta);
			table('stagetime', ['Stage', 'Completed stays', 'Avg days (completed)', 'Leads still there', 'Avg days so far'],
				$.map(tb, function (r) { return [[r.name, r.completed, dec(r.avg), r.current, dec(r.avgCurrent)]]; }));
			if (!tb.length) {
				dispose('stagetime');
				msg('stagetime', a.outcomes_tracked ? 'No stage change has been recorded for the leads in view yet.' : 'Days in stage need the database update V001.');
			} else { msg('stagetime', ''); draw('stagetime', function () { return stageTimeChart('stagetime', tb); }); }
		}

		function fetchAnalytics() {
			var seq = ++D2.analyticsSeq;
			D2.analyticsStale = false;
			D2.analyticsLoading = true;
			D2.analytics = null;
			D2.analyticsError = null;
			renderAnalyticsPanels();
			var f = board.filters();
			if (f.from_date && f.to_date && f.from_date > f.to_date) { D2.analyticsLoading = false; return; }
			board.adapter.getAnalytics(f).then(function (d) {
				if (seq !== D2.analyticsSeq) { return; }
				D2.analyticsLoading = false;
				D2.analytics = d || {};
				if (D2.mode === 'dash') { renderAnalyticsPanels(); }
			}, function (e) {
				if (seq !== D2.analyticsSeq) { return; }
				D2.analyticsLoading = false;
				D2.analyticsError = e || {};
				if (D2.mode === 'dash') { renderAnalyticsPanels(); }
			});
		}

		function renderAll() {
			renderBoardPanels();
			if (D2.analyticsStale) { fetchAnalytics(); } else { renderAnalyticsPanels(); }
		}

		function show() {
			$status.attr('class', 'pl-dash-status').text('Loading charts\u2026').show();
			loadCharts().then(function () {
				D2.chartsReady = true;
				D2.chartsFailed = false;
				$status.hide().empty();
				if (D2.mode === 'dash') {
					renderAll();
					$('.pl-dash-chart').show();
					$('.pl-dash-table').hide();
					$('.pl-dash-tbl-btn').attr('aria-expanded', 'false').text('Show as table');
				}
			}, function (e) {
				D2.chartsReady = false;
				D2.chartsFailed = true;
				$status.attr('class', 'pl-dash-status pl-dash-status-warn').html(
					'<span class="pl-dash-status-msg"><i class="fa fa-info-circle" aria-hidden="true"></i> ' +
					esc('Charts are unavailable right now; numerical tables are shown below.') + '</span>' +
					'<button type="button" class="btn btn-default btn-xs" id="pl_dash_retry"><i class="fa fa-refresh" aria-hidden="true"></i> Retry Charts</button>'
				).show();
				if (root.console && root.console.warn && e && e.message) {
					root.console.warn('[Lead Pipeline] Chart fallback active:', e.message);
				}
				renderAll();
				$('.pl-dash-chart').hide();
				$('.pl-dash-table').show();
				$('.pl-dash-tbl-btn').attr('aria-expanded', 'true').text('Hide table');
			});
		}

		function setMode(mode, focus) {
			D2.mode = mode === 'dash' ? 'dash' : 'board';
			var dash = D2.mode === 'dash';
			$root.toggleClass('pl-mode-dash', dash);
			$dash.toggle(dash);
			$('#pl_view_board').toggleClass('active', !dash).attr('aria-pressed', dash ? 'false' : 'true');
			$('#pl_view_dash').toggleClass('active', dash).attr('aria-pressed', dash ? 'true' : 'false');
			if (dash) { show(); } else { $.each(D2.charts, function (id) { dispose(id); }); board.layout(); }
			if (focus) { $(dash ? '#pl_view_dash' : '#pl_view_board').focus(); }
		}

		/** Bar click in "Leads by stage": back to the board with only that stage shown. */
		function openStage(id) {
			setMode('board');
			board.setView(id, id); // focus goes to that column's "Show all stages" button (board.restoreFocus)
		}

		// ---- events
		$dash.on('click', '#pl_dash_retry', function () { show(); });
		$('#pl_view_board').on('click', function () { if (D2.mode !== 'board') { setMode('board', true); } });
		$('#pl_view_dash').on('click', function () { if (D2.mode !== 'dash') { setMode('dash', true); } });
		$grid.on('click', '.pl-dash-tbl-btn', function () {
			var id = $(this).attr('data-table'), $t = $('#dash_' + id + '_table'), open = !$t.is(':visible');
			$t.toggle(open);
			$(this).attr('aria-expanded', open ? 'true' : 'false').text(open ? 'Hide table' : 'Show as table');
		});
		$root.on('pl:loaded', function (ev, reset) {
			if (reset !== false) { D2.analyticsStale = true; }
			if (D2.mode === 'dash' && (D2.chartsReady || D2.chartsFailed)) { renderAll(); }
		});
		$root.on('pl:failed', function () {
			D2.analyticsStale = true;
			if (D2.mode === 'dash') { renderBoardPanels(); }
		});

		// Exposed for the browser tests only (no effect on behaviour).
		return { state: D2, setMode: setMode, openStage: openStage, panels: PANELS, render: renderAll };
	};

	// Auto-mount after the board (both wait for the window load event; the board's script is included first).
	ui.whenReady(function ($) {
		if (!$ || !P.board || !root.document.getElementById('pl_dash')) { return; }
		var cfg = ui.config('pl_config') || {};
		P.dashboard = P.mountDashboard($, cfg, P.board);
	});
})(window);
