/**
 * Search titles and descriptions for pages whose on-page heading is too short for a result.
 * Bing flags titles and meta descriptions that are too short. Keep titles about 35 to 65
 * characters and descriptions about 120 to 160, and only claim what the page itself says.
 * A title that already names RuForge gets no " · RuForge" suffix from the layout.
 */
import { SITE } from './site';

interface SeoMeta {
  title: string;
  description: string;
}

type SeoKind = 'docs' | 'builtWith' | 'section';

const SEO_META: Record<SeoKind, Record<string, SeoMeta>> = {
  docs: {
    install: {
      title: 'Download and install RuForge on Windows',
      description:
        'How to download and install RuForge on Windows. No admin rights needed, what your PC needs first, and how signed updates work.',
    },
    'first-download': {
      title: 'Your first YouTube download with RuForge',
      description:
        'Paste a YouTube link, pick video or audio and the quality you want, then play the file from your library. A walkthrough of your first download.',
    },
    'library-folders': {
      title: 'Library folders: where RuForge saves downloads',
      description:
        'Where RuForge saves your downloads, how to pick your own folder, how to add folders you already have, and which files show up in your library.',
    },
    glossary: {
      title: 'RuForge glossary: downloads, library and player terms',
      description:
        'Plain definitions for the words you see in RuForge and in these docs, from jobs and the download queue to library entries and the files next to your videos.',
    },
    'formats-and-quality': {
      title: 'Video quality, audio formats and subtitles in RuForge',
      description:
        'Pick the video quality, the audio format and subtitles for each download, and see which files RuForge saves next to every video for offline playback.',
    },
    'cookies-and-ytdlp': {
      title: 'yt-dlp cookies: download videos that need a sign-in',
      description:
        'Download age-restricted and members-only videos in RuForge with your sign-in from Explorer, another browser or a cookies.txt file, and keep yt-dlp up to date.',
    },
    'common-issues': {
      title: 'Common RuForge issues: stalled or failed downloads',
      description:
        'Fix downloads that stall or fail, videos that need a sign-in, and files missing from your library. Step by step fixes for the most common RuForge problems.',
    },
    'report-a-bug': {
      title: 'How to report a RuForge bug on GitHub',
      description:
        'What to include in a GitHub issue, from your RuForge version and the steps that cause it to the exact error message, so the problem can be found and fixed.',
    },
    'known-limitations': {
      title: 'Known limitations: what RuForge does not do yet',
      description:
        'What RuForge does not do yet, like Mac and Linux versions, so you know before you hit it. Planned fixes are tracked on the public roadmap.',
    },
    faq: {
      title: 'RuForge FAQ: cost, accounts, downloads and your data',
      description:
        'Quick answers about RuForge: what it costs, whether you need an account, how downloads and updates work, and what happens to your data.',
    },
    about: {
      title: 'About RuForge, the open-source media library for Windows',
      description:
        'What RuForge is, what it is built on, and why it runs on Windows. A free, open-source yt-dlp GUI with its own library, player and music mode.',
    },
    'open-source': {
      title: 'RuForge open source: Apache-2.0 license and code',
      description:
        'RuForge is open source under Apache-2.0. Where to find the code, what the license lets you do, and the open projects RuForge stands on, like yt-dlp.',
    },
    'security-and-privacy': {
      title: 'RuForge security and privacy: what stays on your PC',
      description:
        'What stays on your PC, what RuForge sends out and why, and how signed Windows updates make sure the app you install is the one that was released.',
    },
    contact: {
      title: 'Contact RuForge: questions, ideas, bugs and security',
      description:
        'Where to ask RuForge questions, share ideas and request features on GitHub Discussions, post bugs on GitHub Issues, and report security problems privately.',
    },
  },
  builtWith: {
    youtube: {
      title: 'How RuForge downloads YouTube videos',
      description:
        'You paste a YouTube link and RuForge downloads the file with yt-dlp, then plays it from your local library. There is no in-app YouTube player.',
    },
    ytdlp: {
      title: 'yt-dlp in RuForge: the download engine',
      description:
        'Every download and metadata preview in RuForge runs through yt-dlp, downloaded on first launch. Rust owns the process and React shows the progress.',
    },
    sponsorblock: {
      title: 'SponsorBlock for downloaded videos in RuForge',
      description:
        'Community skip segments from SponsorBlock apply to your downloaded files, the same idea as the browser extension, without streaming from YouTube.',
    },
    tauri: {
      title: 'Tauri v2: how RuForge runs as a Windows app',
      description:
        'Tauri turns the RuForge React app into a signed Windows desktop app, with extra windows, sidecar tools and IPC between the React interface and Rust.',
    },
    rust: {
      title: 'Rust in RuForge: downloads, scans and ffmpeg jobs',
      description:
        'Downloads, disk scans, ffmpeg jobs and SponsorBlock fetches run in Rust, so the heavy work stays off the UI. The React layer asks for it and shows it.',
    },
    react: {
      title: 'React 19 in RuForge: the desktop interface',
      description:
        'The RuForge desktop interface is React 19 inside Tauri webviews. Tabs replace a router, and one Zustand store picks which screen is showing.',
    },
    ffmpeg: {
      title: 'FFmpeg in RuForge: merging, previews and probes',
      description:
        'ffmpeg and ffprobe download on first launch and handle yt-dlp merging, scrubber preview thumbnails and quiet metadata probes in RuForge.',
    },
    zustand: {
      title: 'Zustand in RuForge: one store for app state',
      description:
        'One Zustand store runs the RuForge main window: navigation, settings, the download queue, the library list and the downloader video details.',
    },
    vite: {
      title: 'Vite: how the RuForge desktop app is bundled',
      description:
        'Vite bundles the React app that Tauri loads in the RuForge main window and mini player. This page shows where it fits in the desktop build.',
    },
    typescript: {
      title: 'TypeScript in RuForge: typed app code and IPC',
      description:
        'RuForge app types and the calls between React and Rust are TypeScript, so a refactor fails at compile time instead of inside the running app.',
    },
    tailwindcss: {
      title: 'Tailwind CSS in RuForge: app and website styles',
      description:
        'Tailwind v4 utility classes plus shared color tokens style both the RuForge desktop app and this website, built from the same palette idea.',
    },
    astro: {
      title: 'Astro: how the RuForge website is built',
      description:
        'The RuForge website is Astro 5 static output on Cloudflare Pages. Docs come from data files, and built-with pages show real code from the app.',
    },
    webview2: {
      title: 'WebView2 in RuForge: the Windows UI host',
      description:
        'On Windows, WebView2 (Edge Chromium) hosts the RuForge React interface, plus a separate embedded browser, Explorer, for YouTube sign-in and cookies.',
    },
    'framer-motion': {
      title: 'Framer Motion on the RuForge website',
      description:
        'Framer Motion animates the RuForge website hero. The desktop player controls do not use it; this page shows where it runs and where it does not.',
    },
    lucide: {
      title: 'Lucide icons on the RuForge website',
      description:
        'How the RuForge website uses Lucide React icons on its download page and changelog. The desktop app itself ships with its own set of icons.',
    },
    sharp: {
      title: 'Sharp: image processing for the RuForge website',
      description:
        'Sharp is the image library behind the Astro build of the RuForge website. It processes images at build time and never runs in the desktop app.',
    },
  },
  section: {
    company: {
      title: 'Company: who makes RuForge and what is next',
      description:
        'Who makes RuForge, what is coming next on the roadmap, and how your data and the open-source code are handled. Changelog, releases and legal pages.',
    },
    resources: {
      title: 'RuForge guides: install, first download and library',
      description:
        'Guides to install RuForge on Windows, make your first download, and get the most out of your local library. Start here if you are new to RuForge.',
    },
    help: {
      title: 'RuForge help: fix problems and report bugs',
      description:
        'Fix common RuForge problems like stalled or failed downloads, report a bug on GitHub, and find out where to ask for help with the app.',
    },
  },
};

