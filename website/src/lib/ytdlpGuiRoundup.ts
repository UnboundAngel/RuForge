/**
 * The "best yt-dlp GUIs for Windows" roundup, shared by desktop and mobile.
 * Every claim about another app comes from its own repo, site or release
 * notes as of ROUNDUP.checked; re-check them before changing the date.
 */

import { SITE } from './site';

export interface RoundupSource {
  label: string;
  href: string;
}

export interface RoundupApp {
  id: string;
  name: string;
  price: string;
  platforms: string;
  license: string;
  bestFor: string;
  /** Angel's own take on the app. */
  take: string;
  goodIf: string[];
  skipIf: string[];
  site: string;
  /** Slug of the RuForge vs page, when there is one. */
  compareSlug?: string;
  sources: RoundupSource[];
}

export const ROUNDUP = {
  metaTitle: 'Best yt-dlp GUIs for Windows: 8 apps compared',
  metaDescription:
    'Eight free desktop apps that run yt-dlp for you on Windows, what each one is good at, what it skips, and who it is for. Written by the dev behind RuForge.',
  heading: 'Best yt-dlp GUIs for Windows',
  intro:
    'These are desktop apps that download YouTube videos and music to your PC. Almost all of them run yt-dlp under the hood, which is free but terminal only. The alternative would be converter websites that run ads everywhere. Everything here is free to use and needs no account.',
  disclosure:
    'I am the dev behind RuForge, just so yk. I listed the apps people normally suggest, and some of them do things RuForge doesn’t yet.',
  cardBlurb: 'Eight free apps that run yt-dlp for you, what each one is good at, and who should skip it.',
  checked: '2026-12-13',
};

