# Angel's voice

How Angel writes to users. Match it for user-facing copy (dialogs, notices, prompts), only shorter. Tooltips and setting descriptions: start from his drafts in [`angel-tooltips.md`](angel-tooltips.md).

## Example (verbatim, Angel's draft for the volume leveling prompt)

> you have a lot of songs / videos that need their audio smoothed out. Ruforge can do it while you watch the videos - but you may experience jumping audio levels. to smooth this out, let it work in the background to smooth them out?

## Release teasers (verbatim, Angel's rewrite of the 0.11.0 What's new lines)

Mint's drafts, then Angel's versions:

> **Volume leveling**: ~~Songs and videos play at a steady volume, so you stop reaching for the slider between files. Set it in Settings > Playback.~~
> songs and videos no longer play at their raw audio levels, so you can finally stop adjusting your volume every song

> **Library**: ~~Opens right away instead of waiting on a full scan every launch.~~
> Opens significantly faster with better caching

> **Island**: ~~A slimmer black capsule at the top of your screen.~~
> slightly slimmer, so its out of the way

What he changed:

- Names the annoyance the user had, then the relief ("finally stop adjusting your volume"). Before/after, not a spec.
- One clause of payoff. No "where to find it" tail when the tile already links there.
- Casual intensifiers are fine ("finally", "significantly", "pretty much").
- Says why it is better in a word or two ("with better caching", "so it's out of the way") instead of describing the mechanism or the look.

When shipping his lines, only capitalize the first word, fix apostrophes and add the period.

## What makes it his

- Talks to the user directly ("you have", "you may"), like a person, not a product.
- Says what is going on, what happens if they do nothing, and what RuForge can do about it, in that order.
- Is honest about the downside instead of hiding it ("you may experience jumping audio levels").
- Ends by asking, so the user chooses. No pressure, no hype.
- Plain words ("smoothed out", "jumping") over feature names or jargon.

Shipped in the universal tip box (src/components/tips/), retired 2026-12-07 when leveling started measuring the whole library on its own. The copy stays here as the example. The time comes first so it is read before anything else:

> (card pointing at the volume control) Got about 25 min? I can smooth out the volume on **1,240** of your songs and videos in the background, so they stop jumping around.
> [Later] [Go for it]

Lessons from his review:

- A "popup" telling the user something is a tip: small, short, dismissed with one click. Not a modal that blocks.
- Lead with what the user weighs first (how long it takes).
- Durations as one token: "1h 10m", never "1 h 10 min".
- Say each thing once. No title that restates the message, no button that repeats the question.
- Tips sit in a corner (bottom-right), not centered over content.
- Tips are personal: RuForge talks in first person ("I can..."), replies read like answers ("Go for it", "Later").
- Keep it one box with the replies inside, nothing floating around it. The chat-bubble look (avatar, tail) and an accent border were tried and dropped; the house tip style is "Tips" in .claude/skills/design/restrictions.md (chat version on branch `stash/tip-chat-bubble`).
