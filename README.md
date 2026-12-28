<p align="right"><a href="README_zh.md">中文</a> · <a href="README.ja.md">日本語</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.png">
  <img src="assets/readme/hero-light.png" width="100%" alt="TaskNotes Countdown: split-flap digits showing 04 days left above the nearest deadline card: Graduate application - Tokyo, 4 days left, 88% of the time gone, 1.5 h a day.">
</picture>

<p align="center">Give each step an estimate and say how many hours a day you have. It adds up the work left across every deadline, tells you what to do today and names the first step that will not fit.</p>

<p align="center"><a href="https://community.obsidian.md/plugins/tasknotes-countdown"><b>Install from Obsidian</b></a> · <a href="https://rexxall.github.io/tasknotes-countdown/">See how it works</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/demo-dark.svg">
  <img src="assets/readme/demo-light.svg" width="100%" alt="Three steps in TaskNotes Countdown: Today lists what to work on first across every deadline and marks the one that will be 13 hours short; the nearest deadline with days left, time gone and hours a day; the next 7 and 30 days in order.">
</picture>

## Start in three steps

1. Install **TaskNotes Countdown** from *Settings → Community plugins → Browse* and enable it.
2. Click the hourglass in the ribbon, then **Try it with sample tasks** (or run **Create sample tasks**). Dated notes alone give you the countdown: made-up notes go into `Countdown sample/` and open in a Countdown base.
3. TaskNotes adds the hours plan: with [TaskNotes](https://github.com/callumalpass/tasknotes) 4 or later, make each step a subtask of its deadline (its `projects` links there) and give it a time estimate.

**Needs** Obsidian <!-- DOCS-SYNC:START min -->1.12.2<!-- DOCS-SYNC:END -->+ with the core **Bases** plugin, desktop or mobile; TaskNotes 4 or later for the sidebar list, status bar and plans. **Costs** nothing: no account, no network, and it never changes a task.

## Everything else

<details>
<summary><b>Use it from your AI agent</b></summary>

[`skills/tasknotes-countdown/`](skills/tasknotes-countdown/) contains the commands and file formats your agent can use.
Copy the folder into `~/.claude/skills/` for Claude Code or `~/.codex/skills/` for Codex.
Enable **Settings → General → Command line interface** in Obsidian Desktop.

</details>

<details>
<summary><b>Something not working?</b></summary>

Something not working? When TaskNotes is missing, turned off or older than version 4, the sidebar says so and offers a button to fix it; *How it reads TaskNotes* below explains what it needs. For anything else, press **Report a problem** at the bottom of **Settings → TaskNotes Countdown**, or [open a bug report](https://github.com/Rexxall/tasknotes-countdown/issues/new?template=bug.yml) yourself. The button fills in the plugin and Obsidian versions, the operating system name and the TaskNotes version (if installed). Add the steps to reproduce the problem.

</details>

<details>
<summary><b>Every feature</b></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/countdown-dark.png">
  <img src="docs/screenshots/countdown-light.png" width="100%" alt="The Countdown base and the Next deadlines sidebar, both opening on Today.">
</picture>

- **Today, across every deadline.** At the top of the sidebar and the Countdown view: what to work on first today and for how long, earliest due first (to the hour, so a 10:00 deadline comes before one at 18:00), and the first piece of work that cannot fit, with how many hours it is short. One line says how many hours a day would finish everything on time, against the hours you have. Each deadline's own pace can look fine while together they need more than the day has; this is where you see it. Each row says how many hours it has to spare or how many it is short. Work that gets no time today shows the day it should be finished by; waiting steps follow as *Chase* rows. Time already tracked today on these deadlines comes off today's hours. The buffer only moves the plan earlier; work past its real due time is marked overdue, never on time, and does not make other work late. A step shared by two deadlines counts once and goes by the earlier one that can still be met. An open panel updates itself when a figure on it changes, and only then. Nothing is moved or rescheduled: it is worked out again from your estimates every time you look. Today appears once some work you can do now has a time estimate; steps you are waiting on do not count.
- **What has to come first, and repeating tasks.** Work that waits for another task in TaskNotes (its *blocked by* dependencies, finish to start) comes after it, gets hours today only once that task can be finished today, and says *After …* until then. If that task has no estimate, or waits on someone else, the row reads *Depends* instead of hours to spare. A repeating task counts only the time tracked since the round you last finished, and is counted down to its next round, not to the one already done.
- **Work left and the pace it needs.** Under the nearest deadline: steps left, hours left and how much a day that means. Hours left are what the steps' estimates add up to; turn on *Count the deadline’s own estimate if larger* to count a larger estimate on the deadline itself, with the rest shown as work not split into steps yet. It turns orange (*Tight*) when the pace is more than the hours you said you can give.
- **When each step must start.** Until Today is showing, the nearest deadline lists its open steps, each with a latest start day: its due date, minus a buffer, minus the days its remaining work needs. Steps that should start today, or should already have started, are marked. Once Today is showing, the card leaves out the steps Today lists and keeps the rest, such as steps without an estimate.
- **Waiting on others.** Steps marked as waiting (a context, tag or status; `waiting` by default), such as a reply from the landlord, get their own list with how many days you have been waiting, so you know whom to chase.
- **How much time is gone.** A thin bar from the start (the scheduled date, or the day the task was created) to the deadline: *71% of the time gone*.
- **Finished early.** Deadlines you closed in the last three days stay in the sidebar for a moment: *3 days early*, *On the day*, or *2 days late*.
- **Share as an image.** The share button on the nearest deadline (or the command *Share next deadline as image*) draws a 3:4 card in your theme's colours and copies it, ready for a chat or a post. Where the clipboard takes no images, as on phones, it is saved as an attachment instead.
- **Visible without opening anything.** The next deadline sits in the status bar. Put a `tasknotes-countdown` block in your daily note template and every daily note shows the nearest few.
- **Countdown view for Bases.** In any `.base`, switch the view to *Countdown*. The nearest deadline is large with its plan; subtasks fold into their deadline; the rest is grouped into Overdue, Waiting on others, Today, Next 7 days, Next 30 days and Later. A base's own *Group by* is kept.
- **Next deadlines in the sidebar.** Open it from the hourglass in the ribbon or the command *Open next deadlines*. Limit it to tags such as `exam` and `deadline`; subtasks come along with their deadline. When the list stops at its limit, it says how many more there are and opens the countdown base.
- **Two looks.** *Standard* follows your theme. *Journal* sets the panels on paper with a serif title, letter-spaced section labels and, in the sidebar, a figure number; buttons keep your theme's accent colour. *Serif numbers* sets the big countdown number in a serif italic.
- **Read-only, and nothing to lose.** The plugin never changes a task and stores nothing of its own beyond settings. Clicking opens the task note.
- **Follows TaskNotes.** Completed statuses, the default status, the archive tag, the task tag or property, and renamed fields come from your TaskNotes settings.
- **Light at startup.** Nothing is read while Obsidian starts. Tasks are read once after TaskNotes reports its cache is ready, then once per change, and every view draws from that one read.

</details>

<details>
<summary><b>Getting started in detail</b></summary>

1. Install and enable TaskNotes (4 or later) and turn on the core **Bases** plugin.
2. Run **Create or open countdown base**. It writes `Countdown.base` into the folder TaskNotes keeps its views in (by default `TaskNotes/Views`) and opens it. An existing file is opened, never overwritten.
3. Or add a *Countdown* view to any base you already have. View options: date property, status property, how many days count as close, and whether to show completed tasks.

**How subtasks are found.** A task is a step of a deadline when its `projects` link to that deadline's note, which is how TaskNotes records subtasks. Give steps a time estimate in TaskNotes to get hours and start days; without estimates you still see the steps and the countdown. A step with an estimate counts as one piece of work; steps inside it that are due sooner get their own row and come off its estimate. Tasks that link to each other in a circle are listed as separate deadlines.

**In a daily note:**

````markdown
```tasknotes-countdown
limit: 3
tags: exam, deadline
```
````

Both lines are optional; without them the block uses the sidebar's tags and shows three deadlines.

</details>

<details>
<summary><b>Settings</b></summary>

| Setting | Default | Notes |
|---|---|---|
| Only these tags | empty (every task) | Sidebar only. Comma-separated; nested tags match (`exam` matches `exam/toefl`). |
| Tasks in the sidebar | 6 | |
| Highlight within days | 3 | Closer deadlines turn orange. Bases views have their own option. |
| Show the next deadline in the status bar | on | Click it to open the sidebar. |
| Serif numbers | off | The big countdown number in a serif italic. |
| Look | Standard | *Journal*: paper, serif title, letter-spaced labels, figure number. |
| Hours a day for deadlines | 3 | Used for Today, the pace and the start days. |
| Buffer days | 1 | Each step is planned to finish this many days early. |
| Waiting marker | `waiting` | A context, tag or status that means you are waiting on someone. |
| Count the deadline’s own estimate if larger | off | On: when a deadline's own estimate is larger than its steps' estimates, the difference is added, so the hours on the card and in Today go up. |

</details>

<details>
<summary><b>Privacy and what the plugin touches</b></summary>

No network requests. Nothing leaves your vault. The plugin writes only three kinds of file, and only when you ask: `Countdown.base` when you run that command, the made-up notes in `Countdown sample/` (each marked `sample: true`, never overwriting a file) after you confirm *Create sample tasks*, and a share image when the clipboard cannot take it.

**Clipboard:** only written, never read, and only when you press share.

**Report a problem** in settings opens GitHub's issue form in your browser with only the plugin and Obsidian versions, the operating system name and the TaskNotes version (if installed) in the link.

</details>

<details>
<summary><b>How it reads TaskNotes</b></summary>

The sidebar, status bar, note blocks and plans use the [TaskNotes runtime API](https://github.com/callumalpass/tasknotes/blob/main/docs/javascript-api.md) (`apiVersion` 1): `tasks.list` (one call per change, shared by every view), `catalog.statuses`, `settings.snapshot`, and the task and lifecycle events. Subtask links are resolved with Obsidian's link resolver. It checks the version and capabilities first and shows a notice instead of failing when TaskNotes is missing, off or too old, with a button to install or turn it on; a panel showing that notice picks TaskNotes up within a few seconds of it being turned on (with no panel open, within a minute). The Bases view reads note properties through Bases itself, so its countdown keeps working while TaskNotes is disabled; plans and waiting lists need TaskNotes.

</details>

<details>
<summary><b>Language and themes</b></summary>

English, Chinese and Japanese, following Obsidian's language. Colours, radii and spacing come from your theme's variables; light and dark mode both work, and the share image uses your theme's colours.

</details>

<details>
<summary><b>Development and verifying a release</b></summary>

```bash
npm install
npm run build   # styles + type check + bundle
npm test        # dates, plans, start days, waiting, time gone, finished early, card text, labels, note block, starter base, sample tasks, Today, dependencies, repeating tasks, panels against a stand-in Obsidian
npm run lint    # Obsidian community directory rules, warnings fail
```

A demo vault with only TaskNotes and this plugin, and made-up tasks dated relative to today:

```bash
tools/demo/reset.sh            # rebuild ~/Obsidian/TaskNotes-Countdown-Demo from scratch
tools/demo/open.sh --lang en   # open it in a separate Obsidian instance (en, zh or ja)
tools/demo/shots.sh docs/screenshots
```

The README hero images (`assets/readme/hero-*.png`) and demo animations (`assets/readme/demo-*.svg`) are made by a script kept outside this repository; nothing in this repository rebuilds them.

`reset.sh` downloads TaskNotes 4.16.1 from its GitHub release on first run and only deletes a folder that carries its `.tnc-demo` marker.

Releases are built by GitHub Actions from a version tag, with build provenance attested. To check a download:

```bash
gh attestation verify main.js --owner Rexxall
```

Changes are listed in [CHANGELOG.md](CHANGELOG.md).

</details>

[MIT License](LICENSE)
