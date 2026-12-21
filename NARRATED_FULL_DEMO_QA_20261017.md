# Full Demo narration update — 17 October 2026

## Delivered behavior

- Marathi and Hindi Full Demo have 23 recorded chapters each, with 194 spoken/action segments per language.
- The voice speaks field values while the scene fills them, including names, descriptions, prices, percentages, service counts, phone numbers, mobile credentials and ticket remarks.
- Provider character timestamps drive typing. Phone digits follow the spoken digits individually. Prices and durations follow their spoken value phrases.
- Voice generation speed is 0.88. Normal playback adds a pause of 900 ms between sentences and waits for unfinished actions before continuing. Approximately 20–21 minutes per language, plus page-loading time.
- Enquiry For stays in Add Lead. Product, AMC and OTS details are populated. Every existing chapter remains in the Full Demo, and the Team Reports section is included.
- Demo lead, customer, alternate contacts, employee, quotation contact and mobile login use **8356919267**. Mobile password remains **demo123**; simulated OTP remains **123456**.
- The player loads the chapter audio into a local Blob before measured seeking. This works with the PHP development server and tunnels without depending on HTTP Range support.
- Only the current spoken sentence is shown as the caption. Next sentence playback waits for its matching screen/action; saves are confirmed before success is spoken.

## Backups and files

The original 70 audio-pack files are unchanged in their original location. A separate byte-for-byte backup is in:

`artifacts/audio-before-narrated-full-20261017/audio/`

That local backup also includes the original runtime, content and pre-edit script. Artifacts are ignored by Git. The original tracked audio pack is available on other clones too.

New MP3s and timing/source-hash metadata are under `_build/assets/tour/audio/full-v2/{mr,hi}/`. Scripts and action mappings are in `FULL_DEMO_NARRATION_REVIEW_MR_HI.md` and `tools/narrated_full_plan.js`.

English narration uses the original recordings. Short Demo retains its content and recordings, apart from the requested phone-number replacement in code. Playback does not require ElevenLabs keys.

## Verification performed

| Check | Result |
|---|---|
| Marathi desktop | Complete F01–F23 continuous automated run passed |
| Hindi phone-sized viewport, 390 × 844 | F01–F14 passed in the complete run; after fixing the attendance issue, F15–F23 were rerun and passed |
| Normal presentation speed | AMC chapter passed in Marathi desktop and Hindi mobile at 1× |
| Narration assets | All 46 MP3 files decoded successfully |
| Script/timing integrity | All 388 segment ranges, character times and source/audio hashes checked |
| Phone synchronization | Pausing midway through digit entry froze both the number and audio; Resume completed 8356919267 |
| Playback controls | Replay, Previous, language changes, Take control and Return passed |
| Missing recording | Playback stopped and the recovery panel appeared |
| Connected story | Mobile attendance and ticket updates appeared in the same desktop session; replay reused the story ID |
| Data isolation | Separate browser sessions remained isolated; manual sample records were preserved |
| Original pack | All 70 files matched the backup by hash |
| Syntax and rebuild | PHP lint, JavaScript syntax, whitespace checks, and rebuilding content passed |

Accelerated 3× playback was used for the complete regression runs; it is a test setting. The UI default remains 1× for the calm presentation. The normal-speed samples and pause test were checked separately.

Raw test evidence and screenshots are local under `tools/live_shots/narrated-*`. Early failed reports record defects that were fixed; use the successful remainder runs and the isolated successful F15 checks when assessing the attendance correction.

## Defects repaired during verification

1. Audio seeking on servers without Range support could restart the wrong part of a chapter. Loading a complete chapter Blob fixes measured seeking.
2. Customer follow-up uses `myButton`, while lead follow-up uses `mybutton`. The narration map now targets the correct control in each form.
3. Attendance dropdowns submit user IDs while attendance rows store employee IDs. The mock backend now resolves those IDs correctly; a regression test covers both forms and excludes other employees.
4. Attendance filtering updated the HTML without updating DataTables' internal rows. Updating rows through the DataTables API restores responsive expansion.
5. A 35-pixel maximum height made mobile attendance filters overlap the report. The filter form now clears its layout naturally.
6. The tour selects Prajyot and expands the responsive attendance row so both Login and Logout times are visible on a phone.
7. Completed navigation no longer leaves an obsolete “Opening the page” cue underneath a loaded scene.

## Credits

Spoken source: 13,173 Marathi characters and 13,317 Hindi characters. Estimated generation budget: 13,257 credits. The live balances after generation totaled **22,002 credits**, versus **35,245** before: a measured decrease of **13,243 credits**. Provider rounding/quota updates differ slightly from per-chapter estimates. Keys are never stored in the project.

## Practical boundaries

This remains a demo with synthetic records, simulated OTP/selfies/photos/signatures, and no production writes. Most introductory forms demonstrate entry and describe how Submit can save; they do not falsely announce a save. Attendance and ticket scenes use confirmed session-only saves. This work verifies the 23-chapter Full Demo, not every unrelated route in the original website. Automated timing checks do not replace the owner's final listening review of accent and presentation preference.

## Run and maintain

Run locally from `_build`:

```cmd
php -S 127.0.0.1:8765 router.php
```

Open `/vendor/dashboard/tour?tour=full&lang=mr` or use `lang=hi`. Keep Pace at 1×.

Rebuild using `node tools/build_full_demo_content.js`. Run `node tools/verify_narrated_assets.js` for offline integrity checks and `node tools/test_narrated_full.js mr` / `hi` with the server running for browser checks.

Keep the script, action map, audio and measured metadata from the same revision together. Changing words requires matching new audio; changing action timing from existing provider alignment does not require paid regeneration. Paid responses are retained and can be repaired with `node tools/retime_narrated_audio.js` before retrying generation.
