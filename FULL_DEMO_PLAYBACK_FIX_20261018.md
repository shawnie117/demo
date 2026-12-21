# Full Demo playback and highlight repair

## Reported issues

- Speech sounded clipped between sentences.
- Calendars stayed open and covered the following highlighted field.
- Highlight edges sometimes extended outside the visible tour screen.

## Changes

The Marathi and Hindi chapter recordings now play forward without seeking at every sentence. Previously, each sentence paused near its alignment end and the next one jumped to its alignment start, which could discard speech between those positions. The player now resumes from exactly where it paused and plays the complete recording tail.

The existing recordings were analyzed locally for quiet gaps. All 342 internal sentence boundaries across the 46 recordings have a measured quiet pause point. The normal reading pause remains 900 milliseconds at 1×. Typing still follows the original word/character timestamps. No MP3s were regenerated and no ElevenLabs credits were used.

Before moving to another field, the tour removes actual input focus and closes initialized date/time pickers through their own hide methods. Finishing a typed value now performs real blur instead of only dispatching a synthetic event. This is scoped to the tour iframe, not ordinary vendor pages or manual mode.

The highlight waits for both horizontal and vertical positioning and field size to settle. Small fields are centered horizontally; wide tables align to their starting edge so names are not cut off. Highlight padding is clamped to the stage's right and bottom edges. CSS maximum dimensions and stage clipping also prevent the ring or its shadow from covering the controls during a resize. A stage-size observer handles mobile caption-height changes, and a target removed by a report refresh no longer leaves a stale highlight behind. Geometry checks measure the rendered ring, not just its inline requested size.

## Maintaining the timings

`node tools/retime_narrated_audio.js` rebuilds character timing from saved alignments and then refines quiet boundaries using local FFmpeg. Follow it with `node tools/build_narrated_full_content.js` to embed the metadata in the tour content. Neither command generates paid speech.

For an existing unchanged audio pack, only the quiet boundaries can be rebuilt with `node tools/refine_narration_boundaries.js`, followed by the content builder.

## Regression checks

- `node tools/test_narrated_full.js hi`: all chapters, captions, field values, no sentence seeking, complete recording endings, calendar dismissal, and highlight bounds.
- PowerShell: `$env:DEMO_MOBILE='1'; node tools/test_narrated_full.js mr`: the same checks on a 390×844 phone-sized screen.
- `node tools/test_narrated_controls.js`: pause during phone typing, resume, replay, language switch, manual control, previous chapter, and missing-recording recovery.
- `node tools/verify_narrated_assets.js`: all recordings decode; script and MP3 hashes match; embedded timings match files; original audio backup remains unchanged.
- `node tools/test_tour_cleanup.js` and `php tools/test_demo_story.php`: supported actions, private-session saves, attendance mapping, and duplicate prevention.

Headless playback checks do not replace a human listening review of pronunciation or the sound output device. Keep the normal presentation pace at 1× and refresh the tour page after deploying the changed files. The existing session does not need to be logged out.

### Results on 18 October 2026

- Hindi desktop: all 23 chapters passed (194 segments).
- Marathi phone-sized screen: chapters F01–F21 passed in the full run; the mobile resize issue discovered in F22 was repaired and F22–F23 passed on rerun.
- Marathi F08, F13, F19: passed at normal 1× speed and accelerated speed, with closed-calendar assertions including the legacy datetimepicker class.
- All control/recovery checks and asset/backend regressions listed above passed.
- Screenshots and detailed isolated-session reports are under `tools/live_shots/narrated-*` (local QA artifacts, not production data).
