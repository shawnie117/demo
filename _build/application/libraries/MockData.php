<?php

defined('BASEPATH') OR exit('No direct script access allowed');

/**
 * DEMO BUILD RIG - Mock data source
 * -------------------------------------------------------------------------
 * One public method per backend API method name. Api.php dispatches to these
 * by name, so the contract is: method name must match the Java endpoint name
 * exactly, and the returned array must match the shape the views read.
 *
 * Positional params arrive exactly as production sends them:
 *   $p['one'], $p['two'], $p['three'] ... $p['seventynine']
 * Meaning varies per method, mirroring AaGeneralClassForPost.
 *
 * ALL DATA IS SYNTHETIC. No real customer records, no live keys.
 */
class MockData
{
    // Demo tenant identity, mirrors a single vendor company/branch.
    const DEMO_USER_ID    = '9001';
    const DEMO_EMP_ID     = '5001';
    const DEMO_BRANCH_ID  = '104';
    const DEMO_COMPANY_ID = '175';

    // ---------------------------------------------------------------------
    // Store access
    // ---------------------------------------------------------------------

    /**
     * Load a seed table. Writes made during a demo session live in the
     * session-scoped overlay so each trainee gets an isolated sandbox.
     */
    protected function table($name)
    {
        require_once APPPATH . 'libraries/MockSeed.php';
        return MockSeed::table($name);
    }

    protected function p($params, $key, $default = NULL)
    {
        return isset($params[$key]) && $params[$key] !== '' ? $params[$key] : $default;
    }

    // =====================================================================
    // AUTH
    // =====================================================================

    /**
     * Login. Production returns one row describing the outcome.
     * Login::index() branches on login_result / customer_subscription_status
     * / two_step_verify_status, so all three must be present.
     */
    public function getLoginDetails($p)
    {
        $username = strtolower(trim((string) $this->p($p, 'one', '')));
        $password = (string) $this->p($p, 'two', '');

        require_once APPPATH . 'libraries/DemoAccounts.php';
        $account = DemoAccounts::authenticate($username, $password);
        if ($account) { return array($this->loginRow($account)); }

        // Wrong credentials: production returns a Failed row with a message,
        // which Login::index() surfaces as a flash error. Preserve that.
        return array(array(
            'login_result'                 => 'Failed',
            'login_msg'                    => 'Invalid Username-Password',
            'customer_subscription_status'  => 'Active',
            'two_step_verify_status'        => 'Verified',
        ));
    }

    protected function loginRow($acct)
    {
        return array(
            'login_result'                 => 'Success',
            'login_msg'                    => 'Login Successful',
            'customer_subscription_status' => 'Active',
            'two_step_verify_status'       => 'Verified',

            'user_id'            => $acct['user_id'],
            'user_permission_id' => $acct['permission_id'],
            'user_person_name'   => $acct['person_name'],
            'user_emp_id'        => $acct['emp_id'],
            'user_branch_id'     => self::DEMO_BRANCH_ID,
            'user_company_id'    => self::DEMO_COMPANY_ID,
            'user_cust_id'       => '',
            'user_type'          => 'vendor',
            'user_mob'           => $acct['mobile'],
            'user_emailid'       => $acct['email'],
            'branch_name'        => 'Kharghar (Head Office)',
            'user_branch_name'   => 'Kharghar (Head Office)',
            'company_name'       => 'Demo Systems Pvt Ltd',
            'user_image'         => base_url('assets/images/default_user.png'),
            'user_designation'   => $acct['designation'],
            'emp_name'           => $acct['person_name'],
            'demo_username'      => $acct['demo_username'],
            'demo_version'       => $acct['demo_version'],
            'demo_industry'      => $acct['demo_industry'],
        );
    }

    /**
     * Api::checkUserActiveStatus() polls this every 60s in production and
     * force-logs-out on active !== 1. Keep the demo user always active.
     */
    public function getcheckUserActiveStatus($p)
    {
        return array('active' => 1);
    }

    // =====================================================================
    // APP SHELL
    // =====================================================================

    /**
     * Sidebar menu. Contract read by _parts/header.php:
     *   $header_menu_list[0]['menuList'][] = array(
     *       menu_name, menu_no, menu_status ('A'), submenuList[]
     *   )
     *   submenuList[] = array(
     *       sub_menu_no, sub_menu_menuno, sub_menu_name,
     *       sub_menu_filename ('controller/method'), sub_menu_icon
     *   )
     *
     * header.php highlights the active item by matching sub_menu_filename
     * against "<segment n-1>/<segment n>", so filenames must be real routes.
     */
    public function getMenuDashboardWebDetails($p)
    {
        // Group order mirrors the reference sidebar screenshot:
        // Dashboard (hard-coded in _parts/header.php), Admin, Masters,
        // Customers, Leads, Quotation, COMPLAINT, TICKETS, SEND SMS / Email,
        // Notification, Reports, Inventory, FAQ, Employee. PHP preserves
        // insertion order for string keys, so this array IS the render order.
        $menus = array(
            'Admin' => array(
                array('Branch Report',           'admin/branch_report',                  'icon-home'),
                array('Two Step Verification',   'admin/two_step_verification_report',   'icon-lock'),
                array('Integrations',            'admin/integrations',                   'icon-share'),
                array('My Account',              'admin/my_account',                     'icon-user'),
            ),
            'Masters' => array(
                array('Product Master',          'masters/sale_product_report',          'icon-tag'),
                array('AMC Master',              'masters/amc_report',                   'icon-refresh'),
                array('One Time Service',        'masters/one_time_service_report',      'icon-wrench'),
                array('Reference Master',        'masters/reference_report',             'icon-share'),
                array('Brand Master',            'masters/brand_report',                 'icon-tag'),
                array('Department',              'masters/department_report',             'icon-layers'),
                array('Sub Department',          'masters/sub_department_report',         'icon-layers'),
                array('Designation',             'masters/permission_report',            'icon-badge'),
                array('Education',               'masters/education_report',             'icon-graduation'),
                array('Company Type',            'masters/company_type_report',          'icon-briefcase'),
                array('City Master',             'masters/city_report',                  'icon-map'),
                array('Area Master',             'masters/area_report',                  'icon-map'),
                array('Terms & Conditions',      'masters/terms_n_conditions_report',    'icon-doc'),
                array('Invoice T&C',             'masters/invoice_tc_report',            'icon-doc'),
                array('Invoice Pattern',         'masters/invoice_pattern_report',       'icon-doc'),
                array('Pipeline Stages',         'masters/pipeline_stages',              'icon-layers'),
                array('Cheque Register',         'masters/cheque_report',                'icon-credit-card'),
                array('FAQ Module',              'masters/faq_module_report',            'icon-question'),
                array('FAQ',                     'masters/faq_report',                   'icon-question'),
            ),
            'Customers' => array(
                array('Customer Report',         'customers/customer_report',            'icon-list'),
                array('Upcoming Services',       'customers/upcoming_service_report',    'icon-calendar'),
                array('Payment Report',          'customers/payment_report',             'icon-wallet'),
                array('Followup Report',         'customers/followup_report',            'icon-bubbles'),
                array('GST Report',              'customers/customer_gst_report',        'icon-doc'),
                array('Month Scheduler',         'customers/month_scheduler',            'icon-calendar'),
            ),
            'Leads' => array(
                array('Lead Pipeline',           'leads/pipeline',                       'icon-graph'),
                array('All Lead Report',         'leads/lead_report',                    'icon-list'),
                array('Lead Summary Report',     'leads/lead_summary_report',            'icon-bar-chart'),
                array('Team Summary',            'leads/team_summary',                   'icon-users'),
            ),
            'Quotation' => array(
                array('Quotation Report',        'reports/quotation_report',             'icon-calculator'),
            ),
            'COMPLAINT' => array(
                array('Complaint Report',        'customers/complaint_report',           'icon-notebook'),
            ),
            'TICKETS' => array(
                array('Ticket Report',           'customers/ticket_report',              'icon-tag'),
                array('Service Ticket Report',   'customers/service_ticket_report',      'icon-wrench'),
                array('Ticket Summary Report',   'customers/ticket_summary_report',      'icon-bar-chart'),
            ),
            'SEND SMS / Email' => array(
                array('Send SMS / Email',        'admin/send_sms_email',                 'icon-speech'),
                array('SMS / Email Report',      'admin/sms_email_report',               'icon-list'),
            ),
            'Notification' => array(
                array('Notification Master',     'masters/notification_report',          'icon-bell'),
            ),
            'Reports' => array(
                array('All Reports',             'reports/all_reports',                  'icon-folder'),
                array('All Sales Report',        'reports/all_sales_report',             'icon-basket'),
                array('Collection Report',       'reports/collection_report',            'icon-wallet'),
                array('Payment Balance Report',  'reports/payment_balance_report',       'icon-wallet'),
                array('Payment Defaulter',       'reports/payment_defaulter_report',     'icon-ban'),
                array('Sales Analysis',          'reports/sales_analysis_report',        'icon-graph'),
                array('Lead Analysis',           'reports/lead_analysis_report',         'icon-graph'),
                array('Complaint Analysis',      'reports/complaint_analysis_report',    'icon-graph'),
                array('Service Analysis',        'reports/service_analysis_report',      'icon-graph'),
                array('Ticket Analysis',         'reports/ticket_analysis_report',       'icon-graph'),
                array('ROI Report',              'reports/roi_report',                   'icon-pie-chart'),
                array('AMC Renewal Reminder',    'reports/amc_renewal_reminder',         'icon-refresh'),
                array('Password Change Track',   'reports/pwd_change_track_report',      'icon-key'),
            ),
            'Inventory' => array(
                array('Inventory Dashboard',     'inv_dashboard/index',                  'icon-speedometer'),
                array('Item Master',             'inventory/item_report',                'icon-tag'),
                array('Brand',                   'inventory/brand_report',               'icon-tag'),
                array('Category',                'inventory/category_report',            'icon-layers'),
                array('Sub Category',            'inventory/sub_category_report',        'icon-layers'),
                array('Unit',                    'inventory/unit_report',                'icon-cube'),
                array('Area',                    'inventory/area_report',                'icon-map'),
                array('Shelf',                   'inventory/shelf_report',               'icon-grid'),
                array('Sub Shelf',               'inventory/sub_shelf_report',           'icon-grid'),
                array('Supplier',                'inventory/supplier_report',            'icon-briefcase'),
                array('Supplier Liability',      'inventory/supplier_liability_report',  'icon-wallet'),
                array('Purchase Order',          'inventory/order_report',               'icon-doc'),
                array('Inward Stock',            'inventory/inward_report',              'icon-download'),
                array('Stock Report',            'inventory/stock_report',               'icon-list'),
                array('Barcode',                 'inventory/barcode_report',             'icon-printer'),
                array('Counter Billing',         'inventory/counter_billing_report',     'icon-calculator'),
                array('Sale Report',             'inventory/sale_report',                'icon-basket'),
                array('Payment',                 'inventory/payment_report',             'icon-wallet'),
            ),
            'FAQ' => array(
                array('FAQ',                     'dashboard/faq',                        'icon-question'),
            ),
            'Employee' => array(
                array('Employee Report',         'admin/employee_report',                'icon-users'),
                array('Employee Attendance',     'admin/emp_attendance_report',          'icon-check'),
                array('Employee Locations',      'admin/emp_location_report',            'icon-map'),
                array('Employee Availability',   'reports/employee_availability_report', 'icon-user-following'),
            ),
            // Below the fold of the reference screenshot, so order here is ours.
            'Teams' => array(
                array('Team Customer Report',    'reports/team_customer_report',         'icon-users'),
                array('Team Lead Report',        'reports/team_lead_report',             'icon-users'),
                array('Team Followup Report',    'reports/team_followup_report',         'icon-users'),
                array('Team Ticket Report',      'reports/team_ticket_report',           'icon-users'),
                array('Team Employee Report',    'reports/team_employee_report',         'icon-users'),
            ),
            'Daily Analysis Report' => array(
                array('Daily Analysis',          'reports/daily_analysis_report',        'icon-clock'),
            ),
        );

        $menuList = array();
        $menuNo   = 1;
        $subNo    = 1;

        foreach ($menus as $menuName => $subs) {
            $submenuList = array();
            foreach ($subs as $s) {
                $submenuList[] = array(
                    'sub_menu_no'       => (string) $subNo,
                    'sub_menu_menuno'   => (string) $menuNo,
                    'sub_menu_name'     => $s[0],
                    'sub_menu_filename' => $s[1],
                    'sub_menu_icon'     => $s[2],
                    'sub_menu_status'   => 'A',
                );
                $subNo++;
            }

            $menuList[] = array(
                'menu_name'   => $menuName,
                'menu_no'     => (string) $menuNo,
                'menu_status' => 'A',
                'submenuList' => $submenuList,
            );
            $menuNo++;
        }

        // The Java endpoint returns all three lists in row 0, and the views
        // read them from there:
        //   _parts/header.php   -> $header_menu_list[0]['menuList']
        //   dashboard.php:1674  -> $header_menu_list[0]['dashboardBlockList']
        //   dashboard.php:1765  -> $header_menu_list[0]['reminderBlockList']
        // Returning only menuList left the dashboard body completely empty,
        // because both of its foreach loops had nothing to iterate.
        return array(array(
            'menuList'           => $menuList,
            'dashboardBlockList' => $this->dashboardBlockList(),
            'reminderBlockList'  => $this->reminderBlockList(),
        ));
    }

    /**
     * Top-of-dashboard quick-action tiles.
     *
     * dashboard.php switches on $block['d_name'] to pick the icon and target
     * route, so these names are a fixed vocabulary - a value it does not
     * recognise renders as a tile with the default icon and a "#" link.
     */
    protected function dashboardBlockList()
    {
        return $this->blockRows(array(
            'NewCustomer',
            'NewTicket',
            'Follow-Up',
            'ComingServices',
            'NewComplaint',
            'MonthScheduler',
        ));
    }

    /**
     * Reminder portlets, in render order.
     *
     * Same deal: dashboard.php gates every portlet on an exact
     * $reminder_name match. "PaymentDefaulterCustomers1" really is the cheque
     * reminder block and "Pending Customers" really does contain a space -
     * both are quirks of the production data, not typos.
     */
    protected function reminderBlockList()
    {
        return $this->blockRows(array(
            'TodaysTeamFollowUps',
            'TodaysMyFollowUps',
            'LeadApprovalRequests',
            'TicketReport',
            'RaisedComplaints',
            'PendingServices',
            'AmcRenewal',
            'PaymentDefaulterCustomers',
            'PaymentDefaulterCustomers1',
            'Pending Customers',
            'BirthdayReminder',
        ));
    }

