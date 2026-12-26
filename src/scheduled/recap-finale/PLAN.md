# Year-end recap: build plan

Private until released; see `docs/agents/SCHEDULED.md`.

Spec: [DESIGN.md](DESIGN.md). Visual reference: `.screenshots/recap-directions/index.html`. Contract: [types.ts](types.ts).

| Task | Files | Produces |
| --- | --- | --- |
| Data | `useRecapData.ts`, `slidePlan.ts`, `personality.ts`, `recapFixture.ts`, `yearRange.ts`, Rust `mod.rs` | `useRecapData(year)`, `slidePlan(data): SlideId[] \| null`, `recapFixture(year)` |
| Slides | `RecapSlideshow.tsx`, `slides/`, prints, font, css, share card, `save_card.rs` | `<RecapSlideshow data onClose />` |
| Entry points | `index.tsx`, `feature.json`, new generic slots in core | bell note and My RuForge card |

`slidePlan` returns null when fewer than 3 slides besides `opener` and `share` have data.
