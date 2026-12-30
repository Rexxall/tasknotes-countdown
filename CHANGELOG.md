# Changelog

## 0.6.1

- Only tasks that finish after their own due time are marked late. Work that waits for a late task is on time when its own date allows it, and as few tasks as possible end up late.
- On the same day, a deadline with a time comes before those without one.
- A repeating task with no round left holds nothing up.
- An open step of a finished deadline stays listed, and a step moved to another folder opens at its new place.
- A project link with a bare `%` no longer stops the refresh.
- Settings that cannot be read are never overwritten: the file is copied first, and your settings come back when the file is whole again.
- New bases and samples keep mapped property names that have spaces or signs in them.
- The settings toggles of other plugins are no longer restyled.

## 0.6.0

- **Open panels keep up with the clock.** The sidebar, the Countdown view and note blocks update when a figure on them changes, and only the blocks that changed are replaced. Work that has run out of time no longer says it is on time.
- **Today follows dependencies.** Work blocked by another TaskNotes task (finish to start) comes after it, gets hours today only once that task can be finished today, and says *After …* until then. When that task has no estimate or waits on someone else, the row reads *Depends* instead of hours to spare.
- **Repeating tasks count one round at a time.** Time tracked in earlier rounds no longer eats up the estimate, and a finished round no longer shows as overdue.
- A step due sooner than the estimated step it belongs to now has its own row in Today, and its time is counted once.
- A step shared by an overdue deadline and one that can still be met is planned by the one that can still be met.
- Work that cannot be done in time says how much will be left undone at its due time, not "1 min short".
- The card and Today work out the pace the same way, to the hour, and both take off the time already worked today.
- Tasks that link to each other in a circle are listed as separate deadlines instead of disappearing.
- With *Count the deadline’s own estimate if larger* on, the order of a base's rows no longer changes the result.

## 0.5.2

- **A step shared by two branches of a deadline is counted once** with *Count the deadline’s own estimate if larger* on. Its whole estimate comes off the deadline, only the time left is planned, and ticking it off no longer adds hours back.
- **Report a problem** in settings opens the bug form on GitHub with the versions of the plugin, Obsidian and TaskNotes and the name of your system filled in. Nothing from your tasks is sent.
- When a running TaskNotes is too old, the sidebar asks you to update it.

## 0.5.1

- **Today plans to the hour.** Work is ordered by its due time, not only its due day, so a deadline at 10:00 comes before one at 18:00 the same day even when the later one is shorter. Open panels redraw on their own at the next moment the picture changes by the clock alone (a due time, the end of a buffer, the last minute work still fits, midnight), and once a minute while a timer runs; nothing polls faster.
- *Buffer days* are a wish, never a wall. Whether work can still be on time is decided by real due times only, across all the work at once, marking as few pieces late as any order of work could. Buffers are then kept for as many of the earliest pieces as still fit round the clock and in your hours a day; the line on top, each row and today's hours follow that one plan. A deadline tomorrow is never called too late today, and the line on top never asks for 24 hours a day. A deadline tomorrow morning is never called too late today, and the line on top and the rows no longer disagree.
- Work already past its due time shows *Overdue* in Today and never counts as on time. Work that can no longer fit before its due time, overdue or not, is set apart: it does not make other work late, and the line under Today first says how many can no longer be on time, then what the rest needs a day. Today's hours go first to the work that can still be on time, then to the rest.
- A step dated after its own deadline is planned by the deadline's date, so Today and the card no longer disagree about how tight it is. A step shared by two deadlines is one piece of work, planned by the earlier of the two.
- Steps stay one level deep, as in 0.5.0, and Today plans everything 0.5.0 did with the same minutes. One addition: a listed deadline inside another that has no estimate of its own is planned through its own steps, so estimates there are no longer lost. A deadline with no date of its own is planned by the deadline it belongs to, not by a finished one it also links to.
- Time tracked today on the dated tasks in view and on their steps, finished or not, comes off today's hours, so a deadline finished this morning no longer leaves its hours to be handed out again. A running timer counts up to now, both in today's hours and in the work left, wherever it sits in the task's entries. Today never hands out more minutes than are left before midnight, on days of 23 or 25 hours too. Today's entries count in whatever order they are listed, including time on open steps of a deadline finished earlier. Reading time is as quick as in 0.5.0: TaskNotes' total is used as is, and only today's entries are read.
- While Today is showing, the nearest deadline's card still lists the steps Today does not, such as steps without an estimate. Waiting steps without a date of their own can be chased in a base that lists only dated notes. In 0.5.0 these could disappear.
- With *Count the deadline’s own estimate if larger* on, time tracked on a step, a finished step, or work found under a step without an estimate no longer comes back as work not split into steps yet.
- Today's time tiles show exact minutes (`1h15`), so they add up to the hours Today gives out, and each row's spoken label says the same minutes. A date-only deadline's tile names its last day, not the day after. The load meter no longer reports a value above its maximum to screen readers.
- *Open the sample countdown* opens only the base *Try it with sample tasks* wrote (by name and content), and only while a note marked `sample: true` is left. Any other `.base` in `Countdown sample/` is yours and is left alone; if one of your files has the sample base's name, creating the samples says so instead of opening it.
- The two-second check for TaskNotes runs only while a panel shows its notice, stops as soon as the last such panel closes, and every open notice follows TaskNotes from not installed to installed but off.
- Removed the old script for the README art and demo GIFs; it no longer made the images the README uses.
- **Corrections to the 0.5.0 notes.** Today does not appear for any time estimate: it needs estimated work you can do now, so an estimate only on a step you are waiting on does not bring it up. The card and Today do not always show the same hours: Today leaves out steps you are waiting on. The two-second check kept running after the panel closed, not every step moved into Today, and the sample button opened any `.base` in `Countdown sample/`; all three are fixed above.

