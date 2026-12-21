'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const phone = '8356919267';
const type = (selector, value) => ({kind:'type', selector, value});
const select = (selector, label) => ({kind:'select', selector, label});
const click = selector => ({kind:'click', selector});
const focus = selector => ({kind:'focus', selector});
const date = selector => ({kind:'date', selector});
const dateTime = selector => ({kind:'dateTime', selector});
const expand = (selector, target) => ({kind:'expand', selector, target});
const navigate = (selector, target) => ({kind:'navigate', selector, target});
const customer = 'vendor/customers/view_customer?id=NjAxMw%3D%3D';
const follow = 'a[title="Add Follow-up"]';
// Each index is the reviewed spoken row, starting at 1. Missing actions
// deliberately keep the current highlight; they are explanations, not saves.
const actions = {
  f01: {1:focus('.page-content')},
  f02: {2:select('#p_brand_id','Black Hit'),3:type('#pdt_name','Rat Repellent'),4:[click('#pdt_desc'),type('#pdt_desc','Rat repellent for pest control')],5:type('#pdt_regular_price','1500'),6:type('#pdt_comm_price','1200'),7:type('#pdt_warranty_period','365'),8:type('#p_noofservices','2'),9:focus('#p_sit'),10:type('#pdt_gst','18'),11:focus('#mybutton')},
  f03: {2:type('#amc_name','General Pest Management'),3:[click('#amc_desc'),type('#amc_desc','GPMS AMC for 1 year')],4:type('#amc_duration','365'),5:type('#amc_noofservices','6'),6:focus('#amc_sit'),7:type('#amc_gst','18'),8:type('#amc_price','2000'),9:type('#amc_corporate_price','1900'),10:focus('#mybutton')},
  f04: {2:type('#ots_name','General OTS'),3:[click('#ots_type'),type('#ots_type','One time service')],4:type('#ots_desc','For cleaning service at one time'),5:type('#ots_gst','18'),6:type('#price_regular','500'),7:type('#price_comm','700'),8:focus('#mybutton')},
  f05: {2:type('#ref_name','Google')},
  f06: {1:focus('.page-content'),3:navigate('vendor/leads/add_lead','#lead_name'),4:type('#lead_name','Ambar Patil')},
  f07: {1:focus('#lead_name'),2:type('#lead_contact',phone),3:type('#lead_desc','New amc required'),4:select('#lead_priority','High'),5:type('#company_name','ABC Industries'),6:expand('[data-target="#reference_section"]','#reference_section'),7:select('#lead_refby','Google'),8:expand('[data-target="#alt_contact_section"]','#alt_contact_section'),9:type('.lead_altcontact',phone),10:select('#lead_productid','General Pest Management')},
  f08: {1:click(follow),2:type('#followup_feedback','Need Followup'),3:select('#followupstatusid','Pending'),4:select('#followupfor','Routine'),5:click('#visitRadio'),6:dateTime('#next_update_date'),7:focus('#mybutton')},
  f09: {1:focus('.todays-my-followups')},
  f10: {2:select('#cust_service_type','AMC'),3:select('#cust_gst_type','With GST'),4:focus('#cust_gstno'),5:type('#cust_name','Adinath Mhaske'),6:type('#cust_contact',phone),7:type('#cust_contact_email','aadinath@gmail.com'),8:type('#cust_address','Swastik niwas, khandagale vasti, Mumbai.'),9:date('#cust_ui_date'),10:type('#amcSearch','General Pest Management'),11:click('#tbl_service_id input[type="checkbox"][value="4009"]'),12:click('.btn-show-services'),13:[focus('#serviceModal1 #tbl_service_details tr'),click('#serviceModal1 button.close')],14:focus('#cust_total_amount'),15:select('#full_payment_section #company_pay_type','Cash'),16:type('#full_payment_section #cust_paid_amount','1000'),17:focus('#cust_total_amount'),18:select('#cust_refbyid','Google'),19:type('#alt_cust_contact',phone)},
  f11: {1:focus('.followuptbl'),2:focus('button[onclick^="openCompleteServiceModal"]'),3:focus('a[title="Click To Schedule"]'),4:navigate('vendor/dashboard','.pending-services-reminder'),5:[navigate(customer,follow),focus('a[title="Make Payment"]')],6:navigate('vendor/dashboard','.payment-defaulter-reminder')},
  f12: {1:focus('[title*="Download Invoice"]')},
  f13: {1:click(follow),2:type('#followup_feedback','service pending'),3:select('#followupstatusid','Pending'),4:select('#followupfor','Routine'),5:click('#visitRadio'),6:dateTime('#next_update_date'),7:focus('#myButton')},
  f14: {2:type('#emp_name','Prajyot'),3:type('#emp_mob1',phone),4:focus('#emp_rpt_to'),5:select('#permission_id','Employee'),6:select('#department_id','Servicing'),7:select('#location_tracking','Yes'),8:type('#emp_joining_date','12/12/2012'),9:type('#emp_address','kiran apartment, Shambhu nagar, Mumbai.'),10:[focus('#emp_bank_account_name'),focus('#mybutton')]},
  f15: {1:navigate('vendor/admin/view_employee?id=NTAwNQ%3D%3D','.portlet.light.bordered'),2:navigate('assets/demo-mobile/index.html?screen=login&connected=1','#mobile-user'),3:type('#mobile-user',phone),4:type('#mobile-password','demo123'),5:click('#mobile-login'),6:type('#mobile-otp','123456'),7:click('#verify-otp'),8:[click('#mobile-back'),click('#employee-attendance')],9:[click('#attendance-login'),click('#submit-selfie')],10:focus('#attendance-card'),11:[click('#attendance-logout'),click('#submit-selfie')],12:focus('#attendance-card'),13:[navigate('vendor/admin/emp_attendance_report','#emp_id'),select('#emp_id','Prajyot'),focus('#tbl_list tr:has(td:nth-child(9))'),click('#tbl_list tr:has(td:nth-child(9)) td:first-child'),focus('#tbl_list')]},
  f16: {2:click('input[name="cust_type"][value="Customers"]'),3:select('#ref_id','Adinath Mhaske'),4:type('#tkt_title','Visit for service.'),5:select('#ticket_priority','High'),6:type('#ticket_desc','Provide the GPM service properly.'),7:select('#ticket_assign_to','Prajyot'),8:dateTime('#ticket_date'),9:{kind:'storySave',selector:'#add_edit_form_btn',value:'ticket_prepare'},10:focus('#tkt_title')},
  f17: {1:click('#sample-ticket'),2:[focus('#customer-details'),focus('#ticket-details')],3:[click('#ticket-menu'),click('#start-ticket-option')],4:type('#start-remark','Starting Work'),5:click('#start-ticket-submit'),6:[click('#ticket-menu'),click('#update-ticket-option')],7:type('#ticket-review','Service done'),8:type('#ticket-description','General pest management service completed.'),9:select('#ticket-work-type','Service'),10:select('#ticket-status','Resolved'),11:click('#work-photo'),12:[click('#update-submit'),click('#add-signature')],13:click('#submit-ticket'),14:focus('#ticket-details')},
  f18: {1:navigate('vendor/dashboard/story_ticket','.page-content table'),2:focus('.page-content table'),3:focus('table:has(th:nth-child(7))'),4:focus('.page-content table'),5:navigate('vendor/customers/ticket_summary_report','.ticket-summary-page'),6:focus('#employee_ticket_summary tr:last-child')},
  f19: {2:click('input[name="cust_type"][value="Customers"]'),3:select('#ref_id','Adinath Mhaske'),4:select('#p_quote_priorty','High'),5:select('#gst_applicable','GST Applicable'),6:date('#p_quote_date'),7:type('#p_quote_name','Adinath Mhaske'),8:type('#p_quote_address','Swastik niwas, khandagale vasti, Mumbai'),9:type('#p_quote_contact',phone),10:type('#p_quote_subject','Quotation for general pest management service'),11:type('#p_quote_desc','Test description'),12:select('#cust_service_type','AMC'),13:select('#tbl_service_details select[name="service_id[]"]','General Pest Management'),14:type('#tbl_service_details input[name="desc1[]"]','In this AMC, we are providing six services.'),15:focus('#tbl_desc_details')},
  f20: {1:focus('.portlet.light.bordered')},
  f21: {2:focus('#user_id'),3:focus('#tbl_today_leads_list'),4:[focus('#tbl_today_followup_list'),focus('#tbl_pending_followup_list')],5:focus('#tbl_all_ticket_list'),6:focus('#tbl_collection_list'),7:focus('#from_date')},
  f22: {2:focus('#total_leads'),3:focus('#conversion_rate'),4:focus('#emp_bars'),5:focus('#roi_table_body'),6:focus('#reference_roi_table'),7:focus('#employee_roi_table')},
  f23: Object.fromEntries(['task-1-2','task-4-1','task-2-2','task-4-2','task-3-2','task-8-2','task-6-9','task-5-2','task-2-3','task-6-2','task-2-4','task-7-2'].map((target,i)=>[i+2,expand(`a[href="#${target}"]`,'#'+target)]))
};

function readPlan() {
  const markdown = fs.readFileSync(path.join(root,'FULL_DEMO_NARRATION_REVIEW_MR_HI.md'),'utf8');
  const sections = markdown.split(/^## /m).filter(text=>/^F\d{2} —/.test(text));
  if(sections.length!==23)throw new Error('The reviewed script must contain 23 chapters.');
  return sections.map(section=>{
    const id=section.slice(0,3).toLowerCase();
    const segments=section.split(/\r?\n/).filter(line=>/^\| \d{2} \|/.test(line)).map(line=>{
      const cells=line.split('|').map(text=>text.trim());
      const n=Number(cells[1]);
      return {id:id+'-'+cells[1],text:{mr:cells[3],hi:cells[4]},actions:[actions[id]?.[n]||[]].flat()};
    });
    if(!segments.length)throw new Error('Empty chapter '+id);
    for(const row of Object.keys(actions[id]||{}))if(Number(row)>segments.length)throw new Error('Missing spoken row '+id+'/'+row);
    return {id,segments,text:Object.fromEntries(['mr','hi'].map(lang=>[lang,segments.map(s=>s.text[lang]).join(' ')]))};
  });
}
module.exports={root,phone,readPlan};