export const ROUNDUP_APPS: RoundupApp[] = [
  {
    id: 'open-video-downloader',
    name: 'Open Video Downloader',
    price: 'Free',
    platforms: 'Windows, macOS, Linux',
    license: 'AGPL 3.0',
    bestFor: 'Just getting the file',
    take: 'The most straightforward one if your priority is just downloading a video file. Paste a link, pick the quality, done.',
    goodIf: [
      'want the simplest window possible',
      'want yt-dlp kept up to date for you',
      'want sponsor segments cut out with SponsorBlock',
    ],
    skipIf: [
      'want to watch or organize what you download in the same app',
      'want new uploads from a channel to download on their own',
    ],
    site: 'https://github.com/jely2002/youtube-dl-gui',
    compareSlug: 'open-video-downloader',
    sources: [
      { label: 'Open Video Downloader README', href: 'https://github.com/jely2002/youtube-dl-gui' },
      { label: 'releases', href: 'https://github.com/jely2002/youtube-dl-gui/releases' },
    ],
  },
  {
    id: 'parabolic',
    name: 'Parabolic',
    price: 'Free',
    platforms: 'Windows, macOS, Linux',
    license: 'MIT',
    bestFor: 'Linux, or downloads only',
    take: 'Good if you’re on Linux, and it also runs on Windows and Mac. It downloads and that’s it, no library or player.',
    goodIf: [
      'switch between Windows, macOS and Linux',
      'want to cut a clip out of a video or split it by chapters',
      'want playlists saved with an M3U file',
    ],
    skipIf: [
      'want a library or a player after the download',
      'want to follow channels',
    ],
    site: 'https://github.com/NickvisionApps/Parabolic',
    compareSlug: 'parabolic',
    sources: [
      { label: 'Parabolic README', href: 'https://github.com/NickvisionApps/Parabolic' },
      { label: '2026.5.0 release notes', href: 'https://github.com/NickvisionApps/Parabolic/releases/tag/2026.5.0' },
    ],
  },
  {
    id: 'stacher',
    name: 'Stacher',
    price: 'Free, Premium on Patreon',
    platforms: 'Windows, macOS, Linux',
    license: 'Closed source',
    bestFor: 'A polished look',
    take: 'Looks nice and runs everywhere, but it’s closed source and gates a lot of things behind a paid tier.',
    goodIf: [
      'care most about a clean, modern window',
      'want subscriptions that check channels for you',
    ],
    skipIf: [
      'want open source',
      'want the library and players without paying for Premium',
    ],
    site: 'https://stacher.io',
    compareSlug: 'stacher',
    sources: [
      { label: 'stacher.io', href: 'https://stacher.io' },
      { label: 'Stacher changelog', href: 'https://changelog.stacher.io' },
    ],
  },
  {
    id: 'tartube',
    name: 'Tartube',
    price: 'Free',
    platforms: 'Windows, Linux, macOS, BSD',
    license: 'LGPL 2.1',
    bestFor: 'Archiving channels',
    take: 'Old looking interface, but good at automatically downloading videos from channels and playlists.',
    goodIf: [
      'archive a lot of channels on a schedule',
      'want livestream alerts',
      'like having an option for everything',
    ],
    skipIf: [
      'want a modern app where you paste a link and go',
      'want to watch inside the app instead of a separate player',
    ],
    site: 'https://github.com/axcore/tartube',
    compareSlug: 'tartube',
    sources: [
      { label: 'Tartube README', href: 'https://github.com/axcore/tartube' },
      { label: 'releases', href: 'https://github.com/axcore/tartube/releases' },
    ],
  },
  {
    id: 'media-downloader',
    name: 'Media Downloader',
    price: 'Free',
    platforms: 'Windows, Linux, macOS',
    license: 'GPL 2.0',
    bestFor: 'Sites other than YouTube',
    take: 'Works on way more sites than YouTube since it can run a bunch of different downloaders. Tons of settings, which is either great or overwhelming.',
    goodIf: [
      'download from lots of different sites',
      'want to pick which downloader runs each job',
    ],
    skipIf: [
      'want something simple',
      'want a library or a player',
    ],
    site: 'https://github.com/mhogomchungu/media-downloader',
    compareSlug: 'media-downloader',
    sources: [
      { label: 'Media Downloader README', href: 'https://github.com/mhogomchungu/media-downloader' },
      { label: 'releases', href: 'https://github.com/mhogomchungu/media-downloader/releases' },
    ],
  },
  {
    id: 'ytdlp-interface',
    name: 'ytdlp-interface',
    price: 'Free',
    platforms: 'Windows',
    license: 'MIT',
    bestFor: 'A tiny portable app',
    take: 'A small, fast Windows window over yt-dlp that you unzip and run, nothing to install.',
    goodIf: [
      'want a portable app you can keep on a USB stick',
      'only use Windows and want something light',
    ],
    skipIf: [
      'want a library, a player or channel tracking',
    ],
    site: 'https://github.com/ErrorFlynn/ytdlp-interface',
    sources: [
      { label: 'ytdlp-interface README', href: 'https://github.com/ErrorFlynn/ytdlp-interface' },
      { label: 'releases', href: 'https://github.com/ErrorFlynn/ytdlp-interface/releases' },
    ],
  },
  {
    id: 'yt-forge',
    name: 'YT-Forge',
    price: 'Free for personal use',
    platforms: 'Windows, macOS, Linux',
    license: 'PolyForm Noncommercial',
    bestFor: 'Video editors',
    take: 'A clean, minimal downloader made with editors in mind. It goes for H.264 files that drop straight into Premiere or Resolve and can convert the ones that aren’t.',
    goodIf: [
      'edit video and want files your editor opens without a fight',
      'download from Instagram, TikTok or X as well as YouTube',
    ],
    skipIf: [
      'want a library, a player or channel tracking',
      'want open-source code, since its license bans commercial use',
    ],
    site: 'https://github.com/Shaikh-Suja-Rahaman/YT-Forge',
    compareSlug: 'yt-forge',
    sources: [
      { label: 'YT-Forge README', href: 'https://github.com/Shaikh-Suja-Rahaman/YT-Forge' },
      { label: 'releases', href: 'https://github.com/Shaikh-Suja-Rahaman/YT-Forge/releases' },
    ],
  },
  {
    id: 'ruforge',
    name: 'RuForge',
    price: 'Free',
    platforms: 'Windows',
    license: 'Apache 2.0',
    bestFor: 'Downloading and watching in one app',
    take: 'The app I made. Pretty much one-click downloads, straight from YouTube when you browse it inside the app, then a library with your videos and music kept apart, lyrics, an audio mixer, playlists, importing, and extras like games mode.',
    goodIf: [
      'want to watch and listen to what you download in the same app',
      'want to follow channels and have new uploads download on their own',
      'want to see the file size before you download',
    ],
    skipIf: [
      'are on macOS or Linux',
      'download from sites other than YouTube',
      'want clips or a portable build',
    ],
    site: '/download/',
    sources: [
      { label: 'RuForge on GitHub', href: SITE.github },
      { label: 'feature list', href: '/features/all/' },
    ],
  },
];

export const YTDLP_SOURCE: RoundupSource = { label: 'yt-dlp', href: 'https://github.com/yt-dlp/yt-dlp' };
