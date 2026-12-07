# Changelog

## 0.4.0

- **Try it with sample tasks**: an empty panel (or the command *Create sample tasks*) writes a few made-up notes dated from today into `Countdown sample/` after one confirm, and opens their countdown. Existing files are never overwritten. With TaskNotes, one deadline has two estimated steps so the hours plan shows.
- The big countdown number is set in a high-contrast serif italic (Didot, falling back to Georgia). Turn it off with *Serif numbers* in settings.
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
