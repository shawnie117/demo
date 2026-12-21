<?php
// Pipeline Stages settings. Originally added by Anjali on 22/09/26.
// Shawn Arakal | 16-Oct-2026 | Admin-only stage management (one atomic save; stages without leads can be deleted since 30-Oct-2026).
// Updated by Shawn Arakal — 2026-10-17 00:45 IST
// Rebuilt on the CRM theme (portlet, table, form controls, theme buttons and confirm modal).
// Behaviour: assets/js/pipeline/pipeline-stages.js.
// Updated by Shawn Arakal — 2026-10-17 08:46 IST
// Demo mode removed: the stages are the company's LEAD_PIPELINE_STAGES rows returned by getStages.
// Editing is offered only when the service reports can_manage AND writes_enabled; otherwise read-only.
// Updated by Shawn Arakal — 2026-10-27 02:39 IST
// "Add standard stages" (only the standard stages the company is missing, from getStages.missing_default_stages);
// the stage names are no longer written into the page.
defined('BASEPATH') OR exit('No direct script access allowed');

$ps_assets = get_assets_path();
$ps_v = isset($pipeline_asset_version) ? rawurlencode((string) $pipeline_asset_version) : '1';
$ps_admin = !empty($can_manage);
$ps_writes = !empty($writes_enabled);
$ps_cfg = array(
	'canManage'     => $ps_admin && $ps_writes,
	'writesEnabled' => $ps_writes,
	'token'         => isset($pipeline_token) ? (string) $pipeline_token : '',
	'initialStages' => !empty($stages) ? array_values($stages) : array(),
	// Updated by Shawn Arakal — 2026-10-27 02:39 IST : names of the standard stages the company does not have yet (from getStages).
	'missingDefaults' => (isset($missing_default_stages) && is_array($missing_default_stages)) ? array_values(array_map('strval', $missing_default_stages)) : array(),
	// Updated by Shawn Arakal — 2026-10-17 01:13 IST : load failures are shown with their reason.
	'loadError'     => empty($stages_ok) ? (isset($stages_error) && $stages_error !== '' ? (string) $stages_error : 'The pipeline service did not respond.') : '',
	'urls'          => array(
		'save'     => base_url(get_module() . '/masters/save_pipeline_stages_ajax'),
		'defaults' => base_url(get_module() . '/masters/create_default_pipeline_stages_ajax'),
		'board'    => base_url(get_module() . '/leads/pipeline'),
	),
);
?>
<link href="<?php echo $ps_assets; ?>css/pipeline.css?v=<?php echo $ps_v; ?>" rel="stylesheet" type="text/css" />

