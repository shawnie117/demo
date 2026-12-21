# Full Demo frame recheck — 18 October 2026

## Scope and result

Three complete accelerated browser runs passed on the current demo:

| Run | Chapters | Narration segments with screenshots | Result |
| --- | ---: | ---: | --- |
| Marathi desktop, 1440×900 | 23 | 194 | Pass |
| Marathi phone-sized viewport, 390×844 | 23 | 194 | Pass |
| Hindi desktop, 1440×900 | 23 | 194 | Pass |
| Total | 69 | 582 | Pass |

“Frame” here means a captured screen at the end of each narration/action segment, not every individual video-refresh frame. During playback, the automated test also repeatedly checks the current caption, recording, audio position, spotlight geometry, and calendar state. These complete runs used 3× test speed; normal presentation speed remains 1×.

## Checks completed

- Every segment appeared; no chapter or narration segment was skipped.
- Every caption matched its current language and segment.
- Matching chapter recordings played without sentence-seeking; recording tails reached their endings.
- No tour JavaScript errors or failed network resources were recorded.
- Calendars were closed after completed actions, including the legacy datetimepicker.
- Highlight bounds stayed inside the stage; completed-action highlights matched their targets.
- Per full run, 51 exact typed field values, 25 nonempty selected values, and five date fields were checked against captured frame evidence. Additional final-form assertions checked product, AMC, OTS, lead, customer, employee, and quotation values.
- Attendance reached the desktop report for Prajyot with 09:00 AM login and 06:00 PM logout.
- Connected ticket screens reached Resolved status.
- Pause/resume during phone typing, Replay, language switching, Take control/return, Previous, and missing-recording recovery passed.
- All 46 Marathi/Hindi recordings decoded and matched their script/audio hashes; all 70 original audio-pack backup files remained unchanged.
- Backend tests passed for session isolation, duplicate prevention, attendance filtering, and preserved manual demo records.

## Visual review and limitation

Original-resolution screenshot spot checks covered AMC service counts, product warranty/service fields, alternate contacts, follow-up date/time, customer AMC selection/payment, employee tracking, attendance, quotation details, and mobile report highlights.

The existing quotation table is wide and some inputs are narrow on phones. The highlighted description input cannot display its entire paragraph at once. A focused live check confirmed that its actual value is exactly `In this AMC, we are providing six services.` and the selected AMC is `General Pest Management`. The alternate lead contact was also verified as `8356919267`. The existing application UI was not redesigned during this verification.

## Additional issue found and repaired

After the three complete runs, an extra desktop quotation pass caught an intermittent highlight jump after selecting the customer-type radio button. The click handler could reveal/rearrange content after the initial highlight settled. Click actions now settle on the surviving target again after their response; targets removed by navigation have their old highlight cleared.

Following that runtime adjustment, F19 (quotation), F15 (mobile login/attendance and desktop report), and F17 (ticket work/resolution) passed again on both desktop and phone-sized screens, including the stricter exact typed-value and selected-label assertions. The control/recovery suite passed again. The three complete-run results above describe the initial comprehensive sweep; these focused reruns cover the subsequent click-settling change.

## Evidence

- Marathi desktop: `tools/live_shots/narrated-mr/report.json` and `fXX-YY.png`.
- Marathi phone-sized: `tools/live_shots/narrated-mr-mobile/report.json` and `fXX-YY.png`.
- Hindi desktop: `tools/live_shots/narrated-hi/report.json` and `fXX-YY.png`.
- Full-run command: `DEMO_CAPTURE_FRAMES=1` with `node tools/test_narrated_full.js mr` or `hi`; set `DEMO_MOBILE=1` for phone-sized testing. In PowerShell use `$env:VARIABLE='1'` to set these variables.
- Saved-evidence audit: `node tools/audit_narrated_frame_evidence.js`.

The test screenshots use isolated local demo sessions. The user's open browser was not logged out or reset. No paid audio was generated. Automated playback/geometry checks and visual spot checks do not certify pronunciation, speaker quality, or playback on every physical device.
