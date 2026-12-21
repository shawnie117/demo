<?php
// Lead Pipeline stage row for the lead detail page (included by view_lead.php).
// Shawn Arakal | 16-Oct-2026 | Persisted stage from the pipeline service.
// Updated by Shawn Arakal — 2026-10-17 08:46 IST
// Demo-mode state removed: always the stage returned by getLeadHistory for this lead
// (company, branch and owner checked by the Java service), or the reason it is unavailable.
// Updated by Shawn Arakal — 2026-11-27 : Only stage name + "Open pipeline" link (filtered to this respective lead).
// Detailed stage history is viewed via the Open pipeline link report instead of inline here.
defined('BASEPATH') OR exit('No direct script access allowed');

$pl_lead_id = isset($lead_id) ? trim((string) $lead_id) : (isset($details['clm_id']) ? trim((string) $details['clm_id']) : '');
$pl_board_url = base_url(get_module() . '/leads/pipeline');
if ($pl_lead_id !== '' && ctype_digit($pl_lead_id)) {
	$pl_board_url .= '?id=' . rawurlencode(base64_encode($pl_lead_id));
}
?>
<tr>
	<th>Pipeline Stage</th>
	<td>
		<?php if (!empty($lead_stage_error)) {
			// Updated by Shawn Arakal — 2026-10-28 01:21 IST : label by failure kind (Pipeline_guard::failure_kind).
			$pl_view_labels = array('unavailable' => 'Pipeline service unavailable', 'unauthorized' => 'No access', 'validation' => 'Request not accepted', 'conflict' => 'Being changed');
			$pl_view_kind = isset($lead_stage_error_kind) ? (string) $lead_stage_error_kind : '';
			$pl_view_label = isset($pl_view_labels[$pl_view_kind]) ? $pl_view_labels[$pl_view_kind] : 'Unavailable'; ?>
			<span class="text-muted"><?php echo html_escape($pl_view_label); ?>: <?php echo html_escape($lead_stage_error); ?></span>
		<?php } elseif (!empty($lead_stage_name)) {
			$pl_color = preg_match('/^#[0-9a-fA-F]{6}$/', (string) (isset($lead_stage_color) ? $lead_stage_color : '')) ? $lead_stage_color : '#0073e6'; ?>
			<!-- Updated by Shawn Arakal — 2026-10-17 01:13 IST : dark text on a light tag with a colour bar (white-on-colour failed contrast). -->
			<span style="display: inline-block; border-left: 4px solid <?php echo $pl_color; ?>; background: #f3f5f8; color: #333; font-weight: 600; padding: 2px 8px;"><?php echo html_escape($lead_stage_name); ?></span>
		<?php } else { ?>
			<span class="text-muted">Not staged</span>
		<?php } ?>
		<a href="<?php echo $pl_board_url; ?>" style="margin-left: 8px; font-size: 12px;">Open pipeline</a>
	</td>
</tr>
