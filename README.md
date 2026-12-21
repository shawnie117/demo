# MIBtrack Demo

Local PHP demonstration of the vendor workflow, Full/Short guided tours, recorded narration, and simulated Android screens. This is a demo, not the production service.

## Run locally

Install Git and PHP CLI (tested with PHP 8.2). Enable the PHP extensions listed in `SERVER_DEPLOYMENT_GUIDE.md`.

```sh
git clone https://github.com/shawnie117/MIBtrackDemo.git
cd MIBtrackDemo/_build
php -S 127.0.0.1:8765 router.php
```

Open http://127.0.0.1:8765 and sign in using a CRM account created in the access admin panel. Keep the terminal running. This private repository requires GitHub access when cloning.

The application uses local mock data and PHP sessions; no production database or API keys are needed for normal demo playback. Existing audio is included. Session changes from another PC are not transferred. PHP's temporary directory must be writable.

Marathi and Hindi Full Demo now read the actual field values, with measured sentence and character timing. Leave Pace at 1× for the calm presentation (about 20–21 minutes per language). Demo contact and mobile-login number: `8356919267`. The sample mobile password remains `demo123` and the simulated OTP is `123456`.

New Full Demo recordings live in `_build/assets/tour/audio/full-v2/`; the original recordings remain in their previous location for English and Short Demo. `FULL_DEMO_NARRATION_REVIEW_MR_HI.md` contains the spoken scripts and corresponding screen actions. Never put ElevenLabs keys in source control.

## Development and tests

To manage CRM logins, open `/vendor/demo_access` on the running demo. Set or reset the separate admin password from the repository root with `php tools/configure_demo_admin.php`. The command prints a new password once and signs out existing admin sessions. Use `--stdin` to supply your own password via standard input. The panel creates CRM IDs with an expiration time in IST and can reset passwords, revoke access, or set a new expiration to enable access again. Account changes invalidate existing sessions for that ID on their next request.

The account store is `.demo-access/` next to `_build`. It is outside the web root and excluded from Git. Enable PHP OpenSSL for admin password reveal. Viewer passwords are encrypted for reveal and hashed for sign-in. Reset a password created before this feature to make it viewable. Keep the private store and its encryption key together when transferring CRM accounts between servers. Set `MIB_DEMO_ACCESS_DIR` for both the web server and the setup command if the server needs a different persistent storage location outside its document root.

The guided tour displays the supplied original lead and ticket GIFs, follow-up dashboard PNG, and invoice PNG before their matching topics. Both lead and customer follow-ups use the supplied follow-up image. The artwork is unchanged and fitted without cropping; no generated workflow cards are shown. Each introduction continues after 12 seconds once the image loads, or immediately with **Continue to demo**. **Keep showing** holds the introduction. Pause pauses automatic continuation; native GIFs continue animating. The introduction controls support English, Hindi and Marathi; text inside the supplied images remains as provided. **Feature overview** reopens the image; **Replay** repeats the actual chapter.

```sh
cd tools
npm ci
node test_tour_cleanup.js
node test_feature_intros.js
node test_connected_story.js
node test_mobile_demo.js
node test_narrated_full.js mr
node test_narrated_full.js hi
node test_narrated_controls.js
node verify_narrated_assets.js
```

Browser tests require Chrome and a running demo server. Some test scripts contain Windows-specific Chrome paths.

Rebuild Full Demo content with `node tools/build_full_demo_content.js` from the repository root. When the measured audio pack is present, this also applies the approved Marathi/Hindi narration. After editing the spoken script, regenerate only changed recordings in a new output folder; existing paid files are not silently overwritten. `tools/generate_narrated_full_audio.js` prints a plan by default and only calls ElevenLabs with `--go` and environment-provided credentials. Playback never needs those credentials.

## Documentation

- `PROJECT_HANDOVER.md`: project overview and history.
- `CONNECTED_DEMO_STORY.md`: shared mobile/desktop sample records.
- `ANDROID_DEMO_MAPPING.md`: mobile screen mapping and simulations.
- `SERVER_DEPLOYMENT_GUIDE.md`: server preparation and deployment caveats.

Environment files, credentials, caches, logs, local backups, and test screenshots are intentionally excluded. Voice regeneration requires your own ElevenLabs credentials; do not commit them. The PHP built-in server and shared demo login are for local demonstrations, not a public production deployment.
