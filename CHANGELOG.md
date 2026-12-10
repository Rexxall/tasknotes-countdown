# Changelog

## Unreleased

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