<div class="page-content-wrapper pl-scope">
	<div class="page-content">
		<div class="row">
			<div class="col-md-12">
				<div class="portlet light bordered" id="ps_root">
					<ul class="page-breadcrumb breadcrumb">
						<li><a href="<?php echo base_url(get_module() . '/dashboard'); ?>">Home</a><i class="fa fa-circle" aria-hidden="true"></i></li>
						<li><a href="<?php echo base_url(get_module() . '/leads/pipeline'); ?>">Lead Pipeline</a><i class="fa fa-circle" aria-hidden="true"></i></li>
						<li><span class="active">Pipeline Stages</span></li>
					</ul>

					<div class="portlet-title pl-portlet-title">
						<div class="caption">
							<i class="icon-settings font-green-sharp" aria-hidden="true"></i>
							<h1 class="caption-subject font-green-sharp sbold" style="margin: 0;">Pipeline Stages</h1>
						</div>
						<div class="pl-actions">
							<a href="<?php echo base_url(get_module() . '/leads/pipeline'); ?>" class="btn btn-default btn-sm"><i class="fa fa-columns" aria-hidden="true"></i> View pipeline board</a>
							<span id="ps_toolbar" class="pl-actions" style="display: none;">
								<button type="button" class="btn btn-default btn-sm" id="ps_add"><i class="fa fa-plus" aria-hidden="true"></i> Add stage</button>
								<?php // Updated by Shawn Arakal — 2026-10-27 02:39 IST : shown by the JS when standard stages are missing. ?>
								<button type="button" class="btn btn-default btn-sm" id="ps_add_defaults" style="display: none;"><i class="fa fa-magic" aria-hidden="true"></i> Add standard stages</button>
								<button type="button" class="btn btn-default btn-sm" id="ps_discard" style="display: none;"><i class="fa fa-undo" aria-hidden="true"></i> Discard changes</button>
								<button type="button" class="btn btn-success btn-sm" id="ps_save"><i class="fa fa-save" aria-hidden="true"></i> Save changes</button>
							</span>
						</div>
					</div>

					<ul class="nav nav-tabs pl-settings-tabs" role="navigation" aria-label="Pipeline settings sections">
						<li class="active"><a href="<?php echo base_url(get_module() . '/masters/pipeline_stages'); ?>"><i class="fa fa-sliders" aria-hidden="true"></i> Pipeline Stages</a></li>
					</ul>

					<p style="color: #5e6773; max-width: 860px;">
						Order and name the stages of your pipeline. <strong>Type</strong> controls behaviour: <em>Open</em> stages are active work;
						<em>Won</em>, <em>Lost</em> and <em>Junk</em> close a lead (Lost and Junk ask for a reason).
						<?php // Updated by Shawn Arakal — 2026-10-30 01:14 IST : stages can be deleted. ?>
						<?php // Updated by Shawn Peter Arakal — 2026-12-15 : allow changing Type even while leads are in a stage; only delete/deactivate remain blocked. ?>
						A stage without leads can be deleted; the history of leads that were in it stays and shows it as &ldquo;Removed stage&rdquo;.
						A stage that holds leads cannot be deactivated or deleted (you can still change its type).
					</p>

					<div id="ps_alert" class="alert alert-danger pl-alert" role="alert" style="display: none;"></div>
					<div id="ps_msg" class="alert alert-info pl-alert" role="status" aria-live="polite" style="display: none;"></div>
					<div id="ps_readonly" class="alert alert-info pl-alert" style="display: none;"><?php echo ($ps_admin && !$ps_writes)
						? 'Stage changes are not enabled on this server yet, so these stages are shown read-only. Nothing can be saved from this page for now.'
						: 'You can view the stages, but only an admin can change them.'; ?></div>
					<p class="sr-only" id="ps_live" role="status" aria-live="polite"></p>

					<div id="ps_loading" class="pl-state" role="status"><i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Loading stages&hellip;</div>

					<div class="pl-empty" id="ps_empty" style="display: none;">
						<p>No pipeline stages exist for this company yet.</p>
						<?php // Updated by Shawn Arakal — 2026-10-27 02:39 IST : button text and stage names come from missing_default_stages (no names in the page). ?>
						<div id="ps_empty_actions">
							<button type="button" class="btn btn-success btn-sm" id="ps_defaults">Create the standard stages</button>
							<button type="button" class="btn btn-default btn-sm" id="ps_add_first">Start with an empty list</button>
							<p class="help-block" id="ps_defaults_help" style="margin-top: 8px;"></p>
						</div>
					</div>

					<div class="ps-table-wrap">
						<table class="table table-striped table-bordered table-hover ps-table" id="tbl_stages" style="display: none;">
							<caption class="sr-only">Pipeline stages in display order</caption>
							<thead>
								<tr>
									<th scope="col">Order</th>
									<th scope="col" style="width: 24%;">Stage name <span class="pl-required" aria-hidden="true">*</span></th>
									<th scope="col" style="width: 24%;">Description</th>
									<th scope="col" style="width: 140px;">Type</th>
									<th scope="col" style="width: 120px;">Probability</th>
									<th scope="col" style="width: 70px;">Colour</th>
									<th scope="col" style="width: 200px;">Status</th>
								</tr>
							</thead>
							<tbody id="stages_tbody"></tbody>
						</table>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>

<div class="modal fade pl-modal" id="ps_confirm_modal" tabindex="-1" role="dialog" aria-labelledby="ps_confirm_title" aria-hidden="true">
	<div class="modal-dialog modal-sm">
		<div class="modal-content">
			<div class="modal-header">
				<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button>
				<h4 class="modal-title" id="ps_confirm_title">Please confirm</h4>
			</div>
			<div class="modal-body"><p id="ps_confirm_body" style="margin: 0;"></p></div>
			<div class="modal-footer">
				<button type="button" class="btn btn-default" data-dismiss="modal" id="ps_confirm_cancel">Cancel</button>
				<button type="button" class="btn btn-success" id="ps_confirm_ok">OK</button>
			</div>
		</div>
	</div>
</div>

<script type="application/json" id="ps_config"><?php echo json_encode($ps_cfg, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
<script src="<?php echo $ps_assets; ?>js/pipeline/pipeline-core.js?v=<?php echo $ps_v; ?>"></script>
<script src="<?php echo $ps_assets; ?>js/pipeline/pipeline-ui.js?v=<?php echo $ps_v; ?>"></script>
<script src="<?php echo $ps_assets; ?>js/pipeline/pipeline-stages.js?v=<?php echo $ps_v; ?>"></script>
