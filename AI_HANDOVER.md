# MI-Btrack Short Demo AI Handover

Use this file to resume the current work. [PROJECT_HANDOVER.md](PROJECT_HANDOVER.md) covers the broader project history.

## Run the demo

From the repository root in PowerShell:

```powershell
Set-Location _build
php -S 127.0.0.1:8765 router.php
```

On Shawn's machine, PHP is also available at `C:\Users\Shawn\AppData\Local\MIBtrackDemoRuntime\php.exe`. The PHP server was last verified on port 8765. These are local URLs.

- [CRM sign-in](http://127.0.0.1:8765/login)
- [Short Demo](http://127.0.0.1:8765/vendor/dashboard/tour?tour=short)
- [Manage CRM logins](http://127.0.0.1:8765/vendor/demo_access)

Use the admin table to create a temporary CRM username and password, set its expiration in IST, and assign an industry. An assigned viewer always opens the Short Demo with that industry selected. See [README.md](README.md) for admin setup and private storage. Keep credentials and ElevenLabs keys out of handover files, Git, and logs.

## User requirements

- Follow the order and conversational style from ma’am’s latest call. The transcript is stored on the original machine at `C:\Users\Shawn\.codex\attachments\37d16e3e-2d48-4205-8363-11b598a597db\Pasted text.txt`.
- Use existing CRM screens and the supplied lead and ticket GIFs, follow-up PNG, and invoice PNG. Wait for the current product code when a real screen is missing.
- Keep this a Short Demo. Viewers can jump directly to any topic. Each chapter ends with a short, industry-specific explanation of why it matters.
- Use realistic fictional customers and records throughout. Assign the industry per temporary login so the same demo URL works for different audiences. Skip Product for Pest Control and omit the standalone Reference chapter.

## Current behavior and verification

The tour starts at Dashboard, then shows Product for applicable industries, AMC and one-time service, customer and billing, service and tickets, follow-ups and complaints, lead and quotation workflows, and the remaining dashboard, inventory, attendance and integration topics. The new guidance uses on-screen text in English, Hindi and Marathi. ElevenLabs was unnecessary for this update.

Browser checks with isolated demo accounts covered Pest Control, Water Purifier, AC, and Generator workflows. The checks verified industry locking, Pest Control skipping Product, creation of an AMC customer and billing record, four scheduled visits, and the AC ticket moving from the simulated mobile app to the office and leaving three visits after closure. They also covered saving customer follow-ups, complaints, and lead follow-ups, and opening the quotation report, attendance report and integrations settings. PHP and JavaScript syntax checks and `git diff --check` passed during implementation.

The invoice chapter shows the saved billing record and existing download control. The current checkout lacks the real invoice renderer. The mobile preview is the existing browser simulation.

## Source map

| Area | Files |
| --- | --- |
| Short Demo order, jumps and screen actions | [demo-tour.js](_build/assets/js/demo-tour.js), [demo-extra-topics.js](_build/assets/js/demo-extra-topics.js), [demo-topic-summaries.js](_build/assets/js/demo-topic-summaries.js) |
| Supplied introduction assets | [feature-intros](_build/assets/tour/feature-intros), [demo-feature-intros.js](_build/assets/js/demo-feature-intros.js) |
| Industry settings, sample catalogues and session data | [DemoIndustry.php](_build/application/libraries/DemoIndustry.php), [MockSeed.php](_build/application/libraries/MockSeed.php), [MockData.php](_build/application/libraries/MockData.php) |
| Temporary logins and tour routes | [DemoAccounts.php](_build/application/libraries/DemoAccounts.php), [Demo_access.php](_build/application/modules/vendor/controllers/Demo_access.php), [Dashboard.php](_build/application/modules/vendor/controllers/Dashboard.php) |
| Customer, billing and connected ticket story | [Customers.php](_build/application/modules/vendor/controllers/Customers.php), [DemoStory.php](_build/application/libraries/DemoStory.php), [mobile.js](_build/assets/demo-mobile/mobile.js) |

## What to request from the CRM team

1. The real production Java invoice PDF template/renderer for `downloadCustomerInvoiceDetails` and `downloadCustomerInvoiceSingleDetails`, plus a redacted example invoice (the demo currently generates a local self-contained `%PDF-1.4` preview with company/GST, customer, verbatim AMC/OTS description, base + GST total, bank details, and terms).
2. Current native Android mobile source or approved demo assets for mobile lead capture, technician live location, and attendance with location.
3. Updated live integration setup backend if the tour must connect to real third-party channels (the current chapter walks through the existing settings).
4. Set `ELEVENLABS_API_KEY` in the shell environment if newly written English/Hindi/Marathi Short Demo narration should be synthesized into recorded MP3 clips (no key was present in the environment).

## Ported from `D:\Internship\html` (2026-12-21)

- **Lead Pipeline & Pipeline Stages**: Copied verbatim from `D:\Internship\html` (`Pipeline_guard.php`, `lead_pipeline.php`, `_pipeline_stage_field.php`, `_pipeline_stage_view.php`, `pipeline_stages.php`, `pipeline.css`, `crm-reports.css`, and all 5 `assets/js/pipeline/*.js` files). Wired into `Leads.php`, `Masters.php`, `Api.php::call_pipeline_api()`, and `MockData.php::pipeline_api()` with sidebar entries under Leads and Masters. For **Pest Control**, default stages are **Site Survey → Inspection Report → Quotation Sent → Approval (Won) → Closed Lost → Dropped / Junk**, populated with 8 realistic demo leads.
- **Multi-Technician Ticket Team Members**: Ported `#ticket_team_members` (`name="ticket_team_members[]"`, `multiple`) from `D:\Internship\html` into `add_edit_ticket.php` and `add_edit_service_ticket.php`, wired in `Customers.php` save/edit/view paths and backed by `MockData::getTicketTeamMembers()` and `setTicketMasterDetails()`.
- **Quotation Version History**: Added `getQuotationMasterDetails()`, `getQuotationDetailDetails()` (with `Version - 1` and `Version - 2`), and `getQuotationTicketMasterDetails()` in `MockData.php` so `view_quotation` displays the real CRM version switcher.
- **Downloadable Demo Invoice PDF**: Added `downloadCustomerInvoiceDetails()` and `downloadCustomerInvoiceSingleDetails()` in `MockData.php` generating a valid local `%PDF-1.4` invoice preview.
- **Short Demo Tour Updates**: Added the `lead-pipeline` chapter (placed after `f08` Lead Follow-up), added a `#ticket_team_members` focus cue to `f16`, and converted Short Demo step text to concise numbered points in English, Hindi, and Marathi (highlighting verbatim AMC/OTS descriptions on invoices, 4 editable auto-scheduled AMC dates, 5-point invoice breakdown, and step-by-step integration setup).

## Backup and working tree

- Latest pre-port backup: `artifacts/backups/before-html-port-20261221-140937.zip` (246.65 MB, 6,978 files; excludes `artifacts/`, `.demo-access/`, `node_modules/`, `live_shots/`, and `*.log`).
- Earlier pre-change backup: `artifacts/backups/before-call-updates-20261221-041116.zip`.
- The working tree already contained local changes before this update. Run `git status --short` before editing and preserve existing work. Read [CONNECTED_DEMO_STORY.md](CONNECTED_DEMO_STORY.md) and [ANDROID_DEMO_MAPPING.md](ANDROID_DEMO_MAPPING.md) for mobile and desktop behavior.
