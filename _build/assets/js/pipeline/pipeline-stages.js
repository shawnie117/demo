/*
 * MI-Btrack Lead Pipeline – stage settings page (views/masters/pipeline_stages.php).
 * List / add / edit / reorder / activate / deactivate / delete, validated in the browser and again by the
 * Java service. A stage that holds leads cannot be deactivated or deleted (its type can still be changed).
 */
// Updated by Shawn Peter Arakal — 2026-12-15 : allow changing stage Type even when leads exist in that stage.
// Updated by Shawn Arakal — 2026-10-17 00:37 IST
// Updated by Shawn Arakal — 2026-10-17 08:46 IST : demo mode (sample stages, reset buttons) removed;
// editing is offered only when the server allows it (admin + writes_enabled), otherwise read-only.
// Updated by Shawn Arakal — 2026-10-27 02:39 IST : "Add standard stages" for the missing standard stages
// (missing_default_stages from the server; P.DEFAULT_STAGES is no longer used by this page).
// Updated by Shawn Arakal — 2026-10-28 01:22 IST : "Try again" after a failed page load reloads the page (it used to repeat
// the same failure, because the stages are rendered by the server).
(function (root) {
	'use strict';

	var P = root.MIPipeline;
	var util = P.util, rules = P.rules, ui = P.ui;
	var esc = util.esc;
	var TYPES = [['open', 'Open'], ['won', 'Won'], ['lost', 'Lost'], ['junk', 'Junk']];

	P.mountStages = function ($, cfg, adapter) {
		var rows = [], dirty = false, saving = false, canManage = false, loaded = false, missing = [];
		// Updated by Shawn Arakal — 2026-10-30 01:14 IST : existing stages deleted on this page ({id, name}), sent with the next save.
		var deleted = [];
		var $alert = $('#ps_alert'), $msg = $('#ps_msg'), $tbody = $('#stages_tbody'), $table = $('#tbl_stages');
		var $empty = $('#ps_empty'), $loading = $('#ps_loading'), $confirm = $('#ps_confirm_modal');

		function msg(text, kind) {
			if (!text) { $msg.hide().empty(); return; }
			$msg.attr('class', 'alert alert-' + (kind || 'info') + ' pl-alert').text(text).show();
		}
		function setDirty(on) {
			dirty = on;
			$('#ps_save').html('<i class="fa fa-save" aria-hidden="true"></i> Save changes' + (on ? ' <span aria-hidden="true">*</span><span class="sr-only"> (unsaved changes)</span>' : ''));
			$('#ps_discard').toggle(on);
			if (on) { msg('You have unsaved changes.' + deletedNote(), 'info'); }
		}
		// Updated by Shawn Arakal — 2026-10-30 01:14 IST
		function deletedNote() {
			if (!deleted.length) { return ''; }
			return ' ' + (deleted.length === 1 ? '1 stage' : deleted.length + ' stages') + ' will be deleted when you save: ' +
				$.map(deleted, function (d) { return d.name || 'unnamed stage'; }).join(', ') + '.';
		}

		/** Bootstrap confirm dialog (theme modal matching #confirm-submit / #confirm-deactivate) -> Promise<boolean>. */
		function confirmDialog(title, body, okLabel, danger) {
			return new Promise(function (resolve) {
				var answered = false;
				$confirm.find('.modal-header')
					.toggleClass('bg-red-mint', !!danger)
					.toggleClass('bg-green-sharp', !danger);
				$('#ps_confirm_title').addClass('font-white sbold').text(title);
				$('#ps_confirm_body').text(body);
				$('#ps_confirm_ok').text(okLabel).attr('class', 'btn btn-sm ' + (danger ? 'btn-danger' : 'btn-success'));
				$('#ps_confirm_ok').off('click').on('click', function () { answered = true; $confirm.modal('hide'); resolve(true); });
				$confirm.off('hidden.bs.modal.ps').on('hidden.bs.modal.ps', function () { if (!answered) { resolve(false); } });
				ui.openModal($confirm, root.document.activeElement, '#ps_confirm_cancel');
			});
		}

		function load(stages) {
			rows = $.map(stages || [], function (s) {
				return { id: s.id, name: s.name, description: s.description || '', category: s.category || 'open', probability: s.probability | 0,
					color: util.color(s.color), status: s.status === 'Deactivated' ? 'Deactivated' : 'Active', lead_count: s.lead_count | 0,
					orig_category: s.category || 'open', orig_status: s.status };
			});
			render();
		}

		function errorFor(errors, i, field) {
			for (var k = 0; k < errors.length; k++) { if (errors[k].index === i && errors[k].field === field) { return errors[k].message; } }
			return '';
		}

		function render(errors, focus) {
			errors = errors || [];
			var h = '';
			var dis = canManage ? '' : ' disabled';
			$.each(rows, function (i, r) {
				var inUse = r.lead_count > 0;
				var label = r.name || ('stage ' + (i + 1));
				var typeOpts = '';
				$.each(TYPES, function (j, t) {
					typeOpts += '<option value="' + t[0] + '"' + (r.category === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
				});
				var eName = errorFor(errors, i, 'name'), eProb = errorFor(errors, i, 'probability'), eDesc = errorFor(errors, i, 'description');
				var eCat = errorFor(errors, i, 'category'), eStat = errorFor(errors, i, 'status');
				h += '<tr class="ps-row' + (r.status === 'Deactivated' ? ' ps-row-off' : '') + '" data-idx="' + i + '">' +
					'<td class="ps-order"><span class="ps-seq" aria-hidden="true">' + (i + 1) + '</span>' +
					'<div class="btn-group-vertical btn-group-xs" role="group" aria-label="Reorder ' + esc(label) + '">' +
					'<button type="button" class="btn btn-default ps-up" aria-label="Move ' + esc(label) + ' up"' + (i === 0 || !canManage ? ' disabled' : '') + '><i class="fa fa-chevron-up" aria-hidden="true"></i></button>' +
					'<button type="button" class="btn btn-default ps-down" aria-label="Move ' + esc(label) + ' down"' + (i === rows.length - 1 || !canManage ? ' disabled' : '') + '><i class="fa fa-chevron-down" aria-hidden="true"></i></button></div></td>' +
					'<td class="' + (eName ? 'has-error' : '') + '"><label class="sr-only" for="ps_name_' + i + '">Stage ' + (i + 1) + ' name</label>' +
					'<input type="text" id="ps_name_' + i + '" class="form-control input-sm ps-name" maxlength="150" required aria-required="true" value="' + esc(r.name) + '"' + dis +
					(eName ? ' aria-invalid="true" aria-describedby="ps_name_err_' + i + '"' : '') + '>' +
					(eName ? '<span class="help-block" id="ps_name_err_' + i + '">' + esc(eName) + '</span>' : '') +
					'<span class="ps-note">' + (r.id ? (inUse ? r.lead_count + ' lead(s) in this stage' : 'No leads in this stage') : 'New stage') + '</span></td>' +
					'<td class="' + (eDesc ? 'has-error' : '') + '"><label class="sr-only" for="ps_desc_' + i + '">Stage ' + (i + 1) + ' description</label>' +
					'<input type="text" id="ps_desc_' + i + '" class="form-control input-sm ps-desc" maxlength="500" value="' + esc(r.description) + '"' + dis + '>' +
					(eDesc ? '<span class="help-block">' + esc(eDesc) + '</span>' : '') + '</td>' +
					'<td class="' + (eCat ? 'has-error' : '') + '"><label class="sr-only" for="ps_cat_' + i + '">Stage ' + (i + 1) + ' type</label>' +
					'<select id="ps_cat_' + i + '" class="form-control input-sm ps-cat"' + dis + '>' + typeOpts + '</select>' +
					(eCat ? '<span class="help-block">' + esc(eCat) + '</span>' : '') + '</td>' +
					'<td class="' + (eProb ? 'has-error' : '') + '"><label class="sr-only" for="ps_prob_' + i + '">Stage ' + (i + 1) + ' probability (percent)</label>' +
					'<div class="input-group input-group-sm"><input type="number" id="ps_prob_' + i + '" class="form-control ps-prob" min="0" max="100" step="1" value="' + esc(r.probability) + '"' + dis +
					(eProb ? ' aria-invalid="true" aria-describedby="ps_prob_err_' + i + '"' : '') + '><span class="input-group-addon">%</span></div>' +
					(eProb ? '<span class="help-block" id="ps_prob_err_' + i + '">' + esc(eProb) + '</span>' : '') + '</td>' +
					'<td><label class="sr-only" for="ps_color_' + i + '">Stage ' + (i + 1) + ' colour</label>' +
					'<input type="color" id="ps_color_' + i + '" class="ps-color" value="' + util.color(r.color) + '"' + dis + '></td>' +
					'<td class="ps-status' + (eStat ? ' has-error' : '') + '">' + (r.status === 'Active'
						? '<span class="label label-success">Active</span> ' +
							(canManage ? '<button type="button" class="btn btn-default btn-xs ps-toggle"' + (inUse ? ' disabled' : '') + ' aria-label="Deactivate ' + esc(label) + '">Deactivate</button>' : '')
						: '<span class="label label-default">Deactivated</span> ' +
							(canManage ? '<button type="button" class="btn btn-default btn-xs ps-toggle" aria-label="Reactivate ' + esc(label) + '">Reactivate</button>' : '')) +
					// Updated by Shawn Arakal — 2026-10-30 01:14 IST : Delete (a stage without leads, or a new row not saved yet).
					(canManage ? ' <button type="button" class="btn btn-default btn-xs ps-delete"' + (inUse ? ' disabled' : '') + ' aria-label="Delete ' + esc(label) + '">' +
						'<i class="fa fa-trash-o" aria-hidden="true"></i> Delete</button>' : '') +
					(canManage && inUse ? '<span class="ps-note">Move its leads to another stage before deactivating or deleting it</span>' : '') +
					(eStat ? '<span class="help-block">' + esc(eStat) + '</span>' : '') + '</td></tr>';
			});
			$tbody.html(h);
			$table.toggle(rows.length > 0);
			$empty.toggle(loaded && rows.length === 0);
			$('#ps_empty_actions').toggle(canManage);
			if (focus) {
				var el = $tbody.find('tr[data-idx=' + focus.idx + '] ' + focus.sel)[0];
				if (el && el.disabled) { el = $tbody.find('tr[data-idx=' + focus.idx + '] ' + (focus.sel === '.ps-up' ? '.ps-down' : '.ps-up'))[0]; }
				if (el && !el.disabled) { el.focus(); }
			}
		}

		function collect() {
			$tbody.find('tr.ps-row').each(function () {
				var r = rows[$(this).data('idx')];
				r.name = $.trim($(this).find('.ps-name').val());
				r.description = $.trim($(this).find('.ps-desc').val());
				r.category = $(this).find('.ps-cat').val();
				var pv = $(this).find('.ps-prob').val();
				r.probability = pv === '' ? '' : Number(pv);
				r.color = util.color($(this).find('.ps-color').val());
			});
		}

		function showErrors(v) {
			var list = $.map(v.errors, function (e) { return e.message; });
			$alert.attr('class', 'alert alert-danger pl-alert').empty()
				.append($('<strong>').text('Please fix the following before saving:'))
				.append($('<ul>').append($.map(list, function (t) { return $('<li>').text(t); })))
				.show();
			render(v.errors);
			var first = $tbody.find('[aria-invalid=true]')[0];
			if (first) { first.focus(); } else { $alert.attr('tabindex', '-1').focus(); }
		}

		function save() {
			if (saving || !canManage) { return; }
			collect();
			var v = rules.validateStages(rows);
			if (!v.ok) { showErrors(v); return; }
			ui.alert($alert, '');
			var payload = $.map(rows, function (r) {
				return { id: r.id || '', name: r.name, description: r.description, category: r.category, probability: r.probability, color: r.color, status: r.status };
			});
			saving = true;
			var $b = $('#ps_save').prop('disabled', true).html('<i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Saving\u2026');
			// Updated by Shawn Arakal — 2026-10-17 01:13 IST
			// No edits while the save is in flight (they would be overwritten by the saved list).
			$tbody.find('input, select, button').prop('disabled', true);
			$('#ps_add, #ps_discard').prop('disabled', true);
			// Updated by Shawn Arakal — 2026-10-30 01:14 IST : deleted stages go with the same save (one transaction on the server).
			var gone = deleted.slice();
			adapter.saveStages(payload, $.map(gone, function (d) { return d.id; })).then(function (d) {
				deleted = [];
				if ($.isArray(d.missing_default_stages)) { missing = d.missing_default_stages.slice(); updateDefaults(); }
				load(d.stages || []);
				setDirty(false);
				msg('Pipeline stages saved.' + (gone.length ? ' Deleted: ' + $.map(gone, function (x) { return x.name || 'unnamed stage'; }).join(', ') + '.' : ''), 'success');
			}, function (e) {
				if (e.detail && e.detail.errors) { showErrors({ errors: e.detail.errors }); }
				else { render(); ui.alert($alert, (e.message || 'The stages could not be saved.') + ' Your changes are still on this page.'); }
				setDirty(true);
			}).then(function () { saving = false; $b.prop('disabled', false); $('#ps_add, #ps_discard').prop('disabled', false); });
		}

		function fetchStages(note) {
			$loading.show();
			$table.hide(); $empty.hide();
			adapter.getStages().then(function (d) {
				loaded = true;
				deleted = []; // Updated by Shawn Arakal — 2026-10-30 01:14 IST : Discard / reload forgets pending deletes.
				canManage = !!d.can_manage && d.writes_enabled === true;
				missing = $.isArray(d.missing_default_stages) ? d.missing_default_stages.slice() : [];
				$('#ps_toolbar').toggle(canManage);
				$('#ps_readonly').toggle(!canManage);
				ui.alert($alert, '');
				load(d.stages || []);
				updateDefaults();
				setDirty(false);
				msg(typeof note === 'string' ? note : '', 'info');
			}, function (e) {
				ui.alert($alert, (e.message || 'Pipeline stages could not be loaded.'));
				// Updated by Shawn Arakal — 2026-10-28 01:22 IST
				// The stages of this page are rendered by the server (Masters::pipeline_stages calls getStages), so when that
				// load failed (cfg.loadError) retrying in the browser could only repeat the same failure: "Try again" reloads
				// the page, which asks the service again. Nothing can be unsaved at this point (no stages were loaded).
				var pageLoadFailed = !!cfg.loadError;
				var $retry = $('<button type="button" class="btn btn-default btn-sm" id="ps_retry">Try again</button>').on('click', function () {
					if (pageLoadFailed) {
						$(this).prop('disabled', true).text('Reloading\u2026');
						ui.reload();
						return;
					}
					fetchStages();
				});
				$alert.append(' ').append($retry);
			}).then(function () { $loading.hide(); });
		}

		// Updated by Shawn Arakal — 2026-10-27 02:39 IST
		// "Add standard stages": the names come from missing_default_stages (getStages / createDefaultStages), never from this file.
		function updateDefaults() {
			$('#ps_add_defaults').toggle(canManage && missing.length > 0);
			$('#ps_defaults').text(missing.length ? 'Create the ' + missing.length + ' standard stage' + (missing.length === 1 ? '' : 's') : 'Create the standard stages');
			$('#ps_defaults_help').text(missing.length ? 'Standard stages: ' + missing.join(', ') + '. You can edit them afterwards.' : 'The service creates its standard stages. You can edit them afterwards.');
		}

		function addStandard(btn) {
			if (!canManage || saving) { return; }
			var names = missing.slice();
			var body = 'This adds the standard stages that are missing, after your existing stages' + (names.length ? ': ' + names.join(', ') : '') + '. You can edit them afterwards.' +
				(dirty ? ' Unsaved changes on this page will be discarded.' : '');
			confirmDialog('Add standard stages?', body, 'Add stages', false).then(function (ok) {
				if (!ok) { return; }
				var label = $(btn).html();
				$(btn).prop('disabled', true).text('Adding\u2026');
				ui.alert($alert, '');
				adapter.createDefaultStages().then(function (d) {
					missing = $.isArray(d.missing_default_stages) ? d.missing_default_stages.slice() : [];
					load(d.stages || []);
					setDirty(false);
					var added = $.isArray(d.added) && d.added.length ? d.added : names;
					msg(added.length ? 'Added ' + added.length + ' standard stage' + (added.length === 1 ? '' : 's') + ': ' + added.join(', ') + '.' : 'The standard stages were added.', 'success');
				}, function (e) {
					// 409 STAGES_EXIST: nothing is missing any more (the server message says so).
					if (e.code === 'STAGES_EXIST' || e.http === 409) { missing = []; }
					ui.alert($alert, e.message || 'The standard stages could not be added.');
				}).then(function () {
					$(btn).prop('disabled', false).html(label);
					updateDefaults();
					if (!isShown(btn)) { ($msg.is(':visible') ? $msg : $alert).attr('tabindex', '-1').focus(); }
				});
			});
		}

		function isShown(el) { return !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length)); }

		function addRow() {
			if (!canManage) { return; }
			collect();
			rows.push({ id: '', name: '', description: '', category: 'open', probability: 20, color: '#0073e6', status: 'Active', lead_count: 0, orig_category: '' });
			render();
			setDirty(true);
			$tbody.find('tr:last .ps-name').focus();
		}

		function bind() {
			$('#ps_add, #ps_add_first').on('click', addRow);
			$('#ps_save').on('click', save);
			$('#ps_discard').on('click', function () {
				confirmDialog('Discard changes?', 'All unsaved changes on this page will be lost.', 'Discard changes', true).then(function (ok) { if (ok) { fetchStages(); } });
			});
			// Updated by Shawn Arakal — 2026-10-27 02:39 IST : both buttons add only the missing standard stages (server list).
			$('#ps_defaults, #ps_add_defaults').on('click', function () { addStandard(this); });
			$tbody.on('click', '.ps-up, .ps-down', function () {
				collect();
				var up = $(this).hasClass('ps-up');
				var i = $(this).closest('tr').data('idx'), j = up ? i - 1 : i + 1;
				if (j < 0 || j >= rows.length) { return; }
				var t = rows[i]; rows[i] = rows[j]; rows[j] = t;
				render(null, { idx: j, sel: up ? '.ps-up' : '.ps-down' });
				setDirty(true);
				$('#ps_live').text('Moved ' + (rows[j].name || 'stage') + ' to position ' + (j + 1) + '.');
			});
			$tbody.on('click', '.ps-toggle', function () {
				collect();
				var idx = $(this).closest('tr').data('idx');
				var r = rows[idx];
				if (r.status === 'Active') {
					if (r.lead_count > 0) { return; }
					confirmDialog('Deactivate stage?', 'Deactivate "' + (r.name || 'this stage') + '"? It will disappear from the board and cannot receive leads. You can reactivate it later.', 'Deactivate', true)
						.then(function (ok) {
							if (!ok) { return; }
							r.status = 'Deactivated';
							render(null, { idx: idx, sel: '.ps-toggle' });
							setDirty(true);
						});
				} else {
					r.status = 'Active';
					render(null, { idx: idx, sel: '.ps-toggle' });
					setDirty(true);
				}
			});
			// Updated by Shawn Arakal — 2026-10-30 01:14 IST
			// Delete: a new row that was never saved is simply removed; an existing stage without leads is removed from the
			// list and deleted by the next save (Discard changes brings it back). Stages with leads keep a disabled button.
			$tbody.on('click', '.ps-delete', function () {
				if (!canManage || saving) { return; }
				collect();
				var idx = $(this).closest('tr').data('idx');
				var r = rows[idx];
				if (!r) { return; }
				var after = function () {
					rows.splice(idx, 1);
					var next = Math.min(idx, rows.length - 1);
					render(null, next >= 0 ? { idx: next, sel: '.ps-name' } : null);
					if (next < 0) { $('#ps_add').focus(); }
					setDirty(true);
					$('#ps_live').text('Removed ' + (r.name || 'the new stage') + ' from the list.');
				};
				if (!r.id) { after(); return; }
				if (r.lead_count > 0) { return; }
				confirmDialog('Delete stage?', 'Delete "' + (r.name || 'this stage') + '"? It is deleted for good when you save your changes ' +
					'(until then, Discard changes brings it back). Leads that were in this stage before keep their history, where it is shown as "Removed stage". ' +
					'To keep the stage for later, deactivate it instead.', 'Delete', true).then(function (ok) {
					if (!ok) { return; }
					deleted.push({ id: r.id, name: r.name });
					after();
				});
			});
			$tbody.on('input change', 'input, select', function () { if (!dirty) { setDirty(true); } });
			root.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
		}

		bind();
		fetchStages();
		return { rows: function () { return rows; }, isDirty: function () { return dirty; }, missing: function () { return missing.slice(); }, adapter: adapter, save: save,
			deleted: function () { return deleted.slice(); } }; // Updated by Shawn Arakal — 2026-10-30 01:14 IST
	};

	ui.whenReady(function ($) {
		if (!root.document.getElementById('ps_root')) { return; }
		var cfg = ui.config('ps_config');
		if (!$ || !cfg) {
			var a = root.document.getElementById('ps_alert');
			if (a) { a.textContent = 'The page did not finish loading. Reload the page.'; a.style.display = 'block'; }
			return;
		}
		P.stages = P.mountStages($, cfg, P.createLiveAdapter(cfg));
	});
})(window);