    protected function blockRows($names)
    {
        $rows = array();
        $i    = 1;
        foreach ($names as $name) {
            $rows[] = array(
                'd_id'          => (string) $i,
                'd_name'        => $name,
                'd_status'      => 'A',
                'assign_status' => 'Y',
            );
            $i++;
        }
        return $rows;
    }

    /**
     * Branch list. Used for the header "Change Branch" switcher, the footer
     * quick panel, and admin/branch_report.
     *
     * Production params: one=user, two=branch, three=company,
     *                    four=status, five=branch_id, six=searchStr
     */
    public function getBranchMasterDetails($p)
    {
        $status    = $this->p($p, 'four');
        $branchId  = $this->p($p, 'five');
        $searchStr = $this->p($p, 'six');

        $rows = $this->table('branches');

        if ($branchId !== NULL) {
            $rows = array_values(array_filter($rows, function ($r) use ($branchId) {
                return (string) $r['branch_id'] === (string) $branchId;
            }));
        }

        if ($status !== NULL && $status !== 'All') {
            $rows = array_values(array_filter($rows, function ($r) use ($status) {
                return $r['branch_status'] === $status;
            }));
        }

        if ($searchStr !== NULL) {
            $needle = strtolower($searchStr);
            $rows = array_values(array_filter($rows, function ($r) use ($needle) {
                return strpos(strtolower($r['branch_name'] . ' ' . $r['branch_contact']
                    . ' ' . $r['branch_contact_person']), $needle) !== FALSE;
            }));
        }

        return $rows;
    }

    // =====================================================================
    // CATALOGUE  ("01" variants return a jsArray wrapper)
    // =====================================================================
    //
    // The Java API's "01" endpoints wrap their rows in a jsArray key, and
    // callers rely on that. Leads::getProductMasterDetails() does:
    //     $r = call_v_api('getProductMasterDetails01', $p); $r = $r['jsArray'];
    //     ... array_merge($r1, $r2, $r3)
    // so a bare array() here causes "array_merge(): Argument #1 must be of
    // type array, null given". The wrapper is mandatory, not cosmetic.

    public function getProductMasterDetails01($p)
    {
        return array('jsArray' => $this->table('products'));
    }

    public function getBrandMasterDetails($p)
    {
        $out = array();
        $seen = array();
        $id = 2201;
        foreach ($this->table('products') as $product) {
            $name = isset($product['brand_name']) ? trim($product['brand_name']) : '';
            if ($name === '' || isset($seen[strtolower($name)])) continue;
            $seen[strtolower($name)] = TRUE;
            $out[] = array(
                'pdt_brnd_id' => (string) $id++,
                'pdt_brnd_name' => $name,
                'pdt_brnd_status' => 'Active'
            );
        }
        return $out;
    }

    public function setProductMasterDetails($p)
    {
        $name = trim((string) $this->p($p, 'five', ''));
        $regular = $this->p($p, 'ten', 0);
        $commercial = $this->p($p, 'eleven', 0);
        $gst = $this->p($p, 'nine', 0);
        if ($name === '' || !is_numeric($regular) || !is_numeric($commercial) || !is_numeric($gst) ||
            $regular < 0 || $commercial < 0 || $gst < 0 || $gst > 100) {
            return $this->writeFailure('Provide a name, valid prices and GST.');
        }
        $brands = array_column($this->getBrandMasterDetails($p), 'pdt_brnd_name', 'pdt_brnd_id');
        $brandId = $this->p($p, 'thirteen');
        $brand = $brands[$brandId] ?? '';
        $id = MockSeed::nextId('products', 'pm_id');
        MockSeed::upsert('products', 'pm_id', [
            'pm_id'=>$id, 'product_id'=>$id, 'pm_name'=>$name, 'product_name'=>$name,
            'pm_desc'=>$this->p($p, 'six', ''), 'pm_model_name'=>$this->p($p, 'fourteen', ''),
            'pm_regular_price'=>(string) $regular, 'pm_commercial_price'=>(string) $commercial,
            'product_price'=>(string) $regular, 'pm_status'=>'Active', 'product_status'=>'Active',
            'brand_name'=>$brand, 'pdt_brnd_name'=>$brand, 'pdt_brnd_id'=>$brandId, 'service_type'=>'Product',
            'pm_hsn_code'=>$this->p($p, 'twelve', ''), 'pm_gst'=>(string) $gst,
            'pm_warranty_period'=>$this->p($p, 'seven', ''),
            'pm_sit'=>$this->p($p, 'seventeen', ''), 'pm_noofservices'=>$this->p($p, 'eighteen', ''),
        ]);
        return [['status'=>'Success','id'=>$id]];
    }

    public function getOneTimeServiceMasterDetails01($p)
    {
        return array('jsArray' => $this->table('ots_services'));
    }

    public function setOneTimeServiceMasterDetails($p)
    {
        $name = trim((string) $this->p($p, 'six', ''));
        $regular = $this->p($p, 'ten');
        $commercial = $this->p($p, 'eleven');
        $gst = $this->p($p, 'nine', 0);
        if ($name === '' || !is_numeric($regular) || !is_numeric($commercial) || !is_numeric($gst) ||
            $regular < 0 || $commercial < 0 || $gst < 0 || $gst > 100) {
            return $this->writeFailure('Provide a name, valid prices and GST.');
        }
        $id = MockSeed::nextId('ots_services', 'ots_id');
        MockSeed::upsert('ots_services', 'ots_id', [
            'ots_id'=>$id, 'product_id'=>$id, 'ots_name'=>$name, 'product_name'=>$name, 'ots_code'=>'OTS-' . $id,
            'ots_desc'=>$this->p($p, 'seven', ''), 'ots_type'=>$this->p($p, 'eight', ''),
            'ots_price'=>(string) $regular, 'ots_regular_price'=>(string) $regular,
            'ots_commercial_price'=>(string) $commercial, 'product_price'=>(string) $regular,
            'ots_gst'=>(string) $gst, 'ots_status'=>'Active', 'product_status'=>'Active', 'service_type'=>'OTS',
        ]);
        return [['status'=>'Success','id'=>$id]];
    }

    public function getAMCDetails01($p)
    {
        return $this->getAMCDetails($p);
    }

    /**
     * The main product endpoint is also wrapped. Every current vendor caller
     * reads `jsArray`, and the report additionally reads `total_count`.
     * Returning the bare seed array left the Product Master visibly empty
     * even though the same products appeared in form drop-downs through the
     * `01` endpoint.
     */
    public function getProductMasterDetails($p)
    {
        $rows = $this->table('products');
        $status = $this->p($p, 'four');
        $mode = $this->p($p, 'five', 'Report');
        $value = $this->p($p, 'six');

        if ($status !== NULL && $status !== 'All') {
            $rows = $this->whereEquals($rows, 'pm_status', $status);
        }
        if ($mode === 'Detail' && $value !== NULL) {
            $rows = $this->whereEquals($rows, 'pm_id', $value);
        } elseif ($mode === 'Search' && $value !== NULL) {
            $needle = strtolower((string) $value);
            $rows = array_filter($rows, function ($row) use ($needle) {
                return strpos(strtolower(
                    (isset($row['pm_name']) ? $row['pm_name'] : '') . ' ' .
                    (isset($row['pm_model_name']) ? $row['pm_model_name'] : '') . ' ' .
                    (isset($row['pdt_brnd_name']) ? $row['pdt_brnd_name'] : '')
                ), $needle) !== FALSE;
            });
        }

        return $this->paged($rows, $p);
    }

    public function getOneTimeServiceMasterDetails($p)
    {
        return $this->table('ots_services');
    }

    public function getAMCDetails($p)
    {
        $rows = $this->table('amc_services');
        $mode = $this->p($p, 'five', 'Report');
        if ($mode === 'Detail') {
            $rows = $this->whereEquals($rows, 'amc_id', $this->p($p, 'six', ''));
        }
        $status = $this->p($p, 'four');
        if ($status && in_array($status, array('Active','Deactivated'), TRUE)) {
            $rows = $this->whereEquals($rows, 'amc_status', $status);
        }
        $search = strtolower((string) $this->p($p, 'six', ''));
        if ($mode !== 'Detail' && $search !== '') {
            $rows = array_filter($rows, function ($r) use ($search) {
                return strpos(strtolower($r['amc_name'] . ' ' . $r['amc_code']), $search) !== FALSE;
            });
        }
        $rows = array_map(array($this, 'amcRow'), array_values($rows));
        return $this->paged($rows, $p);
    }

    protected function amcRow($row)
    {
        $products = $this->whereEquals($this->table('products'), 'pm_id', $row['product_id']);
        $product = $products ? reset($products) : array('product_id'=>'', 'product_name'=>'');
        $row['product_name'] = $product['product_name'];
        $row['amcDetailDetails'] = $product;
        $row['amcImageList'] = array();
        $row['product_image'] = base_url('assets/images/default_user.png');
        $row['amc_price_gst'] = (string) round((float)$row['amc_price'] * (1 + (float)$row['amc_gst'] / 100), 2);
        $row['amc_corporate_price_gst'] = (string) round((float)$row['amc_corporate_price'] * (1 + (float)$row['amc_gst'] / 100), 2);
        return $row;
    }

    protected function writeFailure($message)
    {
        return array(array('status'=>'Failed', 'id'=>'', 'message'=>$message));
    }

    public function setAMCDetails($p)
    {
        return $this->saveAMC($p);
    }

    public function setModifyAMCDetails($p)
    {
        $mapped = $p;
        $keys = array('five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen');
        for ($i = 0; $i < count($keys)-1; $i++) $mapped[$keys[$i]] = $this->p($p, $keys[$i+1], '');
        return $this->saveAMC($mapped, $this->p($p, 'five', ''));
    }

    protected function saveAMC($p, $id = NULL)
    {
        require_once APPPATH . 'libraries/MockSeed.php';
        $name = trim((string)$this->p($p, 'five', ''));
        if ($name === '' || strlen($name) > 100) return $this->writeFailure('Enter an AMC name of up to 100 characters.');
        if ($id !== NULL && !$this->whereEquals($this->table('amc_services'), 'amc_id', $id)) return $this->writeFailure('This AMC plan was not found. Open AMC Services and select an existing plan.');
        foreach ($this->table('amc_services') as $existing) {
            if ((string)$existing['amc_id'] !== (string)$id && strcasecmp(trim($existing['amc_name']), $name) === 0) {
                return $this->writeFailure('An AMC with this name already exists. Open AMC Services and edit that plan, or use a different name.');
            }
        }
        $product = $this->p($p, 'thirteen', '');
        if ($product === '' || !$this->whereEquals($this->whereEquals($this->table('products'), 'pm_status', 'Active'), 'pm_id', $product)) {
            return $this->writeFailure('Select an active product. If it is missing, add it in Masters > Products, then return here.');
        }
        $duration = (string)$this->p($p,'six','');
        $visits = (string)$this->p($p,'seven','');
        if (!ctype_digit($duration) || (int)$duration < 1 || (int)$duration > 9999) return $this->writeFailure('Enter a duration in days, for example 365 for one year.');
        if (!ctype_digit($visits) || (int)$visits < 1 || (int)$visits > 999 || (int)$visits > (int)$duration) return $this->writeFailure('Enter a valid number of services between 1 and the duration in days (up to 999).');
        foreach (array('nine','ten') as $key) {
            $price = $this->p($p,$key,'0');
            if (!is_numeric($price) || $price < 0 || $price > 9999999999) return $this->writeFailure('Regular and commercial prices must be zero or a positive amount.');
        }
        $gst = $this->p($p,'eleven','0');
        if (!is_numeric($gst) || $gst < 0 || $gst > 100) return $this->writeFailure('GST must be a percentage between 0 and 100.');
        if ($id === NULL) $id = MockSeed::nextId('amc_services', 'amc_id');
        $row = array(
            'amc_id'=>(string)$id, 'product_id'=>(string)$product,
            'amc_name'=>$name,
            'amc_duration'=>$duration,
            'amc_noofservices'=>$visits, 'no_of_services'=>$visits,
            'amc_sit'=>(string)ceil((int)$duration/(int)$visits), 'amc_price'=>(string)$this->p($p,'nine','0'),
            'product_price'=>(string)$this->p($p,'nine','0'), 'amc_corporate_price'=>(string)$this->p($p,'ten','0'),
            'amc_gst'=>(string)$gst, 'amc_desc'=>$this->p($p,'twelve',''),
            'amc_status'=>'Active','product_status'=>'Active','service_type'=>'AMC'
        );
        $existing = $this->whereEquals($this->table('amc_services'), 'amc_id', $id);
        if (!$existing) {
            $row['amc_code'] = 'AMC-DEMO-'.$id;
            $row['amc_addedbyname'] = 'Demo Admin';
            $row['amc_addeddate_n'] = strtoupper(date('d-M-Y'));
        }
        MockSeed::upsert('amc_services', 'amc_id', $row);
        return array(array('status'=>'Success','amc_id'=>(string)$id,'id'=>(string)$id));
    }

    public function setDeactivateAMCDetails($p)
    {
        return $this->setAMCStatus($this->p($p, 'five', ''), 'Deactivated');
    }

    public function reactivateAMC($p)
    {
        return $this->setAMCStatus($this->p($p, 'one', ''), 'Active');
    }

    protected function setAMCStatus($id, $status)
    {
        if (!$this->whereEquals($this->table('amc_services'), 'amc_id', $id)) return 'Failed';
        MockSeed::upsert('amc_services', 'amc_id', array('amc_id'=>(string)$id, 'amc_status'=>$status, 'product_status'=>$status));
        return 'Success';
    }

    public function getClientSubscriptionDetails($p)
    {
        $rows = $this->table('amc_subscriptions');
        $customer = $this->p($p, 'four');
        if ($customer !== NULL) $rows = $this->whereEquals($rows, 'customer_id', $customer);
        return array_values($rows);
    }

    public function getClientSubscriptionServiceDetails($p)
    {
        $rows = $this->table('amc_service_visits');
        $customer = $this->p($p, 'four');
        if ($customer !== NULL) $rows = $this->whereEquals($rows, 'customer_id', $customer);
        return array_values($rows);
    }

    public function getClientServiceDetails($p)
    {
        return $this->getClientSubscriptionServiceDetails($p);
    }

    // =====================================================================
    // DASHBOARD LAYOUT PERMISSIONS
    // =====================================================================

