# Recognizer fixtures

`recognize.test.ts` runs the seeded hand-drawn strokes from `cases.ts` and `negatives.ts` (built in `build.ts`), plus every `real-*.json` here: an array of `{ name, expect, curved?, merged?, stroke, prev? }`, `expect` a shape kind or `null`, points as `[x, y]` in image px.

To add a real stroke: draw it in the editor, run `window.__rfDumpLastStroke()` in devtools, and save the result into a `real-*.json`. Tune thresholds only together with the fixture that needs it.
