<?php
// Lead Pipeline stage field for the add/edit lead form (included by add_edit_lead.php).
// Shawn Arakal | 16-Oct-2026 | Stage choices come from the pipeline service (active open stages only);
// Won / Lost / Junk need a reason and are set from the pipeline board.
// Updated by Shawn Arakal — 2026-10-17 08:46 IST
// Demo state removed. While the pipeline service reports writes_enabled = false the current stage
// is shown read-only and no stage field is posted. States: unavailable, read-only, locked, choices, no stages.
// Updated by Shawn Arakal — 2026-10-30 01:21 IST
// The choices also include the active Won / Lost / Junk stages (when the service has outcomes enabled). Choosing one
// shows what that stage needs, like the board's "Update Lead Stage" dialog: the final amount for Won, a reason for
// Lost / Junk, and (lead form only, $lead_stage_remark_field) a stage remark, required when the reason is "Other".
// Only the fields of the chosen stage's type are enabled, so only they are posted. Also used by add_lead_follwoup.php,
// where the follow-up details are the remark.
// Updated by Shawn Arakal — 2026-10-31 14:44 IST
// The "Final amount" field for Won is removed (no price logic in the pipeline for now). Won now asks only for the
// optional stage remark; Lost / Junk still need a reason.
defined('BASEPATH') OR exit('No direct script access allowed');