    /**
     * dashboard.php reads $dashboard_permission['dashboardBlockList'] and
     * ['reminderBlockList'] to decide which widgets to draw. Returning the
     * full set means the demo dashboard shows everything.
     */
    public function getDashboardPermissionAssignDetails($p)
    {
        $blocks = array(
            'todays_followup', 'my_followup', 'lead_approval', 'raised_complaint',
            'amc_reminder', 'ticket_reminder', 'pending_service', 'birthday_reminder',
            'cheque_reminder', 'sale_balance', 'pending_customer', 'notification',
        );

        $dash = array();
        $rem  = array();
        $i    = 1;
        foreach ($blocks as $b) {
            $row = array(
                'block_id'     => (string) $i,
                'block_name'   => $b,
                'block_status' => 'A',
                'assign_status' => 'Y',
            );
            $dash[] = $row;
            $rem[]  = $row;
            $i++;
        }

        return array(
            'dashboardBlockList' => $dash,
            'reminderBlockList'  => $rem,
        );
    }

    // =====================================================================
    // DASHBOARD REMINDER DATA
    // =====================================================================
    //
    // Every reminder portlet in dashboard.php is gated on
    // !empty($list['jsArray']) and most of them also print
    // $list['total_count'], so each of these returns the paged wrapper the
    // Java "report" endpoints use. Filters below only implement the params
    // the dashboard actually varies; the rest are accepted and ignored.

    /**
     * Wrap rows the way the Java report endpoints do.
     * total_count is the unpaged total, which is what the portlet headers show.
     */
    protected function paged($rows, $params = array())
    {
        $rows = array_values($rows);
        $count = count($rows);
        $limit = (int)$this->p($params, 'limit', 0);
        if ($limit > 0) {
            $page = max(1, (int)$this->p($params, 'offset', 1));
            $rows = array_slice($rows, ($page-1)*$limit, $limit);
        }
        return array(
            'jsArray'     => $rows,
            'total_count' => (string) $count,
        );
    }

    protected function whereEquals($rows, $field, $value)
    {
        return array_filter($rows, function ($r) use ($field, $value) {
            return isset($r[$field]) && (string) $r[$field] === (string) $value;
        });
    }

    /**
     * Follow-ups. Feeds two portlets from one endpoint:
     *   Today's Team Follow Ups - no "four", so every row comes back
     *   Today's My Follow Ups   - "four" = signed-in user id
     */
    public function getFollowupAnalysisDetails($p)
    {
        $rows     = $this->table('followups');
        $assignTo = $this->p($p, 'four');

        if ($assignTo !== NULL) {
            $rows = $this->whereEquals($rows, 'followup_assignto', $assignTo);
        }

        $rows = array_map(function ($row) {
            $defaults = array(
                'followup_assignto_name' => ((string) $this->value($row, 'followup_assignto') === '9002') ? 'Demo Sales' : 'Demo Admin',
                'ticket_id' => '',
                'followup_status' => 'Pending',
                'ticket_added_byname' => 'Demo Admin',
                'followup_nxt_folldate_n' => $this->value($row, 'followup_date_n'),
                'followup_nxt_folltime' => '10:00 AM',
                'followup_sdate_n' => strtoupper(date('d-M-Y')),
            );
            return array_merge($defaults, $row);
        }, array_values($rows));

        return $this->paged($rows);
    }

    public function getRoiReport($p)
    {
        $leadList = array();
        foreach ($this->table('leads') as $index => $lead) {
            $leadList[] = array(
                'emp_name' => $index % 2 ? 'Demo Sales' : 'Demo Admin',
                'lead_name' => $this->value($lead, 'clm_name'),
                'lead_reference_name' => $index % 3 === 0 ? 'Google' : 'Customer Referral',
                'reference_name' => $index % 3 === 0 ? 'Google' : 'Customer Referral',
                'lead_status' => $index % 3 === 0 ? 'Approved' : 'Active',
                'lead_date' => date('Y-m-d', strtotime($this->value($lead, 'clm_sdate_n', 'now'))),
            );
        }
        $employee = array(
            array('emp_name' => 'Demo Admin', 'total_leads' => '5', 'approved_leads' => '2', 'converted_customers' => '1'),
            array('emp_name' => 'Demo Sales', 'total_leads' => '4', 'approved_leads' => '2', 'converted_customers' => '1'),
            array('emp_name' => 'Prajyot', 'total_leads' => '2', 'approved_leads' => '1', 'converted_customers' => '1'),
        );
        $references = array(
            array('reference_name' => 'Google', 'total_leads' => '5', 'approved_leads' => '3', 'converted_customers' => '2'),
            array('reference_name' => 'Customer Referral', 'total_leads' => '4', 'approved_leads' => '2', 'converted_customers' => '1'),
        );
        return array('jsArray' => array(array(
            'lead_list' => $leadList,
            'employee_roi' => $employee,
            'reference_roi' => $references,
        )));
    }

    /**
     * Leads. Dashboard asks for four="FS" (awaiting approval); the lead report
     * page passes no status and gets everything.
     */
    public function getCustomerLeadMasterReportDetails($p)
    {
        $rows   = $this->table('leads');
        $status = $this->p($p, 'four');

        if ($status !== NULL && $status !== '' && $status !== 'All') {
            if ($status === 'Active') {
                // Older cloned records use "Open" for the same live-lead
                // state that the current report calls "Active".
                $rows = array_filter($rows, function ($row) {
                    return in_array($this->value($row, 'clm_status'), array('Active', 'Open'), TRUE);
                });
            } else {
                $rows = $this->whereEquals($rows, 'clm_status', $status);
            }
        }

        return $this->paged($rows);
    }

    /**
     * Create a lead from the normal Add Lead form.
     *
     * Leads::add_lead() reads $response[0]['status'], ['id'] and ['message'].
     * It treats message === 'MOBILE_EXISTS' as a duplicate (re-renders the form
     * with an inline error), 'LEAD_CREATED' / 'LEAD_REACTIVATED' as success and
     * 'LEAD_ALREADY_EXISTS' as a soft error, then redirects to view_lead with
     * base64(id). All three must therefore be honoured exactly, otherwise the
     * guided tour would claim a save that never happened.
     *
     * Positional params (see Leads::add_lead):
     *   four  lead_name          five  lead_contact       six  lead_addrs
     *   nine  clm_productid      eleven state_id          twelve district_id
     *   thirteen area            fourteen city_id         fifteen pincode
     *   sixteen enquiry details  nineteen reference id    twenty reference name
     *   twentyone ref contact    twentytwo ref address    twentythree ref email
     *   twentysix landline       twentyseven email        twentyeight contact person
     *   thirtytwo priority       thirtythree website      thirtyfour pan
     *   thirtyfive company       thirtysix dob            thirtynine business card
     */
    public function setCustomerLeadMasterDetails($p)
    {
        require_once APPPATH . 'libraries/MockSeed.php';

        $name   = trim((string) $this->p($p, 'four', ''));
        $mobile = trim((string) $this->p($p, 'five', ''));

        if ($name === '') {
            return array(array('status' => 'Failed', 'id' => '', 'message' => 'LEAD_NAME_REQUIRED'));
        }

        // Production rejects a mobile already present on another live lead. The
        // controller shows this inline instead of as a page-level error.
        if ($mobile !== '') {
            foreach ($this->table('leads') as $existing) {
                if (isset($existing['clm_contact'])
                    && (string) $existing['clm_contact'] === $mobile
                    && strtoupper((string) $this->value($existing, 'clm_status')) !== 'DEACTIVATED') {
                    return array(array('status' => 'Failed', 'id' => $existing['clm_id'], 'message' => 'MOBILE_EXISTS'));
                }
            }
        }

        $id  = MockSeed::nextId('leads', 'clm_id');
        $row = $this->leadRow($id, $p);
        MockSeed::upsert('leads', 'clm_id', $row);

        return array(array('status' => 'Success', 'id' => (string) $id, 'message' => 'LEAD_CREATED'));
    }

    /**
     * Edit an existing lead. Same field order as the create call but shifted by
     * one because the controller sends the lead id first.
     */
    public function setModifyCustomerLeadMasterDetails($p)
    {
        require_once APPPATH . 'libraries/MockSeed.php';

        $id = (string) $this->p($p, 'four', '');
        if ($id === '' || !$this->whereEquals($this->table('leads'), 'clm_id', $id)) {
            return array(array('status' => 'Failed', 'id' => '', 'message' => 'LEAD_NOT_FOUND'));
        }

        $shifted = $p;
        $keys = array(
            'four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen',
            'fifteen','sixteen','seventeen','eighteen','nineteen','twenty','twentyone','twentytwo',
            'twentythree','twentyfour','twentyfive','twentysix','twentyseven','twentyeight','twentynine',
            'thirty','thirtyone','thirtytwo','thirtythree','thirtyfour','thirtyfive','thirtysix',
            'thirtyseven','thirtyeight','thirtynine','forty',
        );
        for ($i = 0; $i < count($keys) - 1; $i++) {
            $shifted[$keys[$i]] = $this->p($p, $keys[$i + 1], '');
        }

        MockSeed::upsert('leads', 'clm_id', $this->leadRow($id, $shifted));
        return array(array('status' => 'Success', 'id' => $id, 'message' => 'LEAD_UPDATED'));
    }

    /**
     * Lead detail for leads/view_lead. The view touches roughly thirty keys, so
     * every one is present even when the form left it blank - a missing key
     * would raise an undefined-index notice on an otherwise valid record.
     */
    public function getCustomerLeadMasterDetails($p)
    {
        $id = (string) $this->p($p, 'four', '');
        if ($id === '') {
            return array();
        }

        $rows = $this->whereEquals($this->table('leads'), 'clm_id', $id);
        if (!$rows) {
            return array();
        }

        $row = reset($rows);
        $row = $this->hydrateLead($row);
        $row['followupList'] = array_values(array_filter(
            $this->whereEquals($this->table('followups'), 'clm_id', $id),
            function ($followup) { return !empty($followup['followupList']); }
        ));
        return [$row];
    }

    /**
     * Build a full lead row from Add/Edit Lead positional params.
     */
    protected function leadRow($id, $p)
    {
        $stateId = $this->p($p, 'eleven', '');
        $distId  = $this->p($p, 'twelve', '');
        $cityId  = $this->p($p, 'fourteen', '');
        $refId   = $this->p($p, 'nineteen', '');
        $prodId  = $this->p($p, 'nine', '');

        return array(
            'clm_id'              => (string) $id,
            'clm_name'            => (string) $this->p($p, 'four', ''),
            'clm_contact'         => (string) $this->p($p, 'five', ''),
            'clm_address'         => (string) $this->p($p, 'six', ''),
            'clm_amcid'           => (string) $this->p($p, 'seven', ''),
            'clm_ots_id'          => (string) $this->p($p, 'eight', ''),
            'clm_productid'       => (string) $prodId,
            'clm_type_name'       => $prodId !== '' ? $this->lookupName('products', 'pm_id', $prodId, 'pm_name') : '',
            'clm_stateid'         => (string) $stateId,
            'clm_distid'          => (string) $distId,
            'clm_cityid'          => (string) $cityId,
            'clm_state_name'      => $stateId !== '' ? $this->lookupName('states', 'state_id', $stateId, 'state_name') : '',
            'clm_dist_name'       => $distId !== '' ? $this->lookupName('districts', 'dist_id', $distId, 'dist_name') : '',
            'clm_city_name'       => $cityId !== '' ? $this->lookupName('cities', 'city_id', $cityId, 'city_name') : '',
            'clm_area_name'       => (string) $this->p($p, 'thirteen', ''),
            'clm_pincode'         => (string) $this->p($p, 'fifteen', ''),
            'clm_description'     => (string) $this->p($p, 'sixteen', ''),
            'clm_refbyid'         => (string) $refId,
            'ref_name'            => $refId !== '' ? $this->lookupName('references', 'ref_id', $refId, 'ref_name') : '',
            'clm_refby_name'      => (string) $this->p($p, 'twenty', ''),
            'clm_refby_contact'   => (string) $this->p($p, 'twentyone', ''),
            'clm_refby_address'   => (string) $this->p($p, 'twentytwo', ''),
            'clm_refby_emailid'   => (string) $this->p($p, 'twentythree', ''),
            'clm_landline'        => (string) $this->p($p, 'twentysix', ''),
            'clm_contact_emailid' => (string) $this->p($p, 'twentyseven', ''),
            'clm_contact_person'  => (string) $this->p($p, 'twentyeight', ''),
            'clm_priority_level'  => (string) $this->p($p, 'thirtytwo', 'Medium'),
            'clm_website'         => (string) $this->p($p, 'thirtythree', ''),
            'clm_panno'           => (string) $this->p($p, 'thirtyfour', ''),
            'clm_company_name'    => (string) $this->p($p, 'thirtyfive', ''),
            'clm_dob'             => (string) $this->p($p, 'thirtysix', ''),
            'clm_img'             => (string) $this->p($p, 'thirtynine', ''),
            // The working Lead Report defaults to Active, and the real
            // controller presents Active as the live-record state.
            'clm_status'          => 'Active',
            'clm_sdate_n'         => strtoupper(date('d-M-Y')),
            'clm_addedbyname'     => 'Demo Admin',
            'clm_branchid'        => self::DEMO_BRANCH_ID,
            'clm_companyid'       => self::DEMO_COMPANY_ID,
        );
    }

    /**
     * Fill in every key leads/view_lead reads, without overwriting real values.
     */
    protected function hydrateLead($row)
    {
        $defaults = array(
            'clm_address' => '', 'clm_description' => '', 'clm_priority_level' => 'Medium',
            'clm_company_name' => '', 'clm_contact_person' => '', 'clm_contact_emailid' => '',
            'clm_landline' => '', 'clm_website' => '', 'clm_panno' => '', 'clm_dob' => '',
            'clm_pincode' => '', 'clm_state_name' => '', 'clm_dist_name' => '', 'clm_city_name' => '',
            'clm_area_name' => '', 'clm_type_name' => '', 'clm_productid' => '', 'clm_amcid' => '',
            'clm_ots_id' => '', 'clm_img' => '', 'clm_refby_name' => '', 'clm_refby_contact' => '',
            'clm_refby_emailid' => '', 'clm_refby_address' => '', 'ref_name' => '',
            'clm_addedbyname' => 'Demo Admin', 'clm_status' => 'Open',
            'future_conversion' => '', 'branch_details' => '',
        );
        foreach ($defaults as $key => $value) {
            if (!isset($row[$key])) {
                $row[$key] = $value;
            }
        }

        // The view loops these; an absent key would break the detail tabs.
        $row['actvDeactvList'] = array();
        $row['contactList']    = array();
        $row['ticketList']     = array();
        $row['transferList']   = array();

        return $row;
    }

    protected function value($row, $key, $default = '')
    {
        return isset($row[$key]) ? $row[$key] : $default;
    }