/** Single pages; the desktop page and its /m/ twin read the same entry. */
export const PAGE_SEO = {
  home: {
    title: 'RuForge: free yt-dlp GUI and media library for Windows',
    description: SITE.description,
  },
  notFound: {
    title: 'Page not found',
    description: 'This page does not exist on the RuForge site. Head back to the home page or download RuForge for Windows.',
  },
  changelog: {
    title: 'RuForge changelog: release notes and version history',
    description:
      'Release notes and version history for RuForge, the free open-source yt-dlp GUI and media library for Windows. What every update added and fixed.',
  },
  videos: {
    title: 'RuForge videos: a short clip of every update',
    description:
      'Short videos of every RuForge update, newest first. See what changed in the free open-source media library and yt-dlp GUI for Windows.',
  },
  roadmap: {
    title: 'RuForge roadmap: what is shipped and what is next',
    description:
      'The public RuForge roadmap: what is shipped, what is in progress and what is on the horizon for the free open-source media library and yt-dlp GUI.',
  },
  download: {
    title: 'Download RuForge for Windows: free yt-dlp GUI',
    description:
      'Download RuForge, the free open-source media library and yt-dlp GUI for 64-bit Windows 10 and 11. Signed installer, automatic updates, no premium tier.',
  },
  docs: {
    title: 'RuForge docs: install, first download and fixes',
    description:
      'RuForge docs: install the app, make your first download, set up library folders, pick formats and quality, and fix common problems. Plus a glossary and FAQ.',
  },
  builtWith: {
    title: 'Built with: the open-source stack behind RuForge',
    description:
      'How RuForge uses YouTube, yt-dlp, Tauri, Rust, React, FFmpeg, SponsorBlock and the rest of its stack, with real code from the app on the pages.',
  },
  legal: {
    title: 'RuForge legal: privacy policy, terms and license',
    description:
      'RuForge legal pages: the privacy policy, the terms of use, the legal notice and the license for the free open-source media library and yt-dlp GUI.',
  },
  privacy: {
    title: 'RuForge privacy policy: what stays on your PC',
    description:
      'What RuForge stores on your PC, what leaves it and why, the domains it contacts, and what it never does. The privacy policy for the free Windows app.',
  },
  terms: {
    title: 'RuForge terms of use for the free Windows app',
    description:
      'The terms for using RuForge: what the app is, your responsibility for what you download, how updates work, and the warranty terms for free open-source software.',
  },
  notice: {
    title: 'RuForge legal notice: publisher, license and trademarks',
    description:
      'Who publishes RuForge, its license, the third-party software inside it, trademarks, and how to send a copyright notice about the free open-source app.',
  },
  featuresAll: {
    title: 'All RuForge features: downloads, library, player, music',
    description:
      'A quick reference of everything RuForge already does, grouped by area: downloads, library, video player, music mode, playlists and more. Free and open source.',
  },
  features: {
    title: 'Features: RuForge open-source media library',
    description:
      'What RuForge does today: YouTube video, playlist and channel downloads, a local library, a video player with SponsorBlock, music mode, and games mode.',
  },
  official: {
    title: 'Official RuForge links: site, GitHub, WinGet and socials',
    description:
      'Every official place RuForge lives: ruforge.app, the GitHub repo, the WinGet package UnboundAngel.RuForge, AlternativeTo and X. Anything else is not from us.',
  },
} as const satisfies Record<string, SeoMeta>;

/** Search title and description for a data-driven page, falling back to its on-page copy. */
export function seoFor(kind: SeoKind, slug: string, fallback: SeoMeta): SeoMeta {
  return SEO_META[kind][slug] ?? fallback;
}
