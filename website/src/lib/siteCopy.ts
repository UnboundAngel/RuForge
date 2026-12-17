/**
 * Visible copy that a desktop page and its /m/ twin both show, plus claims repeated across
 * pages (what RuForge is, what is public). Edit here so a fix lands everywhere at once.
 * Page metadata lives in `seoMeta.ts`; docs body text in `docsContent.ts`.
 */
import { SITE } from './site';

/** Home hero: bold line under the headline, then the pitch with the honest catch. */
export const HERO_TAGLINE = 'Download YouTube videos and music to your PC';

export const PITCH =
  "RuForge keeps them in one library and plays them offline. It's free and open source under Apache-2.0, and Windows only for now. The installer isn't signed yet, so SmartScreen will warn you, and yt-dlp and FFmpeg download the first time you open it.";

export const FOOTER_PITCH = 'A free, open-source Windows app for saving YouTube videos and music to your PC.';

/** Mobile home: the privacy card's expand toggle. */
export const LOGIN_TOGGLE = { closed: 'How sign-in works', open: 'Show less' } as const;

export const ROADMAP_LEDE = "everything RuForge has shipped, what's being built now, and what comes after that";

export const LEGAL_INDEX = {
  lede: 'The policies that cover the RuForge desktop app.',
  questions: 'Questions about these documents?',
  questionsLink: 'Open an issue on GitHub',
} as const;

/**
 * What is and is not public. The public repo is a snapshot pushed at each release
 * (scripts/publish-snapshot.mjs); scripts/private-only-paths.txt is the list of what stays out.
 */
export const SOURCE = {
  /** Short line for link lists (official links). */
  short: "The app's code and every release",
  about: `RuForge is free, with no ads, accounts, or paid tier. The app's code is on GitHub under Apache-2.0, and the public copy is updated with every release. See <a href="/docs/open-source/">Open source</a>.`,
  details: [
    `The app's code is on <a href="${SITE.github}">GitHub</a>. Every release there comes with the installer and its release notes.`,
    "I work in a private copy of the repo and update the public one with each release, so new features show up there once they ship, not while I'm still building them.",
    // Drop at the next full snapshot: d35bb450 made Games source public, but public/main still has only src/games-stub.
    "Games is the one gap right now. I built it in private before announcing it, so the public repo has a stand-in instead, and a build from that code comes without Games. Its code joins the public repo with the next release.",
    'A few things stay private for good: the server behind Games guides, my site stats, and my own dev notes and tools. None of it ships inside the app.',
  ],
} as const;