## 0.5.0

- **Today, across every deadline**: the sidebar and the Countdown view open with what to work on first today and for how long (earliest finish day first, within *Hours a day for deadlines*), the first piece of work that cannot fit with how many hours it is short, and how many hours a day finishing everything on time would take. Work that gets no time today shows the day it should be finished by. Waiting steps follow as *Chase* rows. Read-only: nothing is moved or rescheduled. Today appears once at least one task has a time estimate.
- New setting **Count the deadline’s own estimate if larger**, off by default. On, a deadline's own estimate counts when it is larger than its steps' estimates, and the rest shows as work not split into steps yet; the card and Today use the same figure. Off, hours left stay as in 0.4.0: what the steps add up to.
- When TaskNotes is missing or off, the panel offers to install it or opens community plugins. While a panel is showing that notice it checks every two seconds, so it picks TaskNotes up within a few seconds of it being turned on; with no panel open it still connects within a minute, as before.
- While Today is showing, the nearest deadline's card no longer lists its steps: they are in Today, and the card keeps its pace line.
- The first three waiting steps move into Today as *Chase* rows, so the *Waiting on others* list below shows only the rest.
- When the sidebar list stops at its limit, it says how many more there are and opens the countdown base.
- Once the sample tasks exist, the empty panel's button opens them (*Open the sample countdown*) instead of offering to create them again.
- Today's footnote says which tasks it leaves out: *2 deadlines without an estimate are not counted*.
- The README and the update notice say TaskNotes 4 or later; TaskNotes 5 works. Added a Japanese README.

## 0.4.0

- **Try it with sample tasks**: an empty panel (or the command *Create sample tasks*) writes a few made-up notes dated from today into `Countdown sample/` after one confirm, and opens their countdown. Existing files are never overwritten. With TaskNotes, one deadline has two estimated steps so the hours plan shows.
- **Serif numbers** in settings: sets the big countdown number in a high-contrast serif italic (Didot, falling back to Georgia). Off by default.
- **Look** in settings: *Standard* or *Journal*. Journal sets the panel on paper with a serif title, small-caps section labels with two short red strokes and a figure number; buttons and bars keep your theme's accent colour.
- Dialogs set their own text colour so dark themes keep them readable, the chosen option in a segmented control stands out in dark themes, and the plan line is separated by space instead of a rule.

## 0.3.2

- Release files are now built by GitHub Actions with a signed build provenance attestation.
- Finished tasks use a plain strikethrough, which every supported Obsidian version renders the same way.

## 0.3.1

- On phones and tablets, a row you tapped no longer stays highlighted. Hover highlights apply only on devices with a pointer.

## 0.3.0

- First public release. Countdown view for Bases and a Next deadlines sidebar for TaskNotes due dates, with steps left, the pace a day, when each step must start, and who you are waiting on.
- Time-gone bar, a short "finished early" moment, a share image, the next deadline in the status bar, and a `tasknotes-countdown` block for daily notes.
