# Changelog

## 1.6.0

- **Install with one line.** `install.ps1` and `install.sh` find the board, help with the network address, check the download, fall back to
  the small package and open the camera in the browser. Nothing has to be cloned or downloaded first.
- **Models for any job.** Up to four *whole-picture* classifiers (gate open, lamp red, shelf empty) run beside the detector or without one,
  each with its own pace and its own spot in the picture. The new rule type *State change* reports them.
- **Rules that fit.** Up to eight conditions (all / any; contains, starts with, more than, less than), a minimum certainty and a weekly
  schedule per rule. Old rules keep working. After going back to 1.5.1 check your rules: that version ignores conditions edited in 1.6.
- **External triggers.** `POST /api/trigger` turns a door contact, a script or Home Assistant into an event with picture, recording and
  messages.
- **Relay with WebRTC and QUIC.** Ready-made MediaMTX settings and download scripts in `relay/`. The EdgeAI server now registers PicoCam's
  streams under their real addresses and can log in to cameras (`EDGEAI_CAMERAS`).
- **Web page:** zones can be drawn with a finger, unsaved changes are no longer lost silently, controls have names for screen readers,
  better contrast, player buttons visible on touch screens, a light theme if your system uses one, *Copy* works over plain HTTP, clearer
  empty and error states.
- **Security, camera:** malformed network requests could stop the camera from answering, model packages were not checked strictly enough,
  and large uploads were stored before the login was checked. A damaged account file now locks the camera instead of offering a new
  activation, and a new password signs out the other sessions of that account. **Please update.**
- **Security, EdgeAI server:** other websites can no longer change data when no key is set, the picture folder cannot be listed, wrong API
  keys are slowed down, idle connections are closed, formulas in CSV exports are neutralised, and Go 1.26.12 fixes known problems in its
  standard library.
- **Data:** an unreadable SD card is no longer mistaken for an empty one. Formatting a card keeps the recording mode. Repeated deliveries
  are counted once. Seeing a deleted person again no longer breaks the request. Settings that cannot be saved say so.
- **Dashboard of the camera** starts with one plain line: everything works, or what needs attention and where to fix it.
- **Erase everything** (*System > Maintenance*) for a camera you give away. The setup wizard asks whether SSH and ADB should stay on and
  says when the SD card is missing.
- **ONVIF:** recorders can now change resolution, frame rate and bitrate. Recorded logins cannot be used again later.
- **EdgeAI dashboard:** new pages for alerts (rules, channels, history) and settings (keys, storage time, backup, sign out). Cameras can be
  required to identify themselves with a key.
- **Changed:** `?token=` in an address accepts API keys only, no login sessions.
- **Dependencies:** `npm audit` is clean for both web pages. The camera page no longer needs the Preact build plugin, which pulled in an
  HTML parser with known problems (build machines only).
- **Good to know:** the event list is limited by memory: 5,000 / 10,000 / 20,000 events on boards with 64 / 128 / 256 MB.

## 1.5.1

- **The live view is now checked in a real browser on every change,** and CI runs that check: Reconnect opens exactly one
  connection per click, a dropped connection is retried by itself instead of every 2 seconds forever, the status badges stay
  below the picture instead of over the camera's own timestamp, and the page title keeps to one line on a phone. Both bugs
  were reported by users and fixed in earlier releases; this check catches a change that would bring either one back.
- **Security, EdgeAI server:** the live socket only accepts a page served by the server itself, so a website you happen to
  have open can no longer read your detections with their pictures and plates. The event upload that cameras use takes at
  most 16 MB per request, so one request can no longer fill the disk, and a webhook that keeps failing no longer writes its
  token into the log.
- **Security, camera:** a broker announcing a 256 MB MQTT packet used to make the board allocate it; a packet over 1 MB now
  drops the connection. Nothing else changes on the camera.
- **Dependencies:** Vite 8, the React plugin, react-router 7, Tabler 3.50 and current Go modules, so `npm audit` is clean for
  the dashboard and the camera's web UI keeps only five moderate advisories, all in build-time CSS parsing. These are build
  machines only; nothing new is shipped to the camera.

## 1.5.0

- **Power-cut safe SD card.** On boards that boot from a microSD card the system partition is now read-only from power-on, so
  pulling the power can no longer damage the operating system. Recordings and event pictures get their own partition in the
  part of the card the Luckfox image left unused (it used only about 7 GB of a 32 GB card). That partition is checked and
  repaired at every start. The installer sets this up by itself and restarts once. *System > Maintenance > Power-cut
  protection* switches it off and on.
- **Less wear on the card:** with recording off, the card now sees no writes at all. Settings are written only when you save
  them, and logs stay in RAM.
