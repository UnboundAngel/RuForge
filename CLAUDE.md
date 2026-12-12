@AGENTS.md

Read docs/agents/PERSONAL.md if it exists; it is absent on public by design.

After every finished task: run the checks that fit (`npx tsc --noEmit -p .`, `npx vitest run`), then `node scripts/triggers/run.mjs "commit and push" -m "<what changed>"`. For UI changes, screenshot each changed state from the real app to check your own work (AGENTS.md > Screenshots of the app) and report to Angel in text.