    public function getQuotationReportDetails($p)
    {
        $rows=$this->table('quotations'); $priority=$this->p($p,'four'); $status=$this->p($p,'five'); $type=$this->p($p,'six');
        if($priority && $priority!=='All') $rows=$this->whereEquals($rows,'quote_priority',$priority);
        if($status && $status!=='All') $rows=$this->whereEquals($rows,'quote_status',$status);
        if($type==='Lead') $rows=array_filter($rows,function($r){return !empty($r['clm_id']);});
        if($type==='Customer') $rows=array_filter($rows,function($r){return !empty($r['customer_id']);});
        return $this->paged($rows);
    }

    public function getQuotationMasterDetails($p)
    {
        $id = (string) $this->p($p, 'four', '');
        $rows = array_values($this->whereEquals($this->table('quotations'), 'quote_id', $id));
        if (empty($rows)) {
            $rows = array_slice($this->table('quotations'), 0, 1);
        }
        return array_map(function ($row) use ($p) {
            if (!isset($row['quote_status'])) { $row['quote_status'] = 'Active'; }
            if (!isset($row['quote_cur_ver'])) { $row['quote_cur_ver'] = '2'; }
            $row['quoDetaillist'] = $this->getQuotationDetailDetails($p);
            return $row;
        }, $rows);
    }

    public function getQuotationDetailDetails($p)
    {
        $id = (string) $this->p($p, 'four', '');
        $quotations = array_column($this->table('quotations'), null, 'quote_id');
        $q = isset($quotations[$id]) ? $quotations[$id] : (reset($quotations) ?: array());
        $industry = DemoIndustry::current();
        $planName = $industry ? $industry['plan'] : 'General Pest Management';
        $planId   = $industry ? $industry['plans'][0] : '4009';
        $terms    = $industry ? $industry['amc_terms'] : 'Four planned inspections and routine treatment.';
        $custName = !empty($q['customer_name']) ? $q['customer_name'] : (!empty($q['clm_name']) ? $q['clm_name'] : ($industry ? $industry['customer'] : 'Demo Customer'));
        $contact  = !empty($q['customer_contact']) ? $q['customer_contact'] : (!empty($q['clm_contact']) ? $q['clm_contact'] : '8356919267');
        $address  = $industry ? $industry['area'] : 'Kharghar, Navi Mumbai';
        $baseRow  = array(
            'quote_id'      => $q['quote_id'] ?? $id,
            'quote_name'    => $custName,
            'quote_contact' => $contact,
            'quote_address' => $address,
            'quote_priorty' => $q['quote_priority'] ?? 'High',
            'quote_subject' => 'Quotation for ' . $planName,
            'quote_desc'    => $terms,
            'quote_date_n'  => $q['quote_date_n'] ?? date('d-M-Y'),
        );
        $visits   = (string) ($industry ? $industry['visits'] : 4);
        return array(
            array_merge($baseRow, array(
                'quote_det_id'  => $id . '2',
                'quote_version' => '2',
                'quoVersionlist' => array(
                    array(
                        'quote_det_id'         => $id . '2',
                        'amc_id'               => $planId,
                        'ots_id'               => '',
                        'product_id'           => '',
                        'service_name'         => $planName,
                        'product_name'         => $planName,
                        'product_qty'          => '1',
                        'cust_no_services'     => $visits,
                        'product_price'        => '11500',
                        'product_gst_amt'      => '2070',
                        'desc1'                => $terms . ' (Revised quotation with updated schedule.)',
                        'product_discount'     => '0',
                        'product_discount_amt' => '0',
                        'product_final_amt'    => '13570',
                        'desc'                 => $terms . ' (Revised quotation with updated schedule.)',
                        'qty'                  => '1',
                        'rate'                 => '11500',
                        'gst'                  => '18',
                        'amount'               => '13570',
                    ),
                ),
            )),
            array_merge($baseRow, array(
                'quote_det_id'  => $id . '1',
                'quote_version' => '1',
                'quoVersionlist' => array(
                    array(
                        'quote_det_id'         => $id . '1',
                        'amc_id'               => $planId,
                        'ots_id'               => '',
                        'product_id'           => '',
                        'service_name'         => $planName,
                        'product_name'         => $planName,
                        'product_qty'          => '1',
                        'cust_no_services'     => $visits,
                        'product_price'        => '12000',
                        'product_gst_amt'      => '2160',
                        'desc1'                => $terms . ' (Initial version.)',
                        'product_discount'     => '0',
                        'product_discount_amt' => '0',
                        'product_final_amt'    => '14160',
                        'desc'                 => $terms . ' (Initial version.)',
                        'qty'                  => '1',
                        'rate'                 => '12000',
                        'gst'                  => '18',
                        'amount'               => '14160',
                    ),
                ),
            )),
        );
    }

    public function getQuotationTicketMasterDetails($p)
    {
        $id = (string) $this->p($p, 'four', '');
        $rows = array();
        foreach ($this->table('followups') as $fu) {
            if (!empty($fu['quotation_id']) && (string) $fu['quotation_id'] === $id) {
                $rows[] = $fu;
            }
        }
        return $rows;
    }

    public function getTicketTeamMembers($p)
    {
        $ticketId = (string) $this->p($p, 'four', '');
        $tickets = $this->whereEquals($this->table('tickets'), 'ticket_id', $ticketId);
        if (empty($tickets)) {
            return array();
        }
        $ticket = reset($tickets);
        $ids = isset($ticket['ticket_team_members']) && is_array($ticket['ticket_team_members'])
            ? $ticket['ticket_team_members']
            : array();
        $employees = array_column($this->table('employees'), null, 'user_id');
        $out = array();
        foreach ($ids as $eid) {
            $eid = (string) $eid;
            $name = isset($employees[$eid]['emp_name']) ? $employees[$eid]['emp_name'] : ('Employee ' . $eid);
            $out[] = array(
                'ttm_employee_id' => $eid,
                'TTM_EMPLOYEE_ID' => $eid,
                'user_id'         => $eid,
                'emp_name'        => $name,
            );
        }
        return $out;
    }

    public function downloadCustomerInvoiceDetails($p)
    {
        return $this->buildDemoInvoicePdf($p);
    }

    public function downloadCustomerInvoiceSingleDetails($p)
    {
        return $this->buildDemoInvoicePdf($p);
    }

    private function pdfEscape($text)
    {
        $clean = preg_replace('/[^\x20-\x7E]/', ' ', (string) $text);
        return str_replace(array('\\', '(', ')'), array('\\\\', '\\(', '\\)'), $clean);
    }

