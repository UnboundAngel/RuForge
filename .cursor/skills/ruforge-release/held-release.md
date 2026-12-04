# Held release (cut now, ship later)

Use when Angel wants a version frozen and signed but not given to users yet (users get a week on the current version first, and `main` moves on to the next one).

1. Run SKILL.md steps 1-7 on `main` as usual, then push `main` to `sync` and create `release/<semver>` on `sync` at that commit. Commit the step 7 signature to `release/<semver>` only.
2. Create the GitHub Release as a **draft** (`gh release create v<semver> --draft -R UnboundAngel/RuForge`) with the installer. No snapshot, no public `updater.json`.
3. On `main`, set `STATE.md` `Shipping version` to the next version and note the held one under Status, so new `shipped.mjs add` rows land on the next version. Leave the version files alone; the next release bumps them.
4. Ship day: on `release/<semver>` (use a `git worktree`, never a checkout of `main`'s tree), refresh `pub_date`, run `npm run prep:website-release`, push. Then `RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs --ref release/<semver> "Release: v<semver>"` (dry-run first), and publish the draft right after with `gh release edit v<semver> -R UnboundAngel/RuForge --target <snapshot sha> --draft=false` (a draft has no tag until then). Then SKILL.md steps 9-11.
5. Merge `release/<semver>` back into `main` and keep `main`'s `Shipping version`.

Nothing lands on `release/<semver>` except release fixes Angel asks for.