- **Cards set up by an earlier test build**, where the system partition fills the whole card, keep working as before. The
  Storage page explains how to re-flash for the new layout (docs/INSTALL.md, "Power-cut safe SD card").
- **Leaner and safer:** the vendor time daemon (PicoCam keeps the clock itself) and the telnet server (root login in plain
  text) are switched off, which frees about 1 MB of RAM. `uninstall.sh` puts everything back.

## 1.4.1

- **Fixes the board freezing with 1.4.0** (no blinking light, "USB device not recognized" on the PC). The RGA on the RV1103/RV1106 has
  no MMU and can only read pictures in media memory; 1.4.0 handed it the AI's copy of the frame in ordinary memory, the kernel driver
  failed and damaged kernel memory, and the board locked up shortly after start. The AI picture now goes into a media-memory buffer
  the RGA can read, so RGA preprocessing works and takes about 1 ms (AI thread CPU about 2% instead of 12% on the CPU path). When no
  media memory is free for it, the AI prepares the picture on the CPU, and AI & Analytics says why.
- **Installer:** no longer reports "0 MB free" and stops when the storage name is long enough for `df` to wrap its line. The deploy
  scripts and `doctor.sh` read free space the same way.
- **Picture right away:** RTSP players, NVRs and the web live view now get their first picture in about 0.1 s instead of waiting up
  to 2 s for the next keyframe. The sub stream's encoder refused the immediate keyframe request and the error went unnoticed.
- **Less CPU per frame:** the RGA also copies the AI's frame out of the capture buffer (checked once, CPU fallback), and the exposure
  statistics take a quarter of the time they did. The capture thread now needs about 3.5 ms of its 66 ms per frame.