$pl_current = isset($lead_stage_id) ? (string) $lead_stage_id : '';
$pl_locked = !empty($lead_stage_locked);
$pl_error = isset($lead_stage_error) ? (string) $lead_stage_error : '';
$pl_writes = !empty($lead_stage_writes);
$pl_current_name = isset($lead_stage_current_name) ? (string) $lead_stage_current_name : '';
$pl_board_url = base_url(get_module() . '/leads/pipeline');
// Updated by Shawn Arakal — 2026-10-28 01:21 IST
// The error state says what kind of failure it is (Pipeline_guard::failure_kind): service unavailable, no permission,
// request not accepted, changed by someone else. "Stage changes are not enabled" is shown only when the service
// answered and reported writes_enabled = false (next branch).
$pl_error_kind = isset($lead_stage_error_kind) ? (string) $lead_stage_error_kind : '';
$pl_error_labels = array(
	'unavailable' => 'Pipeline service unavailable',
	'unauthorized' => 'No permission',
	'validation' => 'Request not accepted',
	'conflict' => 'Being changed by someone else',
	'writes_disabled' => 'Stage changes not enabled',
);
$pl_error_label = isset($pl_error_labels[$pl_error_kind]) ? $pl_error_labels[$pl_error_kind] : 'Unavailable';
// Updated by Shawn Arakal — 2026-10-30 01:21 IST : open stages first, then the stages that close a lead.
$pl_reasons = (isset($stage_reasons) && is_array($stage_reasons)) ? $stage_reasons : array();
$pl_remark_field = !empty($lead_stage_remark_field);
$pl_open = array();
$pl_close = array();
if (!empty($stage_list)) {
	foreach ($stage_list as $stg) {
		$cat = isset($stg['category']) ? (string) $stg['category'] : 'open';
		if ($cat === 'open') {
			$pl_open[] = $stg;
		} elseif (in_array($cat, array('won', 'lost', 'junk'), true)) {
			$pl_close[] = $stg;
		}
	}
}
$pl_selected = $pl_current !== '' ? $pl_current : (string) set_value('lead_stage_id');
$pl_cat_labels = array('won' => 'Won', 'lost' => 'Lost', 'junk' => 'Junk');
?>
<div class="form-group" id="tour_lead_stage_group">
	<label for="lead_stage_id">Pipeline Stage</label>
	<?php if ($pl_error !== '') { ?>
		<select class="form-control" id="lead_stage_id" disabled aria-describedby="lead_stage_help" data-error-kind="<?php echo html_escape($pl_error_kind); ?>">
			<option><?php echo html_escape($pl_error_label); ?></option>
		</select>
		<span class="help-block" id="lead_stage_help">
			<?php echo html_escape($pl_error); ?> The pipeline stage cannot be set or changed here right now. The rest of this form saves as usual.
		</span>
	<?php } elseif (!$pl_writes) { ?>
		<p class="form-control-static" id="lead_stage_id" aria-describedby="lead_stage_help">
			<?php echo html_escape($pl_current_name !== '' ? $pl_current_name : 'Not staged'); ?>
		</p>
		<span class="help-block" id="lead_stage_help">
			Stage changes are not enabled on this server yet, so the stage cannot be set here. The rest of this form saves as usual.
			<a href="<?php echo $pl_board_url; ?>">Open the pipeline board</a>
		</span>
	<?php } elseif ($pl_locked) { ?>
		<p class="form-control-static" id="lead_stage_id">
			<?php echo html_escape($pl_current_name); ?>
			<small class="text-muted">(closed stage &ndash; change it from the <a href="<?php echo $pl_board_url; ?>">pipeline board</a>)</small>
		</p>
	<?php } elseif (!empty($stage_list)) { ?>
		<input type="hidden" name="lead_stage_expected" value="<?php echo html_escape($pl_current); ?>">
		<select class="form-control" id="lead_stage_id" name="lead_stage_id">
			<option value=""><?php echo $pl_current === '' ? 'Not staged' : 'Keep current stage'; ?></option>
			<?php
			$pl_render_open = function () use ($pl_open, $pl_close, $pl_selected) {
				if (!empty($pl_close)) { ?><optgroup label="Open stages"><?php }
				foreach ($pl_open as $stg) { ?>
					<option data-category="open" value="<?php echo html_escape($stg['id']); ?>" <?php echo ((string) $stg['id'] === $pl_selected) ? 'selected' : ''; ?>><?php echo html_escape($stg['name']); ?></option>
				<?php }
				if (!empty($pl_close)) { ?></optgroup><?php }
			};
			$pl_render_close = function () use ($pl_close, $pl_cat_labels, $pl_selected) {
				if (!empty($pl_close)) { ?>
				<optgroup label="Close the lead">
					<?php foreach ($pl_close as $stg) {
						$cat = (string) $stg['category'];
						$name = (string) $stg['name'];
						// The type is added to the name unless the name already says it ("Converted (Won)").
						$text = stripos($name, $pl_cat_labels[$cat]) === false ? $name . ' (' . $pl_cat_labels[$cat] . ')' : $name;
					?>
						<option data-category="<?php echo html_escape($cat); ?>" value="<?php echo html_escape($stg['id']); ?>" <?php echo ((string) $stg['id'] === $pl_selected) ? 'selected' : ''; ?>><?php echo html_escape($text); ?></option>
					<?php } ?>
				</optgroup><?php }
			};
			if (!empty($lead_stage_close_first)) {
				$pl_render_close();
				$pl_render_open();
			} else {
				$pl_render_open();
				$pl_render_close();
			}
			?>
		</select>
		<?php if (!empty($pl_close)) { ?>
			<?php foreach (array('lost', 'junk') as $rcat) {
				$list = isset($pl_reasons[$rcat]) && is_array($pl_reasons[$rcat]) ? $pl_reasons[$rcat] : array();
			?>
				<div class="pl-stage-extra" id="lead_stage_reason_<?php echo $rcat; ?>_group" style="display: none; margin-top: 10px;">
					<label for="lead_stage_reason_<?php echo $rcat; ?>">Reason <span class="required" aria-hidden="true">*</span></label>
					<select class="form-control lead-stage-reason" id="lead_stage_reason_<?php echo $rcat; ?>" name="lead_stage_reason" data-for="<?php echo $rcat; ?>" required aria-required="true" disabled>
						<option value="">Select a reason</option>
						<?php foreach ($list as $code => $label) { ?>
							<option value="<?php echo html_escape($code); ?>" <?php echo (string) set_value('lead_stage_reason') === (string) $code ? 'selected' : ''; ?>><?php echo html_escape($label); ?></option>
						<?php } ?>
					</select>
				</div>
			<?php } ?>
			<?php if ($pl_remark_field) { ?>
				<div class="pl-stage-extra" id="lead_stage_remark_group" style="display: none; margin-top: 10px;">
					<label for="lead_stage_remark">Stage remark <span class="required" id="lead_stage_remark_star" aria-hidden="true" style="display: none;">*</span></label>
					<textarea class="form-control" id="lead_stage_remark" name="lead_stage_remark" rows="2" maxlength="240" disabled aria-describedby="lead_stage_remark_help"><?php echo html_escape(set_value('lead_stage_remark')); ?></textarea>
					<span class="help-block" id="lead_stage_remark_help">Saved in the lead's stage history. Required when the reason is &ldquo;Other&rdquo;.</span>
				</div>
			<?php } ?>
			<script>
			// Shawn Arakal — 2026-10-30 01:21 IST : show and enable only the fields the chosen stage needs (plain JS: this
			// partial is also loaded into a modal, before the page's jQuery may be ready). Disabled fields are not posted.
			(function () {
				var sel = document.getElementById('lead_stage_id');
				if (!sel || sel.tagName !== 'SELECT') { return; }
				var byId = function (id) { return document.getElementById(id); };
				function show(id, on) {
					var g = byId(id);
					if (!g) { return; }
					g.style.display = on ? '' : 'none';
					var f = g.querySelectorAll('input, select, textarea');
					for (var i = 0; i < f.length; i++) { f[i].disabled = !on; }
				}
				function update() {
					var opt = sel.options[sel.selectedIndex];
					var cat = opt ? (opt.getAttribute('data-category') || '') : '';
					show('lead_stage_reason_lost_group', cat === 'lost');
					show('lead_stage_reason_junk_group', cat === 'junk');
					show('lead_stage_remark_group', cat === 'won' || cat === 'lost' || cat === 'junk');
					var r = cat === 'lost' || cat === 'junk' ? byId('lead_stage_reason_' + cat) : null;
					var other = !!(r && r.value === 'OTHER');
					var remark = byId('lead_stage_remark'), star = byId('lead_stage_remark_star');
					if (remark) { remark.required = other; remark.setAttribute('aria-required', other ? 'true' : 'false'); }
					if (star) { star.style.display = other ? '' : 'none'; }
				}
				sel.addEventListener('change', update);
				var rs = document.querySelectorAll('select.lead-stage-reason');
				for (var i = 0; i < rs.length; i++) { rs[i].addEventListener('change', update); }
				update();
			})();
			</script>
		<?php } ?>
	<?php } else { ?>
		<select class="form-control" id="lead_stage_id" disabled aria-describedby="lead_stage_help">
			<option>No stages available</option>
		</select>
		<span class="help-block" id="lead_stage_help">Pipeline stages are not available right now, so no stage will be set. The rest of this form saves as usual.</span>
	<?php } ?>
</div>
