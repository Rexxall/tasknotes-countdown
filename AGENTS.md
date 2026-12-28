# AGENTS.md

Constraints for anyone changing this repository, coding agents included. The README's *Development and verifying a release* section has the commands. This page lists what the code does not tell you on its own.

Keep the repository root to what a visitor or a tool needs there: source in `src/`, tests in `tests/`, scripts and tool configuration in `tools/`, documents in `docs/`.

## A change is done when

- `npm run lint`, `npm test`, `node tools/docs-sync.mjs --check` and `npm run build` all exit 0 with no warnings. These are the CI steps, on Node 20 and 22.
- `git diff --exit-code -- styles.css manifest.json` is clean after the build. CI fails otherwise.
- A new test file is added to `testNames` in `tests/run-tests.mjs`. The runner does not discover tests by itself.

## Files you do not edit by hand

- `styles.css` is built by `src/styles/build.mjs` (`npm run styles`; `npm run build` runs it first) from `src/styles/apple-kit.css`, `src/styles/ap-helpers.css`, `src/styles/plugin.css` and `src/styles/ap-signature.css`. Put this plugin's rules in `src/styles/plugin.css` and commit the rebuilt `styles.css` with it.
- `src/styles/ap-signature.css` is the same file in several plugins. Do not edit it here.
- `tests/v050/` is a frozen copy of the 0.5.0 logic. `tests/parity.test.ts` compares the current code against it; do not update the copy to make a test pass.
- `assets/readme/` images are made by a script outside this repository. Leave them to the maintainer.
- README text between `<!-- DOCS-SYNC:START key -->` and `<!-- DOCS-SYNC:END -->` comes from `manifest.json`. Run `node tools/docs-sync.mjs` instead of editing it.
- `main.js` is build output and ignored by Git.
- The `demo/` scripts build a demo vault in the home folder, download TaskNotes and open a separate Obsidian window. They are not part of CI; do not run them to check a change.

## Mobile

- `isDesktopOnly` is `false`: the plugin runs on phones. Use only the Obsidian API. No Node or Electron modules (`fs`, `path`, `child_process`, `electron`), no `require`.

## TaskNotes and user data

- Tasks are read only through the TaskNotes runtime API, `apiVersion` 1 (`src/tasknotes.ts`). Check the version and `hasCapability` before using anything new, and show a notice instead of failing when TaskNotes is missing, off or too old. Never read or write task files directly.
- All views share one `tasks.list` call per change, behind the debounced `refreshSoon` in `src/main.ts`. A new view reads that shared index; it does not call `tasks.list` itself.
- The Bases view reads properties through Bases and must keep working while TaskNotes is disabled.
- No network requests. The plugin writes only three kinds of file, and only when the user asks: `Countdown.base`, sample notes in `Countdown sample/` (marked `sample: true`, never over an existing file) and a share image when the clipboard refuses it. Task notes are never modified.
- The clipboard is only written, when the user presses share, and never read.
- A new kind of read or write also goes into the *Privacy and what the plugin touches* section of every README.

## Startup and responsiveness

- `onload` registers commands, views and settings only. Connecting to TaskNotes waits for `workspace.onLayoutReady`.
- Timers run only while needed: the two-second check for TaskNotes runs only while a panel shows the "TaskNotes is not there" notice. Register timers and events with `registerInterval` and `registerEvent`, so unloading cleans them up.

## Interface

- Colours, radii and spacing come from Obsidian's CSS variables; `src/styles/plugin.css` has no fixed colours. The share image uses the theme's colours too.
- Keep animations off under `prefers-reduced-motion: reduce`.
- Nothing opens a modal or a new tab on startup or after an update. Sample tasks are created only after the user confirms.

## Language

- Every user-facing string is a key in the `T` table in `src/i18n.ts`, with `en`, `zh` and `ja` text. Add all three.
- The README exists in English, Chinese and Japanese (`README.md`, `README_zh.md`, `README.ja.md`). Change all three together.

## Releases and privacy

- The maintainer releases. Do not change the version in `package.json`, `package-lock.json`, `manifest.json` or `versions.json`, add a version section to `CHANGELOG.md`, create a tag or push. Pushing a tag publishes a release.
- No absolute home paths, real names or real task content in code, tests or screenshots. Sample tasks are made up.
