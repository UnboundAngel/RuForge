# Recap redesign: The Paste-Up

Status: draft. Look and slide list approved by Angel on 2026-12-25; the rest awaits review.
Replaces the slide design in [PLAN.md](PLAN.md). PLAN.md's content rules (deterministic, no AI text, skip empty slides, share card last) still hold.

## Why

The recap was due this week and had never been designed. The 15 slides that exist share one template with a crossfade, and nothing in the app opens them: the only mount is a dev preview in Settings > Debugging. Angel chose to redesign first and land in January.

## Goals

- Each slide is a two-ink gig poster made from the user's own covers.
- 13 slides for a full library, fewer when data is missing.
- A share card people want to post.
- Users can actually open it.

Not goals: a permanent stats screen, AI-written text, the user's accent color.
Anti-goals: invented numbers, a shortened year presented as twelve months, placeholder art.

## Approaches

| Question | Considered | Picked |
| --- | --- | --- |
| Scope | ship current slides with an entry point; redesign first; full stats screen | redesign first (Angel) |
| Look | The Wall, Cutout, Gig Posters | The Wall's motion and layout with Gig Posters' design and colors (Angel) |
| Rendering | DOM layers moved with transform and opacity; canvas; pre-rendered video | DOM layers, as in the mockup (my call: it is proven there and plays the user's data live) |

The approved reference is `.screenshots/recap-directions/index.html`, tab "The Paste-Up" (gitignored, so copy what is needed into this folder before it is lost).

## Look

- Inks: `#17120f` (ink), `#EFE6D2` (paper), `#D93A21` (red). Fixed, private to this feature.
- Type: Anton for the posters, bundled in this folder with its OFL license. The Save button keeps the app's body font.
- Covers are printed in two inks with paper margins and evened contrast. Halftone dots only on the artist poster and the biggest day.
- Square corners. Paper grain on the sheets.
- Motion: covers fly from the wall into each new layout (1.05s, `cubic-bezier(.6, 0, .15, 1)`, staggered), a paper sheet slaps down per slide, text lands after. A change of ink is a crossfade of two images. Only transform and opacity animate. This is the feature's signature motion, so it does not use the overlay curves; opening and closing the slideshow still do.
- Reduced motion: slides crossfade, nothing flies.

## Slides

| # | Slide | Shows | Skipped when |
| --- | --- | --- | --- |
| 1 | Opener | year and covers | never |
| 2 | First song | first play of the year | no plays |
| 3 | Listening | total hours | under 1 hour |
| 4 | Top artist | the artist poster | none |
| 5 | Top songs | top 5 | no plays; fewer than 5 shows what exists |
| 6 | Watching | hours, top channel, SponsorBlock time skipped (2 min or more) | under 1 hour watched and no channel |
| 7 | Games | top game, hours, most time in one game on one day | under 1 hour |
| 8 | Downloads | count and total size | none |
| 9 | Biggest day | date with most downloads | no downloads |
| 10 | Calendar | all 12 months, best streak this year | no active days |
| 11 | Your hours | when you listen and watch, longest binge; the headline follows the data (night owl, early bird, daytime) | no hour data and no binge |
| 12 | Personality | type and one plain sentence saying why | under 20 hours of listening and watching, and under 25 downloads |
| 13 | Share card | the year on one poster | never |

"Latest play" is dropped. SponsorBlock and longest binge stop being their own slides.
A recap opens only when at least 3 slides besides the opener and share card have data.

Watch and game tracking began on 2026-10-11. Any slide whose data starts after January says "since <month>", taken from the data and not hardcoded.

## Data work

- New: top 5 tracks, watch hours, game hours, longest game session, download bytes, best streak. Most come from `stats_summary`, `stats_top`, `stats_streaks` and `stats_bests`. The session and streak values there are all-time, so they need year-scoped versions, in this feature's Rust module if possible.
- The top channel on the Watching slide is the most watched one (`stats_top` area `watching`, kind `channel`). The current code asks for the most downloaded one, which would be wrong there.
- `buildSlides` keeps only the first 13 of up to 15 slides today, which drops the share card. The cap goes away.
- The recap year is the year being recapped (2026), not the current year. In January, "now" would be an empty 2027.

## Opening it (my call)

- A one-time note in the title bar bell.
- A card in My RuForge (the title bar logo), open to signed-in and signed-out users, that stays through 2027.

Both need new generic slots in core, named without hinting at the feature. The bell stays the only inbox.

This recap is built for 2026 only. The year stays a parameter; whether it returns next December is decided then.

## Share card

Solid red prints. Save image, Copy and Share all export the whole last slide (`share/poster.ts`): the wall with the card on it in the window's shape, without the controls. `save_card.rs` writes the file.

## Behavior

- Controls stay as in PLAN.md: half-screen taps, arrows, Space, Escape, hold to pause.
- The progress bars and close button must not collide with the title bar buttons, and stay readable on paper, ink and red.
- Few covers: repeat them. No covers: type-only posters.
- Long artist and track names scale down and wrap to two lines. What still does not fit is cut, and scrolls only while hovered.
- Posters run full bleed under the title bar and progress bars; a soft shade keeps those readable over pictures.
- A cover is never blown up: the first song goes full bleed only from 1000 px, smaller ones are framed.
- `recapLoader.ts` prints everything once, in idle time. The bell note is posted only when that is done, and is read once every slide was seen. Opening it earlier shows the loading poster.
- Must work on Windows and Linux.
- Soundtrack (`useSoundtrack.ts`): one song for the whole recap (the top artist's most played, else the best ranked, else the first), from its loudest stretch. It plays at the app volume with volume leveling, and its mute button is the player's mute. It is silent while anything else in the app is audible and never pauses it. The shipped fallback track is not picked yet (`FALLBACK_TRACK`).

## Release

`unlockAt` (2026-12-25) has passed, so any signed build that mounts the entry slots would show the feature at once. Before the slots land, move `unlockAt` to a placeholder far in the future (2027-12-01). When Angel calls the release that carries the finished recap, set it to that day in the same release, so no separate January date has to be picked in advance. Release steps are in `docs/agents/SCHEDULED.md`.

## Order of work

1. Mock all 13 slides in the throwaway page; the mockup only drew 4. Angel reviews.
2. Data and print pipeline.
3. Slides, then entry points.

## Left to the builder

- Layout of the 9 slides not yet drawn, within the look above (reviewed in step 1).
- Where prints are made (Rust with a disk cache, or canvas in the app). Persistent cache goes to disk, never browser storage.
- Seconds per slide (6 today).