- **Dashboard:** NPU load is shown again (it was read from a place these boards don't have), with new tiles for the RGA, PicoCam's own
  CPU share, the CPU clock and the capture thread. The load average is explained: about ten idle Rockchip driver threads always
  count towards it, so it is not CPU use.
- **Time sync without DNS:** when the camera cannot resolve the NTP server, the log says so once instead of every 2 minutes, and
  retries slow down to every 30 minutes.

## 1.4.0

- **No more green picture or dead exposure after a settings change.** Saving Video & Audio settings, changing an AI model or a
  scheduled AI profile restarts the video; the camera's colour and exposure engine now restarts with it in the order the chip needs,
  so the picture comes back right instead of green with frozen exposure until a reboot.
- **Self-healing picture:** if the picture still turns green, exposure stops reacting, or the image processor stops answering, the
  camera restarts its video pipeline by itself (a few seconds' break, with growing pauses if it keeps happening) and records it in the
  audit log. Image > status shows the picture health. A video pipeline that fails to start no longer stays dead: the watchdog resets
  the board.
- **Steadier Smart Exposure:** corrections are judged only on pictures taken after the previous one took effect, a passing car or
  headlight no longer moves the whole scene, brightness is measured more finely, and the exposure boost no longer builds up at night
  (mornings no longer start over-exposed). Auto anti-flicker also switches off in bright daylight.
- **Manual white balance** no longer drifts with every slider move: the sliders scale the colours auto white balance had settled on.
- **Less RTSP delay:** a viewer that falls behind skips to a fresh picture once about 0.4 s is waiting (counting what the network
  stack holds too) instead of building up 2-3 s. For the lowest delay also set the player's own buffer low (VLC: Network caching 200 ms).
- **Faster AI on the same NPU:** the picture is scaled and converted for the model by the RGA 2D engine instead of the CPU, checked
  against the CPU result on first use, with automatic CPU fallback (`ai.preprocess`: `auto` or `cpu`). AI & Analytics shows the time
  spent preparing the picture and on the NPU.
- **On-screen text:** one switch turns off the timestamp and camera name together. Turning "Burn AI boxes into the sub stream" on or
  off no longer restarts the video, and the web live view no longer draws a second set of boxes on a sub stream that has them burned in.
- **Sign-in:** you are no longer logged out when the camera sets its clock (from NTP or the browser) after a reboot.

## 1.3.0

- **EdgeAI server: an API for your own application.** Every face and vehicle detection comes with its pictures (whole frame, cropped
  face, cropped plate, cropped vehicle), the person's name once saved, and the plate number with its validity and confidence. People,
  vehicles (one per plate, with owner, label and an allow/block flag), reports, per-camera timelines, CSV export and webhooks are
  available over REST. The full reference is in `docs/API.md`, and the server serves an OpenAPI spec at `/api/v1/openapi.json`.
- **Alerts:** rules send a message to Telegram, ntfy, email or any web address when a blocked plate or an unknown face is seen,
  at certain hours, or when a camera goes offline, runs hot or the server disk fills up. Each rule has a cooldown so one visitor is one alert.
- **Housekeeping:** automatic cleanup by age and by disk size (named people and labelled plates are kept longer), a backup download,
  an audit log of changes, and a call that erases a person or a plate completely.
- **Safer access:** several API keys with read-only or admin rights and an expiry, a sign-in page for the dashboard, expiring signed picture
  links, and a limit on wrong-key attempts. The server still starts open unless you give it `-api-key`.
- **Firmware:** the heartbeat to the EdgeAI server also reports temperature, CPU and NPU load, which the new health alerts use.
  Nothing changes on the camera when EdgeAI is off.

## 1.2.3

- **Docs:** the screenshots, banner and social preview show a real street photo instead of a drawn scene, so the AI boxes and plate
  reads look the way they do on a real camera. The photo is a Pexels stock image (credited in `NOTICE.md`), not PicoCam footage; its
  number plates are covered with fictional ones. No firmware or web UI changes.

## 1.2.2

- **Safer downloads:** the deploy scripts verify the download against the release's `SHA256SUMS`. Releases carry a build provenance
  attestation (`gh attestation verify picocam.tar.gz --repo anand34577/luckfox-picocam`).
- **Small flash:** the deploy scripts pick where to unpack by free space (`/userdata`, else RAM, else a clear message) instead of failing
  half way. The log kept in flash is now capped (30 lines per 5 minutes) and the known-good settings copy is only rewritten when it changed.
- **Tested end to end on a fake board in CI:** `deploy.sh` through a fake ssh into the installer, including the low-space fallback and the
  models-only path. `deploy.ps1` was checked against a fake ssh on Windows. Unit tests for the board detection and sensor limits.
- **Project hygiene:** bug and feature templates, pull request checklist, Dependabot for Actions and npm, private vulnerability reporting,
  `.editorconfig`, current Action versions, and a CI check that `VERSION`, `package.json` and this changelog agree.
- **Docs:** screenshots of the first-run screens, and the password rule (8+ characters, letters and digits).

## 1.2.1

- **Documentation rewritten for first-time users:** a step-by-step install and flashing guide (Windows, Linux, macOS notes, USB driver, SPI NAND /
  eMMC / SD), a user guide with pictures of every page, an FAQ, a troubleshooting guide, and pages on connecting other software, AI models and
  boards. The same pages are published to the project wiki.
- **Releases are built by GitHub Actions.** Pushing a version tag builds the firmware and web UI from source at pinned SDK revisions, runs the
  tests and publishes `picocam.tar.gz`, `picocam-lite.tar.gz`, `picocam-models.tar.gz` and `SHA256SUMS`.
- **Easier install:** the deploy scripts need one password prompt, ignore stale SSH host keys, check the download, and explain every failure in
  plain words. `deploy.sh --models` / `deploy.ps1 -Models` add the ready-made AI models to a lite install.
- **`doctor.sh` on the board:** a self-check that names the likely cause of a problem, plus `reset-password` and `factory-reset` recovery commands.
- **Installer fixes** found by simulating it on a fake board: installing the lite package no longer fails; the patched vendor launcher is
  syntax-checked before it replaces the original; the Ubuntu image is refused with an explanation; a missing device-tree file no longer aborts it.
- **UI:** the phone header no longer squeezes the page title; System > Overview shows memory and boot flash; a demo mode (`npm run mock`) shows the
  web UI without a board.
- Demo screenshots, banner and social preview are generated from made-up data; no real footage is in the repository.

## 1.2.0

- **Boards:** run-time detection of chip, RAM, boot flash, Ethernet/Wi-Fi and camera module; one package for the whole Pico family
  (docs/BOARDS.md). Resolution limits and choices follow the sensor, the SD slot is found via sysfs, media-memory sizes follow the RAM.
- **SPI NAND:** event pictures stay in RAM without an SD card (opt-in for flash); an update checks free space and can drop the
  rollback copy; the installer sizes the install to `/oem` and there is a `-lite` package without models.
- **Network:** the USB link address (default 172.32.0.93) can now be changed in the UI, with the 60 s confirm-or-revert safety.
- **Installer:** preflight checks, read-only `/etc` fallback (start from the launcher hook), no scp needed, `deploy.sh` for
  Linux/macOS/WSL, `deploy.ps1` downloads releases; both stream the package over SSH.
- **UI fixes:** *Reconnect* in live view no longer loops forever; the status badges no longer cover the camera's time overlay.
- A wrong-chip `.rknn` model now produces an explanatory error; `convert.py --platform` is validated.
- Repo prepared for open source: MIT licence, CI, docs; real-world sample footage removed from the tree.

## 1.1.0 and earlier

See the git history.