    private function buildDemoInvoicePdf($p)
    {
        $custId = (string) $this->p($p, 'four', '');
        $billNo = (string) $this->p($p, 'five', 'INV-DEMO-001');
        $customers = array_column($this->table('customers'), null, 'customer_id');
        $cust = isset($customers[$custId]) ? $customers[$custId] : (reset($customers) ?: array());
        $companyRows = $this->getCompanyMasterDetails(array());
        $company = !empty($companyRows[0]) ? $companyRows[0] : array();
        $industry = DemoIndustry::current();

        $companyName = !empty($company['company_name']) ? $company['company_name'] : 'MI-BTrack Demo Services Pvt. Ltd.';
        $companyAddr = !empty($company['company_address']) ? $company['company_address'] : 'Sector 10, Kharghar, Navi Mumbai 410210';
        $companyGst  = !empty($company['company_gstno']) ? $company['company_gstno'] : '27AAACM0000A1Z5';

        $custName = !empty($cust['customer_name']) ? $cust['customer_name'] : ($industry ? $industry['customer'] : 'Demo Customer');
        $custAddr = !empty($cust['customer_address']) ? $cust['customer_address'] : ($industry ? $industry['area'] : 'Navi Mumbai');
        $custPhone = !empty($cust['customer_contact']) ? $cust['customer_contact'] : '8356919267';

        $planName = $industry ? $industry['plan'] : 'General Pest Management AMC';
        $planDesc = $industry ? $industry['amc_terms'] : 'Four planned inspections and routine treatment. Structural repairs quoted separately.';
        $sub = (!empty($cust['subscriptionList'][0]) && is_array($cust['subscriptionList'][0])) ? $cust['subscriptionList'][0] : array();
        if (!empty($sub['service_name'])) { $planName = $sub['service_name']; }
        if (!empty($sub['amc_desc'])) { $planDesc = $sub['amc_desc']; }

        $baseAmt = isset($sub['base_amount']) ? (float) $sub['base_amount'] : 10000.00;
        $gstPct  = 18.0;
        $gstAmt  = round($baseAmt * ($gstPct / 100.0), 2);
        $total   = round($baseAmt + $gstAmt, 2);

        $lines = array(
            'TAX INVOICE (DEMO PREVIEW)',
            '-----------------------------------------------------------------------',
            'From: ' . $companyName,
            'Address: ' . $companyAddr,
            'GSTIN: ' . $companyGst . '   |   Invoice No: ' . $billNo . '   |   Date: ' . date('d-M-Y'),
            '-----------------------------------------------------------------------',
            'Bill To: ' . $custName,
            'Contact: ' . $custPhone,
            'Address: ' . $custAddr,
            '-----------------------------------------------------------------------',
            'Service / Package: ' . $planName,
            'Description (printed verbatim from AMC/OTS Master):',
        );
        foreach (explode("\n", wordwrap($planDesc, 74, "\n", true)) as $dline) {
            $lines[] = '  ' . $dline;
        }
        $lines = array_merge($lines, array(
            'Visits Included: ' . ($industry ? $industry['visits'] : 4) . ' scheduled visits',
            '-----------------------------------------------------------------------',
            sprintf('Base Amount:   INR %10.2f', $baseAmt),
            sprintf('GST (%2.0f%%):     INR %10.2f', $gstPct, $gstAmt),
            sprintf('Total Payable: INR %10.2f', $total),
            '-----------------------------------------------------------------------',
            'Bank Details (editable in Admin -> My Account):',
            '  Bank: Demo Bank of India | Branch: Kharghar',
            '  A/C No: 00001234567890 | IFSC: DEMO0001234 | UPI QR: Configured in My Account',
            '-----------------------------------------------------------------------',
            'Terms & Conditions (editable in Admin -> Invoice Terms and Conditions):',
            '  1. Service visits are scheduled per the agreed AMC duration.',
            '  2. Additional parts or out-of-scope repairs are billed separately.',
            '  3. Sample demo invoice generated locally (no production backend used).',
        ));

        $stream = "BT\n/F1 10 Tf\n48 770 Td\n14 TL\n";
        foreach ($lines as $idx => $line) {
            if ($idx === 0) {
                $stream .= "/F1 14 Tf\n(" . $this->pdfEscape($line) . ") Tj\n/F1 10 Tf\nT*\n";
            } else {
                $stream .= "(" . $this->pdfEscape($line) . ") Tj\nT*\n";
            }
        }
        $stream .= "ET";

        $objs = array();
        $objs[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
        $objs[2] = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
        $objs[3] = "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n";
        $objs[4] = "4 0 obj\n<< /Length " . strlen($stream) . " >>\nstream\n" . $stream . "\nendstream\nendobj\n";
        $objs[5] = "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n";

        $pdf = "%PDF-1.4\n";
        $offsets = array(0);
        foreach ($objs as $i => $obj) {
            $offsets[$i] = strlen($pdf);
            $pdf .= $obj;
        }
        $xrefPos = strlen($pdf);
        $pdf .= "xref\n0 " . (count($objs) + 1) . "\n";
        $pdf .= "0000000000 65535 f \n";
        for ($i = 1; $i <= count($objs); $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
        }
        $pdf .= "trailer\n<< /Size " . (count($objs) + 1) . " /Root 1 0 R >>\nstartxref\n" . $xrefPos . "\n%%EOF";
        return $pdf;
    }

    /**
     * Customers. Dashboard asks for four="Pending" to fill the pending
     * approvals reminder.
     */
    public function getCustomerMasterReportDetails($p)
    {
        $rows   = $this->table('customers');
        $status = $this->p($p, 'four');

        if ($status !== NULL && $status !== 'All') {
            $rows = $this->whereEquals($rows, 'customer_status', $status);
        }

        return $this->paged($rows);
    }

    /**
     * Complaints live in the ticket master under ticket_type "Complaint".
     * Dashboard passes five="Open".
     */
    public function getComplaintAnalysisDetails($p)
    {
        $rows   = $this->whereEquals($this->table('tickets'), 'ticket_type', 'Complaint');
        $status = $this->p($p, 'five');

        if ($status !== NULL && $status !== 'All') {
            $rows = $this->whereEquals($rows, 'ticket_status', $status);
        }

        return $this->paged($rows);
    }

    /**
     * Tickets. Dashboard passes five="Open" and nine="Ticket,Servicing".
     * With no type filter, complaints are excluded so this endpoint never
     * double-reports the rows the complaint reminder already shows.
     */
    public function getTicketMasterReportDetails($p)
    {
        $rows   = $this->table('tickets');
        $status = $this->p($p, 'five');
        $types  = $this->p($p, 'nine');

        $allowed = $types !== NULL
            ? array_map('trim', explode(',', $types))
            : array('Ticket', 'Servicing');

        $rows = array_filter($rows, function ($r) use ($allowed) {
            return isset($r['ticket_type']) && in_array($r['ticket_type'], $allowed, TRUE);
        });

        if ($status !== NULL && $status !== 'All') {
            $rows = $this->whereEquals($rows, 'ticket_status', $status);
        }

        return $this->paged($rows);
    }

    public function setTicketMasterDetails($p)
    {
        $type = $this->p($p, 'eight');
        if (!in_array($type, ['Ticket', 'Complaint', 'Followup'], true)) { return 'Failed'; }
        $customers = array_column($this->table('customers'), null, 'customer_id');
        $customer = $customers[$this->p($p, 'thirteen')] ?? null;
        if (!$customer && $type !== 'Followup') { return 'Failed'; }
        if ($type === 'Ticket') {
            $title = trim((string) $this->p($p, 'nine', ''));
            $priority = $this->p($p, 'eleven');
            $date = $this->p($p, 'twentyone');
            if ($title === '' || !$date || !in_array($priority, ['High', 'Medium', 'Low'], true)) { return 'Failed'; }
            $assignee = $this->p($p, 'twelve');
            $employees = array_column($this->table('employees'), null, 'user_id');
            $teamCsv = trim((string) $this->p($p, 'twentyseven', ''));
            $teamIds = $teamCsv !== '' ? array_values(array_filter(array_map('trim', explode(',', $teamCsv)))) : [];
            $teamNames = [];
            foreach ($teamIds as $tid) {
                if (isset($employees[$tid]['emp_name'])) { $teamNames[] = $employees[$tid]['emp_name']; }
            }
            require_once APPPATH . 'libraries/DemoStory.php';
            DemoStory::scheduleTicket($customer['customer_id'], [
                'ticket_title'=>html_escape($title), 'ticket_desc'=>html_escape($this->p($p, 'ten', '')),
                'ticket_priority'=>$priority, 'tkt_sdate_n'=>$date, 'ticket_time'=>$this->p($p, 'twentytwo', ''),
                'ticket_assign_to'=>$assignee, 'ticket_assign_to_name'=>$employees[$assignee]['emp_name'] ?? '',
                'ticket_team_members'=>$teamIds, 'ticket_team_member_names'=>implode(', ', $teamNames),
            ]);
            return 'Success';
        }
        if ($type === 'Complaint') {
            $title = trim((string) $this->p($p, 'nine', ''));
            if ($title === '') { return 'Failed'; }
            $id = MockSeed::nextId('tickets', 'ticket_id');
            MockSeed::upsert('tickets', 'ticket_id', [
                'ticket_id'=>$id, 'ticket_seq_id'=>'CMP-' . $id, 'ticket_title'=>html_escape($title),
                'ticket_desc'=>html_escape($this->p($p, 'ten', '')), 'ticket_status'=>'Open', 'ticket_type'=>'Complaint',
                'ticket_date_n'=>$this->p($p, 'sixteen'), 'tkt_sdate_n'=>$this->p($p, 'sixteen'), 'ticket_time'=>'',
                'customer_id'=>$customer['customer_id'], 'customer_name'=>$customer['customer_name'],
                'customer_contact'=>$customer['customer_contact'], 'customer_address'=>$customer['customer_address'],
                'ticket_added_by'=>$this->p($p, 'one'), 'ticket_added_byname'=>'Demo Admin',
                'ticket_assign_to'=>'', 'ticket_assign_to_name'=>'', 'ticket_priority'=>'',
                'clm_id'=>'', 'clm_name'=>'', 'ticketReviewList'=>[], 'ticket_detailList'=>[], 'subscriptionList'=>[],
            ]);
            return 'Success';
        }
        $feedback = trim((string) $this->p($p, 'eighteen', ''));
        $leads = array_column($this->table('leads'), null, 'clm_id');
        $lead = $leads[$this->p($p, 'fourteen')] ?? null;
        if ((!$customer && !$lead) || $feedback === '') { return 'Failed'; }

        $date = $this->p($p, 'sixteen');
        $nextDate = $this->p($p, 'nineteen', '');
        $medium = $this->p($p, 'twentythree', '');
        $id = MockSeed::nextId('followups', 'followup_id');
        MockSeed::upsert('followups', 'followup_id', [
            'followup_id'=>$id, 'clm_id'=>$lead['clm_id'] ?? '', 'clm_name'=>$lead['clm_name'] ?? '',
            'clm_contact'=>$lead['clm_contact'] ?? '', 'quotation_id'=>'',
            'customer_id'=>$customer['customer_id'] ?? '', 'customer_name'=>$customer['customer_name'] ?? '',
            'customer_contact'=>$customer['customer_contact'] ?? '', 'followup_type'=>$medium,
            'followup_date_n'=>$nextDate ?: $date, 'followup_assignto'=>$this->p($p, 'twelve'),
            'followupList'=>[[
                'followup_date_n'=>$date, 'followup_nxt_folldate_n'=>$nextDate,
                'followup_nxt_folltime'=>$this->p($p, 'twenty', ''), 'followup_addedby_name'=>'Demo Admin',
                'followup_feedback'=>html_escape($feedback), 'followup_for'=>html_escape($this->p($p, 'twentyfive', '')),
                'followup_status'=>['1'=>'No Need', '2'=>'Pending', '3'=>'Closed'][$this->p($p, 'seventeen')] ?? 'Pending',
                'followup_feedback_medium'=>html_escape($medium),
            ]],
        ]);
        return 'Success';
    }

    public function setTicketReviewDetails($p)
    {
        require_once APPPATH . 'libraries/DemoStory.php';
        if ($this->p($p, 'eleven') !== 'Closed' || !DemoStory::closeTicket($this->p($p, 'five'), $this->p($p, 'seven'), $this->p($p, 'eight'))) {
            return $this->writeFailure('The demo ticket needs to be resolved before it can be closed.');
        }
        return [['status'=>'Success']];
    }

    public function getTicketMasterDetails($p)
    {
        $id = $this->p($p, 'four');
        $rows = array_values($this->whereEquals($this->table('tickets'), 'ticket_id', $id));
        return array_map(function ($row) {
            if (!empty($row['story_owned'])) return $row;
            $industry = DemoIndustry::current();
            $plan = $industry ? $industry['plan'] : 'General Pest Management';
            $row['ticket_desc'] = $row['ticket_id'] === '9107' ? 'Service visit for ' . $plan . '.' : $plan . ' service completed.';
            $row['ticket_priority'] = 'High';
            $row['ticket_time'] = '10:00 AM';
            $row['tkt_reopened_date_n'] = '';
            $row['ticket_added_by'] = self::DEMO_USER_ID;
            $row['ticket_added_byname'] = 'Demo Admin';
            $row['user_id'] = self::DEMO_USER_ID;
            $row['customer_address'] = 'Swastik niwas, khandagale vasti, Mumbai.';
            $row['ticketReviewList'] = array();
            $row['ticket_detailList'] = array();
            $row['subscriptionList'] = array();
            if ($row['ticket_id'] === '9108') {
                $row['tkt_resolved_by'] = '9005';
                $row['tkt_resolved_date_n'] = $row['ticket_date_n'];
                $row['ticketReviewList'] = array(array(
                    'trm_name' => 'Service done',
                    'trm_desc' => $plan . ' service completed.',
                    'user_person_name' => 'Prajyot',
                    'trm_sdate_n' => $row['ticket_date_n'],
                    'trm_status' => 'Resolved',
                    'trm_img_path' => '',
                    'trm_sign_img_path' => '',
                ));
            }
            return $row;
        }, $rows);
    }

    public function getChequeReminderDetails($p)
    {
        return $this->paged($this->table('cheques'));
    }

    public function getSaleBalanceDetails($p)
    {
        $rows = array_map(function ($row) {
            $balance = (float) $this->value($row, 'cbpm_balance_amnt', 0);
            $total = (float) $this->value($row, 'cbpm_total_amnt', $balance + 1000);
            $received = (float) $this->value($row, 'cbpm_received_amnt', max(0, $total - $balance));
            return array_merge(array(
                'cbpd_product_type' => 'AMC / Service',
                'cbpm_total_amnt' => (string) $total,
                'cbpm_received_amnt' => (string) $received,
            ), $row);
        }, array_values($this->table('balances')));

        $result = $this->paged($rows, $p);
        $result['total_amount'] = (string) array_sum(array_map(function ($row) {
            return (float) $row['cbpm_total_amnt'];
        }, $rows));
        $result['received_Amount'] = (string) array_sum(array_map(function ($row) {
            return (float) $row['cbpm_received_amnt'];
        }, $rows));
        $result['balanced_Amount'] = (string) array_sum(array_map(function ($row) {
            return (float) $row['cbpm_balance_amnt'];
        }, $rows));
        return $result;
    }

    public function getCollectionDetails($p)
    {
        // The demo does not simulate posted receipts, but this endpoint must
        // preserve the production response envelope used by Daily Analysis.
        return array('jsArray' => array(), 'total_count' => '0', 'total_amount' => '0');
    }

    public function getAMCReminderDetails($p)
    {
        $rows = $this->table('amc_subscriptions');
        $rows = array_filter($rows, function ($row) {
            return in_array($row['cust_subs_status'], array('Due Today', 'Due Soon', 'Expired'), true);
        });
        usort($rows, function ($left, $right) {
            return strtotime($right['cust_subs_enddate']) <=> strtotime($left['cust_subs_enddate']);
        });
        return $this->paged($rows, $p);
    }

    /** Rows used by the three-table Service Analysis report. */
    public function getServiceAnalysisDetails($p)
    {
        $rows = array_filter($this->table('tickets'), function ($row) {
            return isset($row['ticket_type']) && $row['ticket_type'] === 'Servicing';
        });
        $rows = array_map(function ($row) {
            $row['clm_id'] = isset($row['clm_id']) ? $row['clm_id'] : '';
            $row['ticket_assign_to'] = isset($row['ticket_assign_to'])
                ? $row['ticket_assign_to'] : 'Demo Technician';
            return $row;
        }, $rows);
        return $this->paged($rows, $p);
    }

    public function getServicePendingAnalysisDetails($p)
    {
        $rows = $this->table('amc_service_visits');
        $wanted = $this->p($p, 'eleven');
        if ($wanted === 'Completed') {
            $rows = $this->whereEquals($rows, 'cust_serv_status', 'Completed');
        } elseif ($this->p($p, 'ten') !== NULL) {
            $rows = array_filter($rows, function ($row) {
                return !isset($row['cust_serv_status']) || $row['cust_serv_status'] !== 'Completed';
            });
        }
        return $this->paged($rows, $p);
    }

    /**
     * Dashboard::getBirthdayReminder() re-maps these rows and keeps only the
     * ones that already carry a birthday_type, so the seed supplies it.
     */
    public function getBirthdayReminderReport($p)
    {
        return $this->paged($this->table('birthdays'));
    }

    /**
     * Scrolling notification banner. The controller returns
     * $response['jsArray'], so the wrapper is required here too.
     */
    public function getNotificationDetails($p)
    {
        return $this->paged($this->table('notifications'));
    }

    /**
     * WhatsApp credit badge. Returned as-is and iterated directly by the
     * view, so this is a bare list of rows, not a paged wrapper.
     */
    public function getWhatsAppCount($p)
    {
        return array(
            array('user_wp_credit_count' => '1240'),
        );
    }

    // =====================================================================
    // SHARED LOOKUPS AND ORGANISATION
    // =====================================================================

    public function getPermissionMasterDetails($p)
    {
        return $this->filterLookup($this->table('permissions'), 'permission_id', $this->p($p, 'six'), 'permission_status', $this->p($p, 'four'));
    }

    public function getDepartmentMasterDetails($p)
    {
        return $this->filterLookup($this->table('departments'), 'dept_id', $this->p($p, 'six'), 'dept_status', $this->p($p, 'four'));
    }

    public function getSubdepartmentDetails($p)
    {
        return $this->filterLookup($this->table('subdepartments'), 'sub_dept_id', $this->p($p, 'six'), 'sub_dept_status', $this->p($p, 'four'));
    }

    public function getSubdepartmentDeptIdDetails($p)
    {
        $rows = $this->table('subdepartments');
        $deptId = $this->p($p, 'four');
        if ($deptId !== NULL) {
            $rows = $this->whereEquals($rows, 'sub_dept_deptid', $deptId);
        }
        return array_values($rows);
    }

    public function getEducationDetails($p)
    {
        return $this->filterLookup($this->table('education'), 'edu_id', $this->p($p, 'six'), 'edu_status', $this->p($p, 'four'));
    }

    public function getReferenceByDetails($p)
    {
        $rows = $this->filterLookup($this->table('references'), 'ref_id', $this->p($p, 'five'), 'ref_status', $this->p($p, 'four'));
        return $this->paged($rows);
    }

    public function getStateDetails($p)
    {
        return $this->filterLookup($this->table('states'), 'state_id', $this->p($p, 'six'), 'state_status', $this->p($p, 'four'));
    }

    public function getDistrictStateIdDetails($p)
    {
        $rows = $this->table('districts');
        $stateId = $this->p($p, 'four');
        if ($stateId !== NULL) {
            $rows = $this->whereEquals($rows, 'state_id', $stateId);
        }
        return array_values($rows);
    }

    public function getCityDistrictIdDetails($p)
    {
        $rows = $this->table('cities');
        $stateId = $this->p($p, 'four');
        $distId = $this->p($p, 'five');
        if ($stateId !== NULL) {
            $rows = $this->whereEquals($rows, 'state_id', $stateId);
        }
        if ($distId !== NULL) {
            $rows = $this->whereEquals($rows, 'dist_id', $distId);
        }
        return $this->paged($rows);
    }

    public function getAreaDetails($p)
    {
        return $this->filterLookup($this->table('areas'), 'area_id', $this->p($p, 'five'), 'area_status', $this->p($p, 'four'));
    }

    public function getAreaCityIdDetails($p)
    {
        $rows = $this->table('areas');
        $cityId = $this->p($p, 'six');
        if ($cityId !== NULL) {
            $rows = $this->whereEquals($rows, 'city_id', $cityId);
        }
        return $this->paged($rows);
    }

    public function getCustomerMasterReportDetails01($p)
    {
        return $this->getCustomerMasterReportDetails($p);
    }

    public function setCustomerMasterDetails($p)
    {
        if ($this->p($p, 'thirty') !== 'AMC') { return $this->writeFailure('This demo supports saving AMC customers.'); }
        $selected = explode(',', (string) $this->p($p, 'thirtyone'));
        $plans = array_column($this->table('amc_services'), null, 'amc_id');
        $name = trim((string) $this->p($p, 'five', $this->p($p, 'six', '')));
        if ($name === '' || count($selected) !== 1 || !isset($plans[$selected[0]])) {
            return $this->writeFailure('Enter the customer name and select one AMC.');
        }
        $plan = $plans[$selected[0]];
        $start = strtotime((string) $this->p($p, 'fourtythree', 'today'));
        if ($start === false) { return $this->writeFailure('Choose a valid start date.'); }
        $dates = explode(',', (string) $this->p($p, 'thirtysix', ''));
        $visitDates = [];
        for ($i = 0; $i < (int) $plan['no_of_services']; $i++) {
            $date = empty($dates[$i]) ? strtotime('+' . ($i * (int) $plan['amc_sit']) . ' days', $start) : strtotime($dates[$i]);
            if ($date === false) { return $this->writeFailure('Choose valid service dates.'); }
            $visitDates[] = strtoupper(date('d-M-Y', $date));
        }
        $base = (float) $plan[$this->p($p, 'twentyeight') === 'Commercial' ? 'amc_corporate_price' : 'amc_price'];
        $gstType = $this->p($p, 'thirtynine', 'Without GST');
        $tax = $gstType === 'With GST' ? round($base * (float) $plan['amc_gst'] / 100, 2) : 0;
        $total = $base + $tax;
        $paid = (float) $this->p($p, 'fourty', 0);
        if ($paid < 0 || $paid > $total) { return $this->writeFailure('Enter a payment between zero and the invoice total.'); }
        $id = MockSeed::nextId('customers', 'customer_id');
        $subId = MockSeed::nextId('amc_subscriptions', 'cust_subs_id');
        $billId = MockSeed::nextId('balances', 'cbpm_id');
        $today = strtoupper(date('d-M-Y'));
        $contact = (string) $this->p($p, 'seven', '');
        MockSeed::upsert('customers', 'customer_id', [
            'customer_id'=>$id, 'customer_name'=>$name, 'customer_contact'=>$contact,
            'customer_contact_email'=>$this->p($p, 'fourtyfive', ''), 'customer_address'=>$this->p($p, 'twelve', ''),
            'cust_company_name'=>$this->p($p, 'six', $name), 'customer_status'=>'Active', 'cust_sdate_n'=>$today,
            'customer_branchid'=>self::DEMO_BRANCH_ID, 'customer_companyid'=>self::DEMO_COMPANY_ID,
        ]);
        $startDay = strtoupper(date('d-M-Y', $start));
        $endDay = strtoupper(date('d-M-Y', strtotime('+' . (int) $plan['amc_duration'] . ' days', $start)));
        MockSeed::upsert('amc_subscriptions', 'cust_subs_id', [
            'cust_subs_id'=>$subId, 'customer_id'=>$id, 'customer_name'=>$name, 'customer_contact'=>$contact,
            'amc_id'=>$plan['amc_id'], 'amc_name'=>$plan['amc_name'], 'amc_desc'=>$plan['amc_desc'],
            'cust_subs_startdate'=>$startDay, 'cust_subs_startdate_n'=>$startDay, 'cust_subs_enddate'=>$endDay, 'cust_subs_enddate_n'=>$endDay,
            'cust_subs_status'=>'Active', 'payment_status'=>$paid >= $total ? 'Paid' : 'Pending',
            'services_completed'=>'0', 'services_total'=>$plan['no_of_services'], 'contract_value'=>(string) $base,
            'cust_subs_cbpmid'=>$billId,
        ]);
        foreach ($visitDates as $day) {
            MockSeed::upsert('amc_service_visits', 'cust_serv_id', [
                'cust_serv_id'=>MockSeed::nextId('amc_service_visits','cust_serv_id'), 'cust_subs_id'=>$subId,
                'customer_id'=>$id, 'customer_name'=>$name, 'customer_contact'=>$contact, 'cust_serv_type_name'=>$plan['amc_name'],
                'cust_serv_date_n'=>$day, 'cust_serv_sdate_n'=>$day, 'cust_subs_startdate_n'=>$startDay, 'cust_subs_enddate_n'=>$endDay,
                'cust_serv_status'=>strtotime($day) <= strtotime($today) ? 'Pending' : 'Upcoming',
                'cust_serv_done_status'=>'Open', 'cust_serv_type'=>'AMC Service', 'ticket_id'=>'',
            ]);
        }
        MockSeed::upsert('balances', 'cbpm_id', [
            'cbpm_id'=>$billId, 'cbpm_custid'=>$id, 'customer_name'=>$name, 'customer_contact'=>$contact,
            'cbpm_billno'=>'INV-DEMO-' . $billId, 'cbpm_sdate_n'=>$today, 'cbpm_next_date_n'=>$today,
            'cbpm_amount_nogst'=>(string) $base, 'gstAmount'=>(string) $tax, 'cbpm_total_amnt'=>(string) $total,
            'cbpm_gsttype'=>$gstType, 'cbpm_received_amnt'=>(string) $paid,
            'cbpm_balance_amnt'=>(string) ($total - $paid), 'cbpm_pay_next_amount'=>(string) ($total - $paid),
            'paymentHistoryList'=>[],
        ]);
        return [['status'=>'Success','id'=>$id]];
    }

    public function getCustomerMasterDetails($p)
    {
        $rows = $this->table('customers');
        $id = $this->p($p, 'four');
        if ($id !== NULL) {
            $rows = $this->whereEquals($rows, 'customer_id', $id);
            $rows = array_map(function ($row) use ($id) {
                // The customer detail view reads the legacy cust_status name.
                // Seed rows use customer_status; without this alias, an active
                // demo customer loses Add Follow-up and Make Payment actions.
                if (!isset($row['cust_status']) && isset($row['customer_status'])) {
                    $row['cust_status'] = $row['customer_status'];
                }
                $bills = $this->whereEquals($this->table('balances'), 'cbpm_custid', $id);
                $row['billPaymentList'] = array_map(function ($bill) {
                    $amount = isset($bill['cbpm_balance_amnt']) ? (float) $bill['cbpm_balance_amnt'] : 0;
                    $bill['cbpm_amount_nogst'] = isset($bill['cbpm_amount_nogst']) ? $bill['cbpm_amount_nogst'] : (string) ($amount + 1000);
                    $bill['cbpm_total_amnt'] = isset($bill['cbpm_total_amnt']) ? $bill['cbpm_total_amnt'] : $bill['cbpm_amount_nogst'];
                    $bill['cbpm_received_amnt'] = isset($bill['cbpm_received_amnt']) ? $bill['cbpm_received_amnt'] : '1000';
                    $bill['cbpm_adjustmentamnt'] = isset($bill['cbpm_adjustmentamnt']) ? $bill['cbpm_adjustmentamnt'] : '0';
                    $bill['cbpm_gsttype'] = isset($bill['cbpm_gsttype']) ? $bill['cbpm_gsttype'] : 'With GST';
                    $bill['gstAmount'] = isset($bill['gstAmount']) ? $bill['gstAmount'] : '0';
                    $bill['paymentHistoryList'] = isset($bill['paymentHistoryList']) ? $bill['paymentHistoryList'] : array();
                    // A few legacy views still read the database column using
                    // its original uppercase alias.
                    $bill['CBPM_ID'] = isset($bill['CBPM_ID']) ? $bill['CBPM_ID'] : (isset($bill['cbpm_id']) ? $bill['cbpm_id'] : '');
                    return $bill;
                }, array_values($bills));
                $subscriptions = $this->whereEquals($this->table('amc_subscriptions'), 'customer_id', $id);
                $row['subscriptionList'] = array_map(function ($subscription) use ($id, $bills) {
                    $subscription['cust_subs_custid'] = isset($subscription['cust_subs_custid']) ? $subscription['cust_subs_custid'] : $id;
                    $subscription['cust_subs_type_name'] = isset($subscription['cust_subs_type_name'])
                        ? $subscription['cust_subs_type_name']
                        : (isset($subscription['amc_name']) ? $subscription['amc_name'] : 'AMC');
                    $firstBill = reset($bills);
                    $subscription['cust_subs_cbpmid'] = isset($subscription['cust_subs_cbpmid'])
                        ? $subscription['cust_subs_cbpmid']
                        : (is_array($firstBill) && isset($firstBill['cbpm_id']) ? $firstBill['cbpm_id'] : '');
                    return $subscription;
                }, array_values($subscriptions));
                // The detail view expects each service visit inside its AMC,
                // not a flat visit row. Keep the tour's Schedule/Cancel controls
                // visible for the seeded customer.
                $visits = array_values($this->whereEquals($this->table('amc_service_visits'), 'customer_id', $id));
                $row['subscriptionServiceList'] = array_map(function ($subscription) use ($visits) {
                    $subscription['cust_subs_type_name'] = $subscription['amc_name'];
                    $subscription['cust_subs_type'] = 'AMC';
                    $subscription['cust_subs_price'] = $subscription['contract_value'];
                    $subscription['cust_subs_noofserv_done'] = $subscription['services_completed'];
                    $subscription['cust_subs_noofserv'] = $subscription['services_total'];
                    $subscription['cust_subs_noofserv_remining'] = (string) max(0, (int) $subscription['services_total'] - (int) $subscription['services_completed']);
                    $subscription['serviceList'] = array_values(array_filter($visits, function ($visit) use ($subscription) {
                        return $visit['cust_subs_id'] === $subscription['cust_subs_id'];
                    }));
                    return $subscription;
                }, array_values($subscriptions));
                $tickets = $this->whereEquals($this->table('tickets'), 'customer_id', $id);
                $row['ticketList'] = array_values(array_filter($tickets, function ($ticket) { return $ticket['ticket_type'] !== 'Complaint'; }));
                $row['followupList'] = array_values(array_filter(
                    $this->whereEquals($this->table('followups'), 'customer_id', $id),
                    function ($followup) { return !empty($followup['followupList']); }
                ));
                $row['complaintList'] = array_values($this->whereEquals($tickets, 'ticket_type', 'Complaint'));
                $row['expireSubsList'] = array();
                $row['installments'] = array();
                $row['actvDeactvList'] = array();
                return $row;
            }, array_values($rows));
        }
        return array_values($rows);
    }

    public function getCompanyMasterDetails($p)
    {
        return array(array(
            'company_id' => self::DEMO_COMPANY_ID,
            'company_name' => 'Demo Systems Pvt Ltd',
            'company_status' => 'Active',
            'company_branchid' => self::DEMO_BRANCH_ID,
        ));
    }

    public function getEmployeeReportDetails($p)
    {
        $rows = $this->table('employees');
        $empId = $this->p($p, 'four');
        $status = $this->p($p, 'five');
        $search = $this->p($p, 'six');
        $permission = $this->p($p, 'seven');
        $department = $this->p($p, 'eight');
        $subDepartment = $this->p($p, 'ten', $this->p($p, 'nine'));

        if ($empId !== NULL) $rows = $this->whereEquals($rows, 'emp_id', $empId);
        if ($status !== NULL && $status !== 'All') $rows = $this->whereEquals($rows, 'emp_status', $status);
        if ($permission !== NULL) $rows = $this->whereEquals($rows, 'emp_permissionid', $permission);
        if ($department !== NULL) $rows = $this->whereEquals($rows, 'emp_departmentid', $department);
        if ($subDepartment !== NULL) $rows = $this->whereEquals($rows, 'emp_subdepartmentid', $subDepartment);
        if ($search !== NULL) {
            $needle = strtolower($search);
            $rows = array_filter($rows, function ($row) use ($needle) {
                return strpos(strtolower($row['emp_name'] . ' ' . $row['emp_mob1'] . ' ' . $row['user_name']), $needle) !== FALSE;
            });
        }
        return $this->paged($rows);
    }

    public function getEmployeeDetails($p)
    {
        $result = $this->getEmployeeReportDetails($p);
        return array_map(function ($row) {
            // Synthetic credentials only; never expose real employee passwords.
            $row['user_pswd'] = 'demo123';
            // No identity documents are bundled with synthetic demo employees.
            $row['emp_image_path'] = isset($row['emp_image_path']) ? $row['emp_image_path'] : '';
            if (empty($row['empKycList'])) {
                $row['empKycList'] = array(array(
                    'emp_kyc_photo1' => '', 'emp_kyc_type1' => '',
                    'emp_addrs_prf_img' => '', 'emp_addrs_prf_type' => '',
                ));
            }
            return $row;
        }, $result['jsArray']);
    }

    public function getEmployeeAttendanceDetails01($p)
    {
        $rows = $this->table('attendance');
        $empId = $this->p($p, 'four');
        if ($empId !== NULL && $empId !== '') {
            // The report dropdown submits user_id; attendance stores emp_id.
            foreach ($this->table('employees') as $employee) {
                if ((string)$employee['user_id'] === (string)$empId) {
                    $empId = $employee['emp_id'];
                    break;
                }
            }
            $rows = $this->whereEquals($rows, 'emp_id', $empId);
        }
        return array(
            'present_count' => count($rows),
            'absent_count' => 0,
            'jsArray' => array_values($rows),
            'total_count' => count($rows),
        );
    }

    public function getInvSupplierReportDetails($p)
    {
        $rows=$this->table('suppliers');
        $status=$this->p($p,'four'); $id=$this->p($p,'five'); $search=strtolower((string)$this->p($p,'six',''));
        if($status && $status!=='All') $rows=$this->whereEquals($rows,'supp_status',$status);
        if($id!==NULL) $rows=array_filter($rows,function($r)use($id){return (string)$r['supp_id']===(string)$id || (string)$r['supp_det_id']===(string)$id;});
        if($search!=='') $rows=array_filter($rows,function($r)use($search){return strpos(strtolower($r['supp_name'].' '.$r['supp_det_contact'].' '.$r['supp_det_mob1']),$search)!==FALSE;});
        return $this->paged($rows);
    }

    public function getInvSupplierMasterDetails($p)
    {
        $r=$this->getInvSupplierReportDetails($p); return $r['jsArray'];
    }

    public function getInvItemMasterReportDetails($p)
    {
        $rows=$this->table('inventory_items'); $search=strtolower((string)$this->p($p,'five','')); $status=$this->p($p,'six');
        if($status && $status!=='All') $rows=$this->whereEquals($rows,'item_status',$status);
        if($search!=='') $rows=array_filter($rows,function($r)use($search){return strpos(strtolower($r['item_name'].' '.$r['item_code'].' '.$r['inv_brand_name']),$search)!==FALSE;});
        usort($rows, function ($left, $right) { return (int) $right['item_id'] <=> (int) $left['item_id']; });
        return $this->paged($rows, $p);
    }

    public function getInvItemMasterDetails($p)
    {
        return array_values($this->whereEquals($this->table('inventory_items'), 'item_id', $this->p($p, 'four')));
    }

    public function getDirectReporting($p)
    {
        return array_values($this->table('employees'));
    }

    public function getInvItemUnitReportDetails($p)
    {
        return $this->paged(array(
            array('inv_unit_id' => 'Nos', 'inv_unit_name' => 'Pieces', 'inv_unit_status' => 'Active'),
        ), $p);
    }

    public function setInvItemMasterDetails($p)
    {
        $code = trim((string) $this->p($p, 'twenty'));
        foreach ($this->table('inventory_items') as $item) {
            if (strcasecmp($item['item_code'], $code) === 0) { return 'Duplicate'; }
        }
        $supplierDetails = explode(',', (string) $this->p($p, 'twentyfive'));
        $suppliers = array_filter($this->table('suppliers'), function ($supplier) use ($supplierDetails) {
            return in_array($supplier['supp_det_id'], $supplierDetails, true);
        });
        if (!$suppliers || $this->p($p, 'eighteen') !== 'Nos' || $code === '') { return 'Failed'; }
        $supplier = reset($suppliers);
        MockSeed::upsert('inventory_items', 'item_id', array(
            'item_id' => (string) MockSeed::nextId('inventory_items', 'item_id'),
            'item_name' => $this->p($p, 'five'), 'item_desc' => $this->p($p, 'six'),
            'item_price' => $this->p($p, 'seven'), 'item_price2' => $this->p($p, 'eight'),
            'item_bufferline' => $this->p($p, 'nine') ?: '0', 'item_gst' => $this->p($p, 'fifteen') ?: '0',
            'item_no' => $this->p($p, 'sixteen'), 'item_qty' => $this->p($p, 'seventeen') ?: '0',
            'item_unitid' => 'Nos', 'item_pack' => $this->p($p, 'twentyfour'),
            'item_code' => $code, 'item_status' => 'Active', 'inv_brand_name' => '',
            'supp_id' => $supplier['supp_id'], 'supp_det_id' => $supplier['supp_det_id'],
        ));
        return 'Success';
    }

    public function checkEmployeeMobile($p)
    {
        $mobile = $this->p($p, 'one', '');
        foreach ($this->table('employees') as $employee) {
            if ((string) $employee['emp_mob1'] === (string) $mobile) return 'MOBILE_EXISTS';
        }
        return 'AVAILABLE';
    }

    public function setEmployeeDetails($p)
    {
        $mobile = $this->p($p, 'six', '');
        foreach ($this->table('employees') as $employee) {
            if ((string) $employee['emp_mob1'] === (string) $mobile) return 'MOBILE_EXISTS';
        }

        $permissionId = $this->p($p, 'fourtytwo', '6');
        $departmentId = $this->p($p, 'fourtythree', '203');
        $subDepartmentId = $this->p($p, 'fourtyfour', '');
        $id = MockSeed::nextId('employees', 'emp_id');
        $name = $this->p($p, 'five', 'Demo Employee');

        MockSeed::upsert('employees', 'emp_id', array(
            'emp_id' => $id,
            'user_id' => (string) (9000 + (int) $id),
            'user_name' => 'employee' . $id,
            'emp_name' => $name,
            'user_person_name' => $name,
            'emp_mob1' => $mobile,
            'emp_mob2' => $this->p($p, 'seven', ''),
            'emp_emailid' => $this->p($p, 'eight', ''),
            'emp_permissionid' => $permissionId,
            'permission_name' => $this->lookupName('permissions', 'permission_id', $permissionId, 'permission_name'),
            'emp_departmentid' => $departmentId,
            'dept_name' => $this->lookupName('departments', 'dept_id', $departmentId, 'dept_name'),
            'emp_subdepartmentid' => $subDepartmentId,
            'sub_dept_name' => $this->lookupName('subdepartments', 'sub_dept_id', $subDepartmentId, 'sub_dept_name'),
            'emp_rpt_to' => $this->p($p, 'fourtysix', '5001'),
            'emp_rpt_name' => 'Demo Admin',
            'emp_status' => 'Active',
            'emp_location_tracking' => $this->p($p, 'fiftyfive', 'No'),
            'emp_branchid' => self::DEMO_BRANCH_ID,
            'emp_companyid' => self::DEMO_COMPANY_ID,
        ));
        return 'Success';
    }

    public function getIntegrationDetails($p)
    {
        return array(array(
            'integration_id' => '1',
            'integration_key' => 'INDIAMART',
            'integration_name' => 'IndiaMART',
            'integration_status' => 'Configured',
            'api_key' => 'DEMO-ONLY',
        ));
    }

    public function status($p)
    {
        return array(
            'status' => 'CONNECTED',
            'page_name' => 'MI-BTrack Demo Page',
            'forms_count' => 2,
            'last_sync' => date('d-M-Y H:i'),
        );
    }

    protected function filterLookup($rows, $idField, $id, $statusField, $status)
    {
        if ($id !== NULL) $rows = $this->whereEquals($rows, $idField, $id);
        if ($status !== NULL && $status !== 'All') $rows = $this->whereEquals($rows, $statusField, $status);
        return array_values($rows);
    }

    protected function lookupName($table, $idField, $id, $nameField)
    {
        foreach ($this->table($table) as $row) {
            if (isset($row[$idField]) && (string) $row[$idField] === (string) $id) {
                return isset($row[$nameField]) ? $row[$nameField] : '';
            }
        }
        return '';
    }

    // =========================================================================
    // Lead Pipeline Mock API (for ported D:\Internship\html pipeline screens)
    // =========================================================================

    private function pipelineKey()
    {
        return isset($_SESSION['demo_industry']) && $_SESSION['demo_industry'] !== ''
            ? (string) $_SESSION['demo_industry']
            : 'default';
    }

    private function pipelineDefaultStages($industryKey)
    {
        if ($industryKey === 'pest') {
            return array(
                array('id' => 'stg_site_survey',       'name' => 'Site Survey',       'description' => 'Initial bungalow, warehouse, or factory inspection pending or scheduled', 'color' => '#0073e6', 'probability' => 20,  'category' => 'open', 'status' => 'Active'),
                array('id' => 'stg_inspection_report', 'name' => 'Inspection Report', 'description' => 'Pest findings report prepared (rodent, cockroach, mosquito, termite)',     'color' => '#7c3aed', 'probability' => 45,  'category' => 'open', 'status' => 'Active'),
                array('id' => 'stg_quotation_sent',    'name' => 'Quotation Sent',    'description' => 'AMC or one-time treatment quotation shared with the prospect',            'color' => '#d91480', 'probability' => 70,  'category' => 'open', 'status' => 'Active'),
                array('id' => 'stg_won',               'name' => 'Approval (Won)',    'description' => 'Quotation approved and converted to a customer',                          'color' => '#10b981', 'probability' => 100, 'category' => 'won',  'status' => 'Active'),
                array('id' => 'stg_lost',              'name' => 'Closed Lost',       'description' => 'Opportunity closed without conversion',                                   'color' => '#ef4444', 'probability' => 0,   'category' => 'lost', 'status' => 'Active'),
                array('id' => 'stg_junk',              'name' => 'Dropped / Junk',    'description' => 'Duplicate or irrelevant enquiry',                                         'color' => '#64748b', 'probability' => 0,   'category' => 'junk', 'status' => 'Active'),
            );
        }
        return array(
            array('id' => 'stg_new_lead',      'name' => 'New Lead',        'description' => 'A new enquiry captured in the CRM',                    'color' => '#0073e6', 'probability' => 10,  'category' => 'open', 'status' => 'Active'),
            array('id' => 'stg_contacted',     'name' => 'Contacted',       'description' => 'Initial contact has been made',                        'color' => '#00a389', 'probability' => 25,  'category' => 'open', 'status' => 'Active'),
            array('id' => 'stg_site_survey',   'name' => 'Site Survey',     'description' => 'Site visit or technical assessment planned',           'color' => '#7c3aed', 'probability' => 45,  'category' => 'open', 'status' => 'Active'),
            array('id' => 'stg_proposal_sent', 'name' => 'Quotation Sent',  'description' => 'Quotation or proposal shared with the prospect',       'color' => '#d91480', 'probability' => 70,  'category' => 'open', 'status' => 'Active'),
            array('id' => 'stg_won',           'name' => 'Converted (Won)', 'description' => 'Lead converted into a customer',                       'color' => '#10b981', 'probability' => 100, 'category' => 'won',  'status' => 'Active'),
            array('id' => 'stg_lost',          'name' => 'Closed Lost',     'description' => 'The opportunity will not proceed',                     'color' => '#ef4444', 'probability' => 0,   'category' => 'lost', 'status' => 'Active'),
            array('id' => 'stg_junk',          'name' => 'Dropped / Junk',  'description' => 'Invalid, irrelevant, duplicate or unusable lead',      'color' => '#64748b', 'probability' => 0,   'category' => 'junk', 'status' => 'Active'),
        );
    }

    private function pipelineReasons()
    {
        return array(
            'lost' => array(
                'PRICE_TOO_HIGH'        => 'Price too high',
                'COMPETITOR_SELECTED'   => 'Competitor selected',
                'NOT_INTERESTED'        => 'Customer not interested',
                'NO_RESPONSE'           => 'No response',
                'REQUIREMENT_CANCELLED' => 'Requirement cancelled',
                'DUPLICATE'             => 'Duplicate lead',
                'OTHER'                 => 'Other',
            ),
            'junk' => array(
                'DUPLICATE'       => 'Duplicate lead',
                'INVALID_CONTACT' => 'Invalid / unreachable contact',
                'IRRELEVANT'      => 'Irrelevant enquiry',
                'SPAM'            => 'Spam / test entry',
                'OTHER'           => 'Other',
            ),
        );
    }

    private function &pipelineState()
    {
        $key = $this->pipelineKey();
        if (!isset($_SESSION['demo_pipeline'])) {
            $_SESSION['demo_pipeline'] = array();
        }
        if (!isset($_SESSION['demo_pipeline'][$key])) {
            $stages = $this->pipelineDefaultStages($key);
            $leads = $this->table('leads');
            $assignments = array();
            $history = array();
            $today = date('Y-m-d');
            if ($key === 'pest') {
                $stageCycle = array(
                    '7008' => array('stage_id' => 'stg_site_survey',       'priority' => 'High',   'source' => 'GOOGLE',       'company' => 'Maple Court Society (Bungalow - Rodent)'),
                    '7007' => array('stage_id' => 'stg_site_survey',       'priority' => 'High',   'source' => 'INDIAMART',    'company' => 'Spice Garden Restaurant (Cockroach)'),
                    '7004' => array('stage_id' => 'stg_inspection_report', 'priority' => 'High',   'source' => 'META',         'company' => 'Metro Warehouse (Mosquito & Pest)'),
                    '7003' => array('stage_id' => 'stg_inspection_report', 'priority' => 'Medium', 'source' => 'MANUAL',       'company' => 'Sunrise Factory (Site Survey Report)'),
                    '7002' => array('stage_id' => 'stg_quotation_sent',    'priority' => 'High',   'source' => 'WHATSAPP_ADS', 'company' => 'Urban Interiors (Herbal Gel AMC)'),
                    '7001' => array('stage_id' => 'stg_quotation_sent',    'priority' => 'Medium', 'source' => 'TRADEINDIA',   'company' => 'NextGen Software (Annual Pest AMC)'),
                    '7005' => array('stage_id' => 'stg_won',               'priority' => 'Medium', 'source' => 'GOOGLE',       'company' => 'Crystal Waters Residency'),
                    '7006' => array('stage_id' => 'stg_lost',              'priority' => 'Low',    'source' => 'INDIAMART',    'company' => 'Pinnacle Realty', 'reason_code' => 'PRICE_TOO_HIGH'),
                );
            } else {
                $stageCycle = array(
                    '7008' => array('stage_id' => 'stg_new_lead',      'priority' => 'High',   'source' => 'GOOGLE'),
                    '7007' => array('stage_id' => 'stg_contacted',     'priority' => 'High',   'source' => 'INDIAMART'),
                    '7004' => array('stage_id' => 'stg_site_survey',   'priority' => 'High',   'source' => 'META'),
                    '7003' => array('stage_id' => 'stg_proposal_sent', 'priority' => 'Medium', 'source' => 'MANUAL'),
                    '7002' => array('stage_id' => 'stg_proposal_sent', 'priority' => 'High',   'source' => 'WHATSAPP_ADS'),
                    '7001' => array('stage_id' => 'stg_contacted',     'priority' => 'Medium', 'source' => 'TRADEINDIA'),
                    '7005' => array('stage_id' => 'stg_won',           'priority' => 'Medium', 'source' => 'GOOGLE'),
                    '7006' => array('stage_id' => 'stg_lost',          'priority' => 'Low',    'source' => 'INDIAMART', 'reason_code' => 'PRICE_TOO_HIGH'),
                );
            }
            $defaultOpen = $stages[0]['id'];
            foreach ($leads as $lead) {
                $lid = (string) ($lead['clm_id'] ?? '');
                if ($lid === '') { continue; }
                $cfg = isset($stageCycle[$lid]) ? $stageCycle[$lid] : array('stage_id' => $defaultOpen, 'priority' => 'Medium', 'source' => 'MANUAL');
                $assignments[$lid] = array(
                    'stage_id'    => $cfg['stage_id'],
                    'priority'    => $cfg['priority'],
                    'source'      => $cfg['source'],
                    'company'     => isset($cfg['company']) ? $cfg['company'] : ($lead['clm_name'] ?? ''),
                    'reason_code' => isset($cfg['reason_code']) ? $cfg['reason_code'] : '',
                    'updated_on'  => $today,
                );
                $stageName = $cfg['stage_id'];
                foreach ($stages as $s) { if ($s['id'] === $cfg['stage_id']) { $stageName = $s['name']; break; } }
                $history[$lid] = array(
                    array(
                        'id'           => 'h_' . $lid . '_1',
                        'from_stage'   => '',
                        'to_stage'     => $stageName,
                        'to_stage_id'  => $cfg['stage_id'],
                        'changed_by'   => 'Demo Admin',
                        'changed_on'   => $today . ' 10:00:00',
                        'reason_code'  => isset($cfg['reason_code']) ? $cfg['reason_code'] : '',
                        'remarks'      => 'Initial demo pipeline stage',
                    ),
                );
            }
            $_SESSION['demo_pipeline'][$key] = array(
                'stages'      => $stages,
                'assignments' => $assignments,
                'history'     => $history,
            );
        }
        return $_SESSION['demo_pipeline'][$key];
    }

    private function pipelineOk($data)
    {
        return array(
            'ok'        => true,
            'http'      => 200,
            'code'      => 'OK',
            'message'   => '',
            'data'      => $data,
            'detail'    => null,
            'timed_out' => false,
        );
    }

    private function pipelineErr($http, $code, $message)
    {
        return array(
            'ok'        => false,
            'http'      => (int) $http,
            'code'      => $code,
            'message'   => $message,
            'data'      => null,
            'detail'    => null,
            'timed_out' => false,
        );
    }

    private function pipelineBuildLeads(&$state)
    {
        $rawLeads = $this->table('leads');
        $byIdStage = array();
        foreach ($state['stages'] as $s) {
            $byIdStage[$s['id']] = $s;
        }
        $employees = $this->table('employees');
        $defaultOwner = !empty($employees[0]) ? $employees[0] : array('user_id' => self::DEMO_USER_ID, 'emp_name' => 'Demo Sales');
        $followups = $this->table('followups');
        $fuByLead = array();
        foreach ($followups as $fu) {
            if (!empty($fu['clm_id'])) {
                $fuByLead[(string) $fu['clm_id']] = $fu;
            }
        }
        $today = date('Y-m-d');
        $out = array();
        foreach ($rawLeads as $l) {
            $lid = (string) ($l['clm_id'] ?? '');
            if ($lid === '') { continue; }
            $a = isset($state['assignments'][$lid]) ? $state['assignments'][$lid] : array(
                'stage_id' => !empty($state['stages'][0]['id']) ? $state['stages'][0]['id'] : '',
                'priority' => 'Medium',
                'source'   => 'MANUAL',
                'company'  => $l['clm_name'] ?? '',
                'reason_code' => '',
                'updated_on' => $today,
            );
            $stageId = isset($byIdStage[$a['stage_id']]) ? $a['stage_id'] : '';
            $stage = $stageId !== '' ? $byIdStage[$stageId] : null;
            $createdRaw = isset($l['clm_sdate_n']) ? (string) $l['clm_sdate_n'] : $today;
            $ts = strtotime($createdRaw);
            $createdIso = $ts ? date('Y-m-d', $ts) : $today;
            $fuInfo = null;
            if (isset($fuByLead[$lid])) {
                $f = $fuByLead[$lid];
                $fts = isset($f['followup_date_n']) ? strtotime($f['followup_date_n']) : false;
                $fuInfo = array(
                    'last_status' => 'Following',
                    'next_on'     => $fts ? date('Y-m-d', $fts) : $today,
                    'next_time'   => '11:00',
                    'type'        => $f['followup_type'] ?? 'Call',
                );
            } elseif ($stage && $stage['category'] === 'open') {
                $offset = ((int) $lid % 3) - 1;
                $fuInfo = array(
                    'last_status' => 'Following',
                    'next_on'     => date('Y-m-d', strtotime(($offset >= 0 ? '+' : '') . $offset . ' days')),
                    'next_time'   => '11:30',
                    'type'        => 'Call',
                );
            }
            $ownerName = !empty($l['clm_addedbyname']) ? $l['clm_addedbyname'] : $defaultOwner['emp_name'];
            $ownerId = $ownerName === 'Anjali Deshmukh' ? '9002' : ($ownerName === 'Rohit Pawar' ? '9003' : (string) self::DEMO_USER_ID);
            $out[] = array(
                'id'           => $lid,
                'name'         => $l['clm_name'] ?? ('Lead #' . $lid),
                'company'      => $a['company'] ?? ($l['clm_name'] ?? ''),
                'mobile'       => $l['clm_contact'] ?? '',
                'source'       => $a['source'] ?? 'MANUAL',
                'priority'     => $a['priority'] ?? 'Medium',
                'crm_status'   => ($l['clm_status'] ?? 'Active') === 'Open' ? 'Active' : ($l['clm_status'] ?? 'Active'),
                'stage_id'     => $stageId,
                'stage_name'   => $stage ? $stage['name'] : '',
                'category'     => $stage ? $stage['category'] : 'open',
                'reason_code'  => $a['reason_code'] ?? '',
                'owner_id'     => $ownerId,
                'owner_name'   => $ownerName,
                'created_on'   => $createdIso,
                'updated_on'   => $a['updated_on'] ?? $today,
                'days_in_stage'=> max(1, (int) ((time() - strtotime($createdIso)) / 86400)),
                'followup'     => $fuInfo,
            );
        }
        return $out;
    }

    public function pipeline_api($method, $params)
    {
        $state = &$this->pipelineState();
        $reasons = $this->pipelineReasons();
        $today = date('Y-m-d');

        if ($method === 'getStages') {
            $counts = array();
            foreach ($this->pipelineBuildLeads($state) as $l) {
                $sid = $l['stage_id'];
                if ($sid !== '') { $counts[$sid] = ($counts[$sid] ?? 0) + 1; }
            }
            $stages = array();
            foreach ($state['stages'] as $s) {
                $s['lead_count'] = $counts[$s['id']] ?? 0;
                $stages[] = $s;
            }
            return $this->pipelineOk(array(
                'stages'                 => $stages,
                'can_manage'             => true,
                'writes_enabled'         => true,
                'outcomes_enabled'       => true,
                'reasons'                => $reasons,
                'missing_default_stages' => array(),
            ));
        }

        if ($method === 'saveStages') {
            $decoded = json_decode((string) ($params['four'] ?? '[]'), true);
            if (!is_array($decoded) || empty($decoded)) {
                return $this->pipelineErr(400, 'VALIDATION', 'At least one stage is required.');
            }
            $clean = array();
            $idx = 1;
            foreach ($decoded as $row) {
                $id = !empty($row['id']) ? (string) $row['id'] : ('stg_custom_' . $idx . '_' . substr(md5((string) ($row['name'] ?? '')), 0, 6));
                $cat = in_array($row['category'] ?? 'open', array('open', 'won', 'lost', 'junk'), true) ? $row['category'] : 'open';
                $clean[] = array(
                    'id'          => $id,
                    'name'        => trim((string) ($row['name'] ?? 'Stage ' . $idx)),
                    'description' => trim((string) ($row['description'] ?? '')),
                    'color'       => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($row['color'] ?? '')) ? strtolower($row['color']) : '#0073e6',
                    'probability' => max(0, min(100, (int) ($row['probability'] ?? 0))),
                    'category'    => $cat,
                    'status'      => ($row['status'] ?? 'Active') === 'Deactivated' ? 'Deactivated' : 'Active',
                );
                $idx++;
            }
            $state['stages'] = $clean;
            $deleted = json_decode((string) ($params['five'] ?? '[]'), true);
            return $this->pipelineOk(array(
                'stages'                 => $clean,
                'deleted'                => is_array($deleted) ? $deleted : array(),
                'missing_default_stages' => array(),
            ));
        }

        if ($method === 'createDefaultStages') {
            $state['stages'] = $this->pipelineDefaultStages($this->pipelineKey());
            return $this->pipelineOk(array(
                'stages'                 => $state['stages'],
                'added'                  => array(),
                'missing_default_stages' => array(),
            ));
        }

        if ($method === 'getBoard' || $method === 'getAnalytics') {
            $allLeads = $this->pipelineBuildLeads($state);
            $search   = strtolower(trim((string) ($params['four'] ?? '')));
            $fStage   = (string) ($params['five'] ?? '');
            $fOwner   = (string) ($params['six'] ?? '');
            $fPrio    = strtolower(trim((string) ($params['seven'] ?? '')));
            $fSource  = (string) ($params['eight'] ?? '');
            $fFu      = (string) ($params['ten'] ?? '');
            $fLeadId  = (string) ($params['fifteen'] ?? '');

            $leads = array_values(array_filter($allLeads, function ($l) use ($search, $fStage, $fOwner, $fPrio, $fSource, $fFu, $fLeadId, $today) {
                if ($fLeadId !== '' && (string) $l['id'] !== $fLeadId) { return false; }
                if ($search !== '') {
                    $hay = strtolower($l['name'] . ' ' . $l['company'] . ' ' . $l['mobile']);
                    if (strpos($hay, $search) === false) { return false; }
                }
                if ($fStage !== '' && $l['stage_id'] !== $fStage) { return false; }
                if ($fOwner !== '' && $l['owner_id'] !== $fOwner) { return false; }
                if ($fPrio !== '' && strtolower($l['priority']) !== $fPrio) { return false; }
                if ($fSource !== '' && strtoupper($l['source']) !== strtoupper($fSource)) { return false; }
                if ($fFu !== '') {
                    $fu = $l['followup'];
                    $next = $fu['next_on'] ?? '';
                    if ($fFu === 'overdue' && !($next && $next < $today)) { return false; }
                    if ($fFu === 'today' && $next !== $today) { return false; }
                    if ($fFu === 'upcoming' && !($next && $next > $today)) { return false; }
                    if ($fFu === 'none' && $next !== '') { return false; }
                }
                return true;
            }));

            $stageCounts = array();
            $stageOverdue = array();
            $totals = array('total' => 0, 'open' => 0, 'won' => 0, 'lost' => 0, 'junk' => 0, 'unstaged' => 0, 'conversion_rate' => null, 'avg_conversion_days' => null);
            $bySource = array();
            $byOwner = array();
            $outcomesMap = array();
            $fuBuckets = array('overdue' => 0, 'today' => 0, 'upcoming' => 0, 'none' => 0);

            foreach ($leads as $l) {
                $totals['total']++;
                $cat = $l['category'] ?: 'open';
                if (isset($totals[$cat])) { $totals[$cat]++; }
                if ($l['stage_id'] === '') { $totals['unstaged']++; }
                $sid = $l['stage_id'] ?: '__unstaged__';
                $stageCounts[$sid] = ($stageCounts[$sid] ?? 0) + 1;

                $next = $l['followup']['next_on'] ?? '';
                if (!$next) { $fuBuckets['none']++; }
                elseif ($next < $today) { $fuBuckets['overdue']++; $stageOverdue[$sid] = ($stageOverdue[$sid] ?? 0) + 1; }
                elseif ($next === $today) { $fuBuckets['today']++; }
                else { $fuBuckets['upcoming']++; }

                $src = $l['source'] ?: 'MANUAL';
                if (!isset($bySource[$src])) { $bySource[$src] = array('source' => $src, 'total' => 0, 'open' => 0, 'won' => 0, 'lost' => 0, 'junk' => 0, 'conversion_rate' => null); }
                $bySource[$src]['total']++;
                $bySource[$src][$cat]++;

                $oid = $l['owner_id'];
                if (!isset($byOwner[$oid])) { $byOwner[$oid] = array('owner_id' => $oid, 'owner_name' => $l['owner_name'], 'total' => 0, 'open' => 0, 'won' => 0, 'lost' => 0, 'junk' => 0, 'conversion_rate' => null); }
                $byOwner[$oid]['total']++;
                $byOwner[$oid][$cat]++;

                if ($cat !== 'open') {
                    $rcode = $l['reason_code'] ?? '';
                    $okey = $cat . '|' . $rcode;
                    if (!isset($outcomesMap[$okey])) {
                        $label = ($cat === 'won') ? 'Converted' : ($reasons[$cat][$rcode] ?? ($rcode ?: 'No reason recorded'));
                        $outcomesMap[$okey] = array('category' => $cat, 'reason_code' => $rcode, 'reason' => $label, 'count' => 0);
                    }
                    $outcomesMap[$okey]['count']++;
                }
            }
            $denom = $totals['won'] + $totals['lost'];
            $totals['conversion_rate'] = $denom > 0 ? round(($totals['won'] / $denom) * 100, 1) : null;
            $totals['avg_conversion_days'] = $totals['won'] > 0 ? 7.5 : null;
            foreach ($bySource as &$r) { $d = $r['won'] + $r['lost']; $r['conversion_rate'] = $d > 0 ? round(($r['won'] / $d) * 100, 1) : null; } unset($r);
            foreach ($byOwner as &$r) { $d = $r['won'] + $r['lost']; $r['conversion_rate'] = $d > 0 ? round(($r['won'] / $d) * 100, 1) : null; } unset($r);

            if ($method === 'getAnalytics') {
                $stageTimes = array();
                foreach ($state['stages'] as $s) {
                    $cnt = $stageCounts[$s['id']] ?? 0;
                    $stageTimes[] = array('stage_id' => $s['id'], 'avg_days' => $cnt ? 3.2 : null, 'completed' => $cnt, 'avg_days_current' => $cnt ? 2.1 : null, 'current' => $cnt);
                }
                $months = array();
                for ($m = 2; $m >= 0; $m--) {
                    $ym = date('Y-m', strtotime("-{$m} months"));
                    $months[] = array('month' => $ym, 'created' => $m === 0 ? count($leads) : 2 + $m, 'won' => $m === 0 ? $totals['won'] : 1, 'lost' => $m === 0 ? $totals['lost'] : 0, 'junk' => 0);
                }
                return $this->pipelineOk(array(
                    'months'           => $months,
                    'followups'        => $fuBuckets,
                    'total'            => $totals['total'],
                    'staged'           => $totals['total'] - $totals['unstaged'],
                    'stage_time'       => $stageTimes,
                    'outcomes_tracked' => true,
                ));
            }

            $summaryStages = array();
            foreach ($stageCounts as $sid => $cnt) {
                $summaryStages[] = array('stage_id' => $sid === '__unstaged__' ? '' : $sid, 'count' => $cnt, 'overdue' => $stageOverdue[$sid] ?? 0);
            }
            $ownersOut = array();
            foreach ($byOwner as $o) {
                $ownersOut[] = array('id' => $o['owner_id'], 'name' => $o['owner_name']);
            }
            return $this->pipelineOk(array(
                'stages'           => $state['stages'],
                'leads'            => $leads,
                'total'            => count($leads),
                'has_more'         => false,
                'writes_enabled'   => true,
                'outcomes_enabled' => true,
                'can_manage'       => true,
                'owner_filter'     => true,
                'owners'           => $ownersOut,
                'reasons'          => $reasons,
                'summary'          => array(
                    'totals'   => $totals,
                    'stages'   => $summaryStages,
                    'outcomes' => array_values($outcomesMap),
                ),
                'reports'          => array(
                    'by_owner'  => array_values($byOwner),
                    'by_source' => array_values($bySource),
                ),
            ));
        }

        if ($method === 'updateLeadStage') {
            $lid = (string) ($params['four'] ?? '');
            $targetId = (string) ($params['five'] ?? '');
            $reasonCode = (string) ($params['seven'] ?? '');
            $remarks = trim((string) ($params['eight'] ?? ''));
            $target = null;
            foreach ($state['stages'] as $s) {
                if ($s['id'] === $targetId) { $target = $s; break; }
            }
            if (!$target) {
                return $this->pipelineErr(400, 'VALIDATION', 'Selected pipeline stage was not found.');
            }
            $prevId = $state['assignments'][$lid]['stage_id'] ?? '';
            $prevName = '';
            foreach ($state['stages'] as $s) {
                if ($s['id'] === $prevId) { $prevName = $s['name']; break; }
            }
            $state['assignments'][$lid] = array_merge($state['assignments'][$lid] ?? array(), array(
                'stage_id'    => $targetId,
                'reason_code' => $reasonCode,
                'updated_on'  => $today,
            ));
            if (!isset($state['history'][$lid])) { $state['history'][$lid] = array(); }
            array_unshift($state['history'][$lid], array(
                'id'          => 'h_' . $lid . '_' . (count($state['history'][$lid]) + 1),
                'from_stage'  => $prevName,
                'to_stage'    => $target['name'],
                'to_stage_id' => $targetId,
                'changed_by'  => 'Demo Admin',
                'changed_on'  => date('Y-m-d H:i:s'),
                'reason_code' => $reasonCode,
                'remarks'     => $remarks ?: 'Stage updated in demo',
            ));
            return $this->pipelineOk(array(
                'changed'    => true,
                'stage_id'   => $targetId,
                'stage_name' => $target['name'],
                'category'   => $target['category'],
            ));
        }

        if ($method === 'getLeadHistory') {
            $lid = (string) ($params['four'] ?? '');
            $curId = $state['assignments'][$lid]['stage_id'] ?? '';
            $curName = '';
            foreach ($state['stages'] as $s) {
                if ($s['id'] === $curId) { $curName = $s['name']; break; }
            }
            return $this->pipelineOk(array(
                'lead_id' => $lid,
                'current' => array('stage_id' => $curId, 'stage_name' => $curName),
                'history' => $state['history'][$lid] ?? array(),
            ));
        }

        return $this->pipelineErr(404, 'NOT_FOUND', 'Unknown pipeline method: ' . $method);
    }
}
