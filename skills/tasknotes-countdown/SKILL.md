---
name: tasknotes-countdown
description: Display countdowns and remaining work for TaskNotes deadlines in Obsidian. Use when asked for the next due task, a countdown in a daily note or Base, or an image of the nearest deadline.
---

# TaskNotes Countdown

The sidebar and note blocks show open deadlines and their linked steps. A Bases view can also count down dates stored in note properties.

## Before you start

Keep Obsidian Desktop 1.12.7+ running with the target vault open. Use the 1.12.7+ desktop installer for the CLI. Enable **Settings → General → Command line interface** and install and enable **TaskNotes Countdown** in that vault. From the vault directory, run:

```sh
obsidian commands filter=tasknotes-countdown
```

Check the output for the command ID before invoking it. The CLI can report an error with exit status 0. If the app cannot be reached or the ID is missing, resolve that first.

For the sidebar, note blocks and plans, enable TaskNotes 4 with runtime API v1 and the `tasks.read`, `catalog.read` and `tasks.events` capabilities. Enable the core Bases plugin to display a `.base` file. Its date-only view can read note properties while TaskNotes is off.

## Commands

| Run                                                           | Note or selection | What happens                                                                                                                                                                    |
| ------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `obsidian command id=tasknotes-countdown:open-next-deadlines` | Any               | Reveals the right sidebar with upcoming deadlines. No dialog.                                                                                                                   |
| `obsidian command id=tasknotes-countdown:open-countdown-base` | Any               | Opens Countdown.base in the TaskNotes views folder. Creates the folder and file when missing, without a dialog.                                                                 |
| `obsidian command id=tasknotes-countdown:create-sample-tasks` | Any | Opens a confirm dialog, then writes made-up dated notes (`sample: true`) into `Countdown sample/`, skipping names that exist, and opens `Countdown sample.base`. With TaskNotes it adds one deadline with two estimated steps and reveals the sidebar. Needs the core Bases plugin to show the base. |
| `obsidian command id=tasknotes-countdown:share-next-deadline` | Any               | Available only when the loaded, filtered main list contains a non-overdue deadline. Copies the nearest one's PNG, or saves an attachment if clipboard writing fails. No picker. |

## Files and formats

**Task notes.** Countdown reads tasks recognized by TaskNotes. Check the vault's tag or property identification rule and field mappings before creating a note. With default tag identification, an approved new note at `Tasks/Exhibit opening.md` could contain:

```yaml
---
tags: [task, exhibit]
status: open
due: 2030-05-09
---
```

Use a future due date for a sharing test. Completed and archived tasks are excluded from the sidebar. A separate step note can link to the parent through its own frontmatter:

```yaml
---
tags: [task]
status: open
projects: ["[[Tasks/Exhibit opening]]"]
timeEstimate: 45
---
```

Estimates are in minutes. The plan subtracts tracked time. The sidebar and the Countdown view open with Today: open estimated work earliest finish day first, the minutes each piece gets today within *Hours a day for deadlines*, and the hours to spare or short for each; it stays hidden until some task has an estimate. Hours left are the steps' estimates added up, unless the setting *Count the deadline’s own estimate if larger* is on. A matching context, tag or status can mark a step as waiting (default marker `waiting`). Work with an open TaskNotes finish-to-start dependency comes after the task it waits for; if that one has no estimate or is waiting, the row says *Depends* instead of hours to spare. A repeating task counts time tracked since its last finished round and its next round's due date.

**Daily note or dashboard.** You can insert this fence directly in an approved Markdown note. Open its Reading view to see the result.

````markdown
```tasknotes-countdown
limit: 3
tags: exhibit
```
````

Both lines are optional. A block defaults to three entries and the sidebar's tag filter. A positive integer limit is capped at 20. Tags accept commas or spaces and include matching subtags.

**Bases and images.** The generated file defaults to `TaskNotes/Views/Countdown.base`; its folder follows TaskNotes' “Open tasks view” mapping. It includes the task filter and mapped due and status fields. For an existing Base, a minimal view entry under `views` is:

```yaml
views:
  - type: tasknotes-countdown
    name: Exhibit deadlines
    dateProperty: note.due
    statusProperty: note.status
```

The image command exports a 3:4 PNG. When saved as an attachment its name resembles `countdown-Exhibit opening-2030-05-02.png`; the suffix date is the day the card was made.

## Safety

Confirm before adding or editing task notes, creating sample tasks, inserting a block, creating the Base, or replacing the clipboard. The share command acts on the nearest eligible item regardless of which note is open. Check its title in the sidebar first. Keep the image in the user's vault or clipboard unless separately asked to send it. Leave plugin `data.json` and credentials alone. Never delete tasks to change what the countdown shows.

## Check it worked

Look for the task's title and due date in the right sidebar or its filtered note block. If missing, check task recognition, due date, completed status, archive state and tag filters. For the Base, check the open file's view type and mapped properties. For an image, check the copy notice or the attachment path in the save notice.
