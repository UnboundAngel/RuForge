# Website content pass

`npm run prep:website-release` generates the version, download and changelog. Everything below is hand-written and goes stale unless this pass updates it. Walk the release's additions and fixes and check each row. Use the same feature name the release notes use (SKILL.md step 4).

| File | Update when |
| --- | --- |
| `website/src/content/roadmap.json` | Always. Nothing still says "coming" for a feature this release ships (the flip itself happens in step 9). |
| `website/src/content/features.json` | Any user-facing addition. Add rows under the right area (a new area for a new mode), `version` = `<semver>`, `updated` = today. Released features only. |
| `website/src/lib/features.ts` (feeds `/features`, `/features/all`, `/features.txt`) and pages under `website/src/pages/features/` plus their `/m/` twins | A new mode or major feature gets its own page or section; existing pages get changed behavior. |
| `website/public/llms.txt` | A new feature page, mode or headline capability. Its "Feature pages" list matches the real pages. |
| Home teasers (`website/src/components/*Peek.astro`, `src/pages/index.astro`, `src/pages/m/index.astro`) | A sneak peek or "coming" teaser for something this release ships becomes a shipped feature card or goes away. |
| Docs (`website/src/lib/docsContent.ts`, `docsTree.ts`) | A new or changed Setting, shortcut, network call or privacy-relevant behavior. The privacy and network tables match the code. |
| Built-with pages (`website/src/lib/builtWithPages.ts`, `builtWithCodeExamples.ts`) | The architecture they describe changed. |
| Compare page, FAQ, `structuredData.ts` `featureList` | A claim is now wrong or a headline feature is missing. |

Copy rules: `website/AGENTS.md` (Copy and SEO, voice). Visual changes follow that file's screenshot rules. List each file touched in the report, or write "No website content changes needed" with the reason.
