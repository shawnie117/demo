<?php
// Lead Pipeline board (Kanban). Originally added by Anjali on 22/09/26.
// Shawn Arakal | 16-Oct-2026 | Rewired to the persisted /rest/pipeline API.
// Updated by Shawn Arakal â€” 2026-10-17 00:45 IST
// Rebuilt on the CRM theme (portlet, theme buttons/labels/alerts, Open Sans). Behaviour lives in
// assets/js/pipeline/*.js.
// Updated by Shawn Arakal â€” 2026-10-17 08:46 IST
// Demo mode removed: the board always loads CRM data through the Leads AJAX endpoints
// (PHP session identity -> Java /rest/pipeline -> Oracle). No sample data exists in the page.
// Updated by Shawn Arakal â€” 2026-10-27 02:31 IST
// Layout of the supplied design on the same theme: header action bar (search, Filters, Stage View, Add Lead),
// collapsible filter panel (Apply / Reset), 6 summary cards, numbered stage columns, card menus, follow-up / note
// form (the CRM's own add_lead_follwoup form), Won next steps, info strip with a stage legend built from the
// server stages, and flash messages from the follow-up form. Stage names/colours/order always come from the server.
defined('BASEPATH') OR exit('No direct script access allowed');

$pl_assets = get_assets_path();
$pl_v = isset($pipeline_asset_version) ? rawurlencode((string) $pipeline_asset_version) : '1';
$pl_cfg = array(
	'isAdmin' => !empty($is_admin),
	'token'   => isset($pipeline_token) ? (string) $pipeline_token : '',
	'leadId'  => isset($initial_lead_id) ? (string) $initial_lead_id : '',
	'urls'    => array(
		'board'   => base_url(get_module() . '/leads/get_pipeline_data_ajax'),
		'move'    => base_url(get_module() . '/leads/update_lead_stage_ajax'),
		'history' => base_url(get_module() . '/leads/get_lead_pipeline_history_ajax'),
		'view'    => base_url(get_module() . '/leads/view_lead/?id='),
		'stages'  => !empty($is_admin) ? base_url(get_module() . '/masters/pipeline_stages') : '',
		// Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : existing CRM pages used by the card menu and the Won next steps.
		'addLead'        => base_url(get_module() . '/leads/add_lead'),
		'edit'           => base_url(get_module() . '/leads/edit_lead/?id='),
		'followup'       => base_url(get_module() . '/leads/add_lead_follwoup/?id='),
		'customerView'   => base_url(get_module() . '/customers/view_customer/?id='),
		'customerCreate' => base_url(get_module() . '/customers/confirm_lead/?ref_id='),
		// Updated by Shawn Arakal â€” 2026-10-31 19:44 IST : dashboard figures (read only).
		'analytics'      => base_url(get_module() . '/leads/get_pipeline_analytics_ajax'),
	),
	// Updated by Shawn Arakal â€” 2026-10-31 19:44 IST : amCharts 4 of the CRM's own analysis pages, loaded by
	// pipeline-dashboard.js only when the Dashboard view is opened (the board page itself does not load them).
	'charts' => array($pl_assets . 'js/charts/core.js', $pl_assets . 'js/charts/charts.js', $pl_assets . 'js/charts/animated.js'),
	'chartsFallback' => call_user_func(function () use ($pl_assets, $pl_v) {
		$rel = (!empty($_SERVER['HTTP_HOST']) && !empty($_SERVER['SCRIPT_NAME'])) ? (rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/assets/') : '';
		$p = @parse_url($pl_assets, PHP_URL_PATH);
		$base = $rel !== '' ? $rel : ($p ? ('/' . ltrim(rtrim($p, '/'), '/') . '/') : 'assets/');
		$cv = (defined('FCPATH') && @file_exists(FCPATH . 'assets/js/charts/core.js')) ? (string) @filemtime(FCPATH . 'assets/js/charts/core.js') : $pl_v;
		return array($base . 'js/charts/core.js?v=' . $cv, $base . 'js/charts/charts.js?v=' . $cv, $base . 'js/charts/animated.js?v=' . $cv);
	}),
);
$pl_flash_success = isset($flash_success) && is_string($flash_success) ? $flash_success : '';
$pl_flash_error = isset($flash_error) && is_string($flash_error) ? $flash_error : '';
$pl_local_assets = (!empty($_SERVER['HTTP_HOST']) && !empty($_SERVER['SCRIPT_NAME'])) ? (rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/assets/') : $pl_assets;
$pl_reports_css_v = (defined('FCPATH') && @file_exists(FCPATH . 'assets/css/crm-reports.css')) ? (string) @filemtime(FCPATH . 'assets/css/crm-reports.css') : $pl_v;
?>
<link href="<?php echo $pl_local_assets; ?>css/crm-reports.css?v=<?php echo rawurlencode($pl_reports_css_v); ?>" rel="stylesheet" type="text/css" />
<link href="<?php echo $pl_local_assets; ?>css/pipeline.css?v=<?php echo $pl_v; ?>" rel="stylesheet" type="text/css" />

<div class="page-content-wrapper pl-scope">
	<div class="page-content">
		<div class="row">
			<div class="col-md-12">
				<div class="portlet light bordered" id="pl_board_root">
					<ul class="page-breadcrumb breadcrumb">
						<li><a href="<?php echo base_url(get_module() . '/dashboard'); ?>">Home</a><i class="fa fa-circle" aria-hidden="true"></i></li>
						<li><a href="<?php echo base_url(get_module() . '/leads/lead_report'); ?>">Leads</a><i class="fa fa-circle" aria-hidden="true"></i></li>
						<li><span class="active" aria-current="page">Pipeline</span></li>
					</ul>
					<div class="portlet-title pl-portlet-title">
						<div class="caption">
							<i class="icon-graph font-green-sharp" aria-hidden="true"></i>
							<h1 class="caption-subject font-green-sharp sbold" id="pl_board_heading" tabindex="-1">
								Lead Pipeline <span class="badge badge-default" id="pl_total_badge">&ndash;</span>
							</h1>
						</div>
						<div class="pl-actions">
							<?php // Updated by Shawn Arakal â€” 2026-10-31 19:44 IST : Board | Dashboard switch (pipeline-dashboard.js). ?>
							<div class="btn-group pl-viewswitch" role="group" aria-label="Pipeline view">
								<button type="button" class="btn btn-default btn-sm active" id="pl_view_board" aria-pressed="true"><i class="fa fa-columns" aria-hidden="true"></i> Board</button>
								<button type="button" class="btn btn-default btn-sm" id="pl_view_dash" aria-pressed="false" aria-controls="pl_dash"><i class="fa fa-area-chart" aria-hidden="true"></i> Dashboard</button>
							</div>
							<button type="button" class="btn btn-xs crm-tour-trigger-btn" id="startPipelineTour" title="Step-by-step guidance tour" onclick="if(window.CRMGuidedTour){CRMGuidedTour.start();}return false;">
								<i class="fa fa-play-circle"></i> Guided Tour
							</button>
							<div class="pl-search" role="search">
								<label for="f_search" class="sr-only">Search leads</label>
								<i class="fa fa-search pl-search-icon" aria-hidden="true"></i>
								<input type="search" id="f_search" class="form-control input-sm" maxlength="100" placeholder="Search leads..." aria-describedby="pl_search_help">
								<span class="sr-only" id="pl_search_help">Searches lead name, company and mobile. The board updates as you type.</span>
							</div>
							<button type="button" class="btn btn-default btn-sm" id="pl_filters_toggle" aria-expanded="false" aria-controls="pl_filters">
								<i class="fa fa-filter" aria-hidden="true"></i> Filters <span class="badge pl-filter-count" id="pl_filters_count" style="display: none;"></span>
							</button>
							<div class="pl-stage-view">
								<label for="pl_stage_view"><i class="fa fa-columns" aria-hidden="true"></i> Stage View</label>
								<select id="pl_stage_view" class="form-control input-sm"><option value="">All stages</option></select>
							</div>
							<a href="<?php echo base_url(get_module() . '/leads/add_lead'); ?>" class="btn btn-success btn-sm pl-btn-add"><i class="fa fa-plus" aria-hidden="true"></i> Add Lead</a>
							<button type="button" class="btn btn-default btn-sm" id="pl_toggle_reports" aria-expanded="false" aria-controls="pl_reports"><i class="fa fa-bar-chart" aria-hidden="true"></i> Reports</button>
							<?php if (!empty($is_admin)) { ?>
								<a href="<?php echo base_url(get_module() . '/masters/pipeline_stages'); ?>" class="btn btn-default btn-sm"><i class="fa fa-cog" aria-hidden="true"></i> Pipeline Stages</a>
							<?php } ?>
							<button type="button" class="btn btn-default btn-sm" id="pl_refresh"><i class="fa fa-refresh" id="pl_refresh_icon" aria-hidden="true"></i> Refresh</button>
						</div>
					</div>

					<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : flash messages (e.g. from the follow-up form, same alerts as view_lead.php). ?>
					<?php if ($pl_flash_error !== '') { ?>
						<div class="alert alert-danger alert-dismissable pl-alert" id="pl_flash_error" role="alert">
							<button type="button" class="close" data-dismiss="alert" aria-label="Close">&times;</button>
							<?php echo html_escape($pl_flash_error); ?>
						</div>
					<?php } ?>
					<?php if ($pl_flash_success !== '') { ?>
						<div class="alert alert-success alert-dismissable pl-alert" id="pl_flash_success" role="status">
							<button type="button" class="close" data-dismiss="alert" aria-label="Close">&times;</button>
							<?php echo html_escape($pl_flash_success); ?>
						</div>
					<?php } ?>
					<div id="pl_alert" class="alert alert-danger pl-alert" role="alert" style="display: none;"></div>
					<div id="pl_notice" class="alert alert-info pl-alert" role="status" style="display: none;"></div>
					<div id="pl_won_notice" class="alert alert-success pl-alert pl-won-notice" role="status" aria-live="polite" style="display: none;"></div>
					<div id="pl_lead_filter_banner" class="alert alert-info pl-alert pl-lead-banner" role="status" aria-live="polite" style="display: none;">
						<span id="pl_lead_filter_text"></span>
						<span class="pl-lead-banner-actions">
							<button type="button" class="btn btn-default btn-xs" id="pl_lead_history_btn" style="display: none;"><i class="fa fa-history" aria-hidden="true"></i> View Stage History &amp; Details</button>
							<button type="button" class="btn btn-primary btn-xs" id="pl_lead_filter_clear"><i class="fa fa-times" aria-hidden="true"></i> Show All Leads</button>
						</span>
					</div>

					<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : filter panel, collapsed by default; fields apply on Apply / Enter. ?>
					<form class="pl-filters" id="pl_filters" aria-label="Filter the pipeline" autocomplete="off" style="display: none;" novalidate>
						<div class="pl-field" id="f_owner_wrap" style="display: none;">
							<label for="f_owner">Salesperson</label>
							<select id="f_owner" class="form-control input-sm"><option value="">All salespersons</option></select>
						</div>
						<div class="pl-field">
							<label for="f_source">Lead Source</label>
							<select id="f_source" class="form-control input-sm">
								<option value="">Any source</option><option value="MANUAL">Manual / other</option><option value="INDIAMART">IndiaMART</option><option value="TRADEINDIA">TradeIndia</option>
								<option value="META">Meta</option><option value="GOOGLE">Google</option><option value="WHATSAPP_ADS">WhatsApp Ads</option>
							</select>
						</div>
						<div class="pl-field">
							<label for="f_priority">Priority</label>
							<select id="f_priority" class="form-control input-sm">
								<option value="">Any priority</option><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option>
							</select>
						</div>
						<div class="pl-field">
							<label for="f_stage">Stage</label>
							<select id="f_stage" class="form-control input-sm"><option value="">All stages</option></select>
						</div>
						<div class="pl-field">
							<label for="f_followup">Follow-up status</label>
							<select id="f_followup" class="form-control input-sm">
								<option value="">Any follow-up</option><option value="overdue">Overdue</option><option value="today">Due today</option>
								<option value="upcoming">Upcoming</option><option value="none">No pending follow-up</option>
							</select>
						</div>
						<div class="pl-field">
							<label for="f_followup_date">Follow-up date</label>
							<input type="date" id="f_followup_date" class="form-control input-sm" aria-describedby="f_followup_date_help">
							<span class="sr-only" id="f_followup_date_help">Leads with a pending follow-up planned on this date.</span>
						</div>
						<div class="pl-field">
							<label for="f_from">Created from</label>
							<input type="date" id="f_from" class="form-control input-sm">
						</div>
						<div class="pl-field">
							<label for="f_to">Created to</label>
							<input type="date" id="f_to" class="form-control input-sm">
						</div>
						<div class="pl-field">
							<label for="f_crm_status">Lead status</label>
							<select id="f_crm_status" class="form-control input-sm">
								<option value="">All statuses</option><option value="Active">Active</option><option value="FS">Approval requested</option>
								<option value="Approved">Approved</option><option value="Rejected">Rejected</option><option value="Deactivated">Deactivated</option>
							</select>
						</div>
						<div class="pl-field">
							<label for="f_sort">Sort</label>
							<select id="f_sort" class="form-control input-sm">
								<?php // Updated by Shawn Arakal â€” 2026-10-30 01:16 IST : "Value" sorts removed (the CRM records no lead amount). ?>
								<option value="newest">Newest first</option><option value="oldest">Oldest first</option>
								<option value="name">Name A&ndash;Z</option><option value="followup">Next follow-up</option>
							</select>
						</div>
						<div class="pl-filter-actions">
							<button type="submit" class="btn btn-success btn-sm" id="pl_apply"><i class="fa fa-check" aria-hidden="true"></i> Apply</button>
							<button type="button" class="btn btn-default btn-sm" id="pl_clear"><i class="fa fa-undo" aria-hidden="true"></i> Reset</button>
						</div>
					</form>

					<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : 6 summary cards, values from summary.totals only. ?>
					<ul class="pl-kpis" aria-label="Pipeline summary">
						<li class="pl-kpi"><span class="pl-kpi-icon pl-kpi-blue" aria-hidden="true"><i class="fa fa-users"></i></span>
							<div class="pl-kpi-body"><div class="pl-kpi-label">Total Leads</div><div class="pl-kpi-value" id="kpi_total">&ndash;</div><div class="pl-kpi-sub" id="kpi_total_sub">All leads in view</div></div></li>
						<li class="pl-kpi"><span class="pl-kpi-icon pl-kpi-purple" aria-hidden="true"><i class="fa fa-line-chart"></i></span>
							<div class="pl-kpi-body"><div class="pl-kpi-label">Active Pipeline</div><div class="pl-kpi-value" id="kpi_open">&ndash;</div><div class="pl-kpi-sub" id="kpi_open_sub">&nbsp;</div></div></li>
						<li class="pl-kpi"><span class="pl-kpi-icon pl-kpi-green" aria-hidden="true"><i class="fa fa-trophy"></i></span>
							<div class="pl-kpi-body"><div class="pl-kpi-label">Won Leads</div><div class="pl-kpi-value" id="kpi_won">&ndash;</div><div class="pl-kpi-sub" id="kpi_won_sub">&nbsp;</div></div></li>
						<li class="pl-kpi"><span class="pl-kpi-icon pl-kpi-red" aria-hidden="true"><i class="fa fa-times-circle"></i></span>
							<div class="pl-kpi-body"><div class="pl-kpi-label">Lost Leads</div><div class="pl-kpi-value" id="kpi_lost">&ndash;</div><div class="pl-kpi-sub" id="kpi_lost_sub">&nbsp;</div></div></li>
						<li class="pl-kpi"><span class="pl-kpi-icon pl-kpi-orange" aria-hidden="true"><i class="fa fa-clock-o"></i></span>
							<div class="pl-kpi-body"><div class="pl-kpi-label">Avg. Conversion Time</div><div class="pl-kpi-value" id="kpi_conv_time">&ndash;</div><div class="pl-kpi-sub" id="kpi_conv_time_sub">Pipeline average (created &rarr; Won)</div></div></li>
						<?php // Updated by Shawn Arakal â€” 2026-10-27 21:21 IST : fa-pie-chart (fa-percent needs Font Awesome 4.5; the CRM has 4.4.0). ?>
						<li class="pl-kpi"><span class="pl-kpi-icon pl-kpi-teal" aria-hidden="true"><i class="fa fa-pie-chart"></i></span>
							<div class="pl-kpi-body"><div class="pl-kpi-label">Conversion Rate</div><div class="pl-kpi-value" id="kpi_conv">&ndash;</div><div class="pl-kpi-sub" id="kpi_conv_sub">Won &divide; (Won + Lost)</div></div></li>
					</ul>
					<p class="pl-kpi-caption" id="pl_kpi_caption">Totals cover every lead you can see that matches the filters (all pages).</p>

					<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : report sections (funnel, stage, salesperson, source, outcomes, key figures). ?>
					<section class="pl-reports" id="pl_reports" aria-labelledby="pl_reports_title" style="display: none;">
						<div class="pl-reports-head">
							<div>
								<h2 class="pl-reports-title" id="pl_reports_title">Pipeline Reports</h2>
								<p class="pl-kpi-caption" id="rep_caption">Calculated on the server from every lead you can see that matches the filters.</p>
							</div>
						</div>
						<div class="pl-rep-grid">
							<div class="pl-rep-block">
								<h3 id="rep_funnel_title">Pipeline Funnel</h3>
								<ol class="pl-funnel" id="rep_funnel" aria-labelledby="rep_funnel_title"></ol>
							</div>
							<div class="pl-rep-block">
								<h3 id="rep_keyfigs_title">Key figures</h3>
								<dl class="pl-keyfigs" id="rep_keyfigs" aria-labelledby="rep_keyfigs_title"></dl>
							</div>
						</div>
						<?php // Updated by Shawn Arakal â€” 2026-10-30 01:16 IST : no business value; the salesperson table shows 10 rows at a time. ?>
						<h3>Stage-wise Lead Count</h3><div class="table-responsive"><table class="table table-striped table-bordered table-hover table-condensed" id="rep_stage"></table></div>
						<h3>Salesperson-wise Pipeline</h3><div class="table-responsive"><table class="table table-striped table-bordered table-hover table-condensed" id="rep_owner"></table></div>
						<div class="pl-pager" id="rep_owner_pager" role="group" aria-label="Salesperson pages" style="display: none;"></div>
						<h3>Lead Source-wise Conversion</h3><div class="table-responsive"><table class="table table-striped table-bordered table-hover table-condensed" id="rep_source"></table></div>
						<h3>Won / Lost / Junk Analysis</h3>
						<p class="pl-kpi-caption" id="rep_outcomes_note" style="display: none;"></p>
						<div class="table-responsive"><table class="table table-striped table-bordered table-hover table-condensed" id="rep_outcomes"></table></div>
					</section>

					<p class="sr-only" id="pl_status" role="status" aria-live="polite"></p>
					<div class="pl-empty" id="pl_empty" style="display: none;">
						<span class="pl-empty-text">No leads match the current filters.</span>
						<button type="button" class="btn btn-default btn-sm" data-action="clear">Reset filters</button>
					</div>
					<?php // Updated by Shawn Arakal â€” 2026-10-31 19:44 IST : Dashboard view (charts); the panels are built by
					      // pipeline-dashboard.js from the board's data and getAnalytics. Hidden until "Dashboard" is chosen. ?>
					<section class="pl-dash" id="pl_dash" aria-labelledby="pl_dash_title" style="display: none;">
						<h2 class="sr-only" id="pl_dash_title">Pipeline dashboard</h2>
						<p class="pl-dash-status" id="pl_dash_status" role="status" aria-live="polite" style="display: none;"></p>
						<div class="pl-dash-coverage" id="pl_dash_coverage"></div>
						<div class="pl-dash-grid" id="pl_dash_grid"></div>
					</section>
					<div class="pl-board-tools">
						<div class="pl-stage-tabs" id="pl_stage_tabs" role="group" aria-label="Show stage"></div>
						<div class="pl-pan">
							<button type="button" class="btn btn-default btn-sm" id="pl_pan_left" aria-label="Scroll the board left"><i class="fa fa-chevron-left" aria-hidden="true"></i></button>
							<button type="button" class="btn btn-default btn-sm" id="pl_pan_right" aria-label="Scroll the board right"><i class="fa fa-chevron-right" aria-hidden="true"></i></button>
						</div>
					</div>
					<?php // Updated by Shawn Arakal â€” 2026-10-31 14:45 IST : horizontal scrollbar above the columns, kept in step with
					      // the board's own scrollbar (shown only when the columns are wider than the screen). ?>
					<div class="pl-hscroll" id="pl_hscroll" aria-hidden="true" tabindex="-1"><div class="pl-hscroll-inner" id="pl_hscroll_inner"></div></div>
					<div class="pl-board-wrap" id="board_wrapper" role="region" aria-label="Pipeline board (scrolls sideways when the stages do not fit)" aria-busy="true" tabindex="0">
						<div class="pl-board" id="board_columns_container">
							<div class="pl-state" role="status"><i class="fa fa-spinner fa-spin" aria-hidden="true"></i> Loading pipeline&hellip;</div>
						</div>
					</div>
					<div class="pl-loadmore" id="pl_loadmore"></div>

					<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : bottom info strip (static text of the design) + dynamic stage legend. ?>
					<section class="pl-info" id="pl_info" aria-label="About the Lead Pipeline">
						<ul class="pl-info-list">
							<li class="pl-info-item"><span class="pl-info-icon pl-kpi-blue" aria-hidden="true"><i class="fa fa-globe"></i></span>
								<div><strong class="pl-info-title">Multiple Lead Sources</strong><p>Website, Justdial, IndiaMART, Meta Ads, Referrals, Walk-ins and more.</p></div></li>
							<li class="pl-info-item"><span class="pl-info-icon pl-kpi-purple" aria-hidden="true"><i class="fa fa-sitemap"></i></span>
								<div><strong class="pl-info-title">Centralized Pipeline</strong><p>All leads in one place. Easy to track, manage and update.</p></div></li>
							<li class="pl-info-item"><span class="pl-info-icon pl-kpi-teal" aria-hidden="true"><i class="fa fa-eye"></i></span>
								<div><strong class="pl-info-title">Better Visibility</strong><p>Know where every lead stands in the sales process.</p></div></li>
							<li class="pl-info-item"><span class="pl-info-icon pl-kpi-orange" aria-hidden="true"><i class="fa fa-bell"></i></span>
								<div><strong class="pl-info-title">Faster Follow-ups</strong><p>Timely actions, reminders and notes to close more deals.</p></div></li>
						</ul>
						<div class="pl-legend">
							<strong class="pl-info-title" id="pl_legend_title">Stage Legend</strong>
							<ul class="pl-legend-list" id="pl_legend" aria-labelledby="pl_legend_title"><li class="pl-legend-empty">&ndash;</li></ul>
						</div>
					</section>
					<p class="pl-tagline">A well-managed pipeline brings more clarity, better follow-ups and higher conversions. <span class="pl-tagline-sep" aria-hidden="true">|</span>
						<strong>MI-Btrack CRM &ndash; Manage Leads. Maximize Opportunities.</strong></p>
				</div>
			</div>
		</div>
	</div>
</div>

<div id="pl_toast" class="alert alert-success pl-toast" role="status" aria-live="polite" style="display: none;">
	<i class="fa fa-check-circle" aria-hidden="true"></i> <span class="pl-toast-text"></span>
</div>

<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : "Update Lead Stage" dialog; remark always required. ?>
<?php // Updated by Shawn Arakal â€” 2026-10-31 14:45 IST : confirmation shows lead, current stage and the stage it moves to;
      // the "Final amount" field for Won is removed (no price logic in the pipeline for now). ?>
<div class="modal fade pl-modal" id="pl_move_modal" tabindex="-1" role="dialog" aria-labelledby="pl_move_title" aria-describedby="pl_move_facts" aria-hidden="true">
	<div class="modal-dialog">
		<div class="modal-content">
			<div class="modal-header">
				<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button>
				<h4 class="modal-title font-green-sharp sbold"><i class="fa fa-exchange" aria-hidden="true"></i> <span id="pl_move_title">Update Lead Stage</span></h4>
			</div>
			<div class="modal-body">
				<dl class="pl-move-facts" id="pl_move_facts">
					<dt>Lead</dt><dd id="pl_move_lead"></dd>
					<dt>Current stage</dt><dd id="pl_move_from"></dd>
					<dt>Moving to</dt><dd id="pl_move_to" aria-live="polite"></dd>
				</dl>
				<div class="form-group">
					<label for="pl_move_target">New stage <span class="pl-required" aria-hidden="true">*</span></label>
					<select id="pl_move_target" class="form-control" required aria-required="true"></select>
				</div>
				<div class="form-group" id="pl_move_reason_group" style="display: none;">
					<label for="pl_move_reason">Reason <span class="pl-required" aria-hidden="true">*</span></label>
					<select id="pl_move_reason" class="form-control" required aria-required="true"></select>
				</div>
				<div id="pl_move_won_group" style="display: none;">
					<p class="pl-won-date" id="pl_move_won_date">Won date: <strong id="pl_move_won_date_val"></strong> (recorded with this update)</p>
				</div>
				<div class="form-group">
					<label for="pl_move_remarks">Remarks <span class="pl-required" aria-hidden="true">*</span></label>
					<textarea id="pl_move_remarks" class="form-control" rows="3" maxlength="500" required aria-required="true" aria-describedby="pl_move_remarks_help"></textarea>
					<span class="help-block" id="pl_move_remarks_help">Required for every stage change (up to 500 characters).</span>
				</div>
				<p id="pl_move_hint" class="help-block" aria-live="polite"></p>
				<div id="pl_move_error" class="alert alert-danger" role="alert" style="display: none; margin-bottom: 0;"></div>
			</div>
			<div class="modal-footer">
				<button type="button" class="btn btn-default" data-dismiss="modal" id="pl_move_cancel">Cancel</button>
				<button type="button" class="btn btn-success" id="pl_move_confirm">Update Stage</button>
			</div>
		</div>
	</div>
</div>

<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : details dialog with lead fields, notes link, history and actions. ?>
<div class="modal fade pl-modal" id="pl_detail_modal" tabindex="-1" role="dialog" aria-labelledby="pl_detail_title" aria-hidden="true">
	<div class="modal-dialog">
		<div class="modal-content">
			<div class="modal-header">
				<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button>
				<h4 class="modal-title font-green-sharp sbold"><i class="icon-eye" aria-hidden="true"></i> <span id="pl_detail_title">Lead details</span></h4>
			</div>
			<div class="modal-body">
				<dl class="pl-detail-fields" id="pl_detail_fields"></dl>
				<p class="pl-detail-notes"><strong>Notes &amp; follow-ups:</strong> the full list is on the lead page.
					<a href="#" id="pl_detail_open" target="_blank" rel="noopener" style="display: none;"><i class="fa fa-external-link" aria-hidden="true"></i> Open lead page<span class="sr-only"> (opens in a new tab)</span></a></p>
				<h5 class="pl-detail-h" id="pl_detail_history_title">Pipeline history</h5>
				<ul class="pl-history" id="pl_detail_history" aria-labelledby="pl_detail_history_title" tabindex="-1" aria-live="polite"></ul>
			</div>
			<div class="modal-footer">
				<a href="#" id="pl_detail_edit" class="btn btn-default pull-left" style="display: none;"><i class="fa fa-pencil" aria-hidden="true"></i> Edit Lead</a>
				<a href="#" id="pl_detail_customer" class="btn btn-info pull-left" target="_blank" rel="noopener" style="display: none;"><i class="fa fa-user" aria-hidden="true"></i> View Customer</a>
				<button type="button" class="btn btn-default" id="pl_detail_followup" style="display: none;"><i class="fa fa-phone" aria-hidden="true"></i> Add Follow-up</button>
				<button type="button" class="btn btn-success" id="pl_detail_move" style="display: none;"><i class="fa fa-exchange" aria-hidden="true"></i> Change Stage</button>
				<button type="button" class="btn btn-default" data-dismiss="modal">Close</button>
			</div>
		</div>
	</div>
</div>

<?php // Updated by Shawn Arakal â€” 2026-10-27 02:31 IST : holds the CRM's own Add Follow-up form (leads/add_lead_follwoup), as in view_lead.php. ?>
<div class="modal fade pl-modal pl-form-modal" id="pl_form_modal" tabindex="-1" role="dialog" aria-labelledby="pl_form_title" aria-hidden="true" data-backdrop="static">
	<div class="modal-dialog modal-md">
		<div class="modal-content"></div>
	</div>
</div>

<script type="application/json" id="pl_config"><?php echo json_encode($pl_cfg, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
<script src="<?php echo $pl_assets; ?>js/pipeline/pipeline-core.js?v=<?php echo $pl_v; ?>"></script>
<script src="<?php echo $pl_assets; ?>js/pipeline/pipeline-ui.js?v=<?php echo $pl_v; ?>"></script>
<script src="<?php echo $pl_assets; ?>js/pipeline/pipeline-board.js?v=<?php echo $pl_v; ?>"></script>
<?php // Updated by Shawn Arakal â€” 2026-10-31 19:44 IST : dashboard view, after the board (it uses the board's data). ?>
<script src="<?php echo $pl_assets; ?>js/pipeline/pipeline-dashboard.js?v=<?php echo $pl_v; ?>"></script>

<script type="text/javascript">
// 1. Contextual Help Definitions for Pipeline
window.CRM_PAGE_HELP = {
    '#pl_stage_view': {
        title: 'Stage Isolation View',
        desc: 'Focus on a single sales stage column for deep review or select "All stages" for the full overview.',
        example: 'Select specific stage'
    },
    '#f_source': {
        title: 'Lead Source Filter',
        desc: 'Filter deals by origin channel: Manual, IndiaMART, Meta, Google, or WhatsApp Ads.',
        example: 'Select IndiaMART'
    },
    '#f_priority': {
        title: 'Deal Priority Filter',
        desc: 'Filter deals by urgency level: High, Medium, or Low priority.',
        example: 'Select High for urgent deals'
    },
    '#f_followup': {
        title: 'Follow-Up Status Filter',
        desc: 'Filter leads by planned follow-up status: Overdue, Due today, Upcoming, or None.',
        example: 'Select Due today'
    },
    '#f_crm_status': {
        title: 'Lead CRM Status',
        desc: 'Filter leads by operational status: Active, Approval requested, Approved, or Rejected.',
        example: 'Select Active'
    },
    '#f_sort': {
        title: 'Card Sort Order',
        desc: 'Order cards inside stage columns by Newest first, Oldest first, Name A-Z, or Follow-up date.',
        example: 'Select Next follow-up'
    },
    '#pl_move_target': {
        title: 'Target Pipeline Stage',
        desc: 'Select the new stage column to advance or regress this deal along your sales process.',
        example: 'Select Proposal Sent or Won'
    },
    '#pl_move_remarks': {
        title: 'Stage Transition Remarks',
        desc: 'Enter required notes explaining why this lead was advanced or transitioned to this stage.',
        example: 'Customer accepted proposal terms'
    }
};

// 2. Visual Pipeline Guided Tour Steps
window.CRM_PAGE_TOUR = {
    pageKey: 'vendor_lead_pipeline',
    button: '#startPipelineTour',
    steps: [
        {
            target: '#startPipelineTour',
            element: '#startPipelineTour',
            title: 'Welcome to Visual Sales Pipeline',
            desc: 'Welcome to the interactive Kanban sales pipeline. Track every deal seamlessly from initial enquiry to closure.',
            description: 'Welcome to the interactive Kanban sales pipeline. Track every deal seamlessly from initial enquiry to closure.',
            example: 'Click Next to explore pipeline controls.'
        },
        {
            target: '.pl-viewswitch',
            element: '.pl-viewswitch',
            title: 'Board & Analytics Switching',
            desc: 'Toggle between the interactive Kanban drag-and-drop board and the visual amCharts analytics dashboard with one click.',
            description: 'Toggle between the interactive Kanban drag-and-drop board and the visual amCharts analytics dashboard with one click.',
            example: 'Switch to Dashboard to view conversion velocity.'
        },
        {
            target: '#f_search',
            element: '#f_search',
            title: 'Instant Deal Search',
            desc: 'Quickly find any prospect by lead name, company entity, or phone number. The board filters dynamically as you type.',
            description: 'Quickly find any prospect by lead name, company entity, or phone number. The board filters dynamically as you type.',
            example: 'Type "ABC" or mobile digits to isolate cards.'
        },
        {
            target: '#pl_filters_toggle',
            element: '#pl_filters_toggle',
            title: 'Multi-Criteria Filtering',
            desc: 'Filter deals by sales urgency (High/Medium/Low), assigned sales executive, product line, or creation date.',
            description: 'Filter deals by sales urgency (High/Medium/Low), assigned sales executive, product line, or creation date.',
            example: 'Click Filters to focus on hot deals.'
        },
        {
            target: '#pl_stage_view',
            element: '#pl_stage_view',
            title: 'Stage Isolation View',
            desc: 'Focus on a single sales stage column for deep review or select "All stages" for the complete bird\'s-eye view.',
            description: 'Focus on a single sales stage column for deep review or select "All stages" for the complete bird\'s-eye view.',
            example: 'Select "Proposal Sent" to review proposals out for signature.'
        },
        {
            target: '.pl-kpis',
            element: '.pl-kpis',
            title: 'Pipeline KPI Metrics',
            desc: 'Review real-time high-level summaries: Total Leads, Active Pipeline count, Won deals, Lost deals, Average Conversion Time, and Conversion Ratio.',
            description: 'Review real-time high-level summaries: Total Leads, Active Pipeline count, Won deals, Lost deals, Average Conversion Time, and Conversion Ratio.',
            example: 'Monitor your team\'s closing ratio at a glance.'
        },
        {
            target: '#board_wrapper, .pl-board, #board_columns_container',
            element: '#board_wrapper, .pl-board, #board_columns_container',
            title: 'Drag-and-Drop Stage Transitions',
            desc: 'Drag any lead card between stage columns to advance its pipeline status. The system prompts for mandatory reasons when moving to Won or Lost.',
            description: 'Drag any lead card between stage columns to advance its pipeline status. The system prompts for mandatory reasons when moving to Won or Lost.',
            example: 'Drag from "Contacted" to "Proposal Sent".'
        },
        {
            target: '#pl_toggle_reports',
            element: '#pl_toggle_reports',
            title: 'Pipeline Reports & Analytics',
            desc: 'Click Reports to reveal in-depth funnel charts, key figures, salesperson velocity tables, source conversion, and win/loss breakdowns.',
            description: 'Click Reports to reveal in-depth funnel charts, key figures, salesperson velocity tables, source conversion, and win/loss breakdowns.',
            example: 'Click Reports to examine team performance.'
        },
        {
            target: '#pl_refresh',
            element: '#pl_refresh',
            title: 'Instant Data Sync',
            desc: 'Click Refresh to immediately fetch latest status updates submitted by your mobile app field reps.',
            description: 'Click Refresh to immediately fetch latest status updates submitted by your mobile app field reps.',
            example: 'Click to sync without full page reload.'
        }
    ]
};

if (typeof CRMGuidedTour !== 'undefined') {
    CRMGuidedTour.init(window.CRM_PAGE_TOUR);
}
if (typeof CRMContextHelp !== 'undefined') {
    CRMContextHelp.attachDictionary(window.CRM_PAGE_HELP);
}
</script>
