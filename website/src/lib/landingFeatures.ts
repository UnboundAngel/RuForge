import type { ImageMetadata } from 'astro';
import { SITE } from './site';
import musicHome from '../assets/screenshots/landing-music.webp';
import downloaderPaste from '../assets/screenshots/landing-downloader.webp';
import videoLibrary from '../assets/screenshots/landing-library.webp';
import playerChapters from '../assets/landing/landing-chapters.webp';
import skipFiller from '../assets/screenshots/landing-skip-filler.webp';

export interface LandingFeatureRow {
  id: string;
  reverse: boolean;
  pill: string;
  /** Short label for the mobile accordion row, which has room for about 24 characters. */
  title: string;
  headline: string;
  lede: string;
  /** Four so the desktop detail grid stays a full 2x2. */
  points: [LandingFeaturePoint, LandingFeaturePoint, LandingFeaturePoint, LandingFeaturePoint];
  image: ImageMetadata;
  imageAlt: string;
  /** Crops toward the part that matters when the shot is taller than the 16:10 frame. */
  imagePosition?: string;
}

export interface LandingFeaturePoint {
  title: string;
  text: string;
}

export const landingFeatureIntro = {
  kicker: 'what it does',
  headline: "What's in it",
};

const LOGIN_CODE_URL = `${SITE.github}/blob/main/src-tauri/src/commands/explorer_cookies.rs`;

/** Paragraphs are trusted HTML so they can carry `.rf-inline-link` anchors. `base` is '' on desktop, '/m' on mobile. */
export function landingLoginTrust(base: '' | '/m') {
  const privacy = `${base}/legal/privacy/`;
  const linkClass = base === '/m' ? 'rf-inline-link rf-m-link' : 'rf-inline-link';
  const link = (href: string, label: string) => `<a class="${linkClass}" href="${href}">${label}</a>`;
  return {
    headline: 'What happens to your YouTube login',
    paragraphs: [
      "You sign in on YouTube's own page inside RuForge, the same one you'd see in a browser. When you download something, RuForge hands your session to the downloader for that one job and deletes the copy when it finishes. You can also use the login from your normal browser, or none at all.",
      `There's no RuForge account, nothing to pay for, and no ${link(`${privacy}#no-telemetry`, 'usage stats or crash reports')}. ruforge.app only counts the ${link(`${privacy}#update-check`, 'update check')} and any poll votes you choose to send.`,
    ],
    note: `${link(`${privacy}#login-cookies`, 'Where your login goes')} is in the privacy policy, and ${link(LOGIN_CODE_URL, 'the code that handles it')} is on GitHub.`,
  };
}

export const landingFeatureRows: LandingFeatureRow[] = [
  {
    id: 'downloader',
    reverse: false,
    pill: 'downloader',
    title: 'Download YouTube videos',
    headline: 'Paste a link, get one video or a whole playlist',
    lede: 'It shows the file size before anything downloads.',
    points: [
      { title: 'Queue', text: 'choose how many run at once, then pause, resume or reorder' },
      { title: 'Audio only', text: 'save any video as an m4a file' },
      { title: 'Playlists', text: 'each gets its own numbered folder, in order' },
      { title: 'Stuck downloads', text: 'get stopped and marked failed instead of hanging' },
    ],
    image: downloaderPaste,
    imageAlt: 'RuForge downloader showing a pasted YouTube video with its length, estimated size, and a download button',
  },
  {
    id: 'library',
    reverse: true,
    pill: 'library',
    title: 'Everything in one place',
    headline: 'Everything you download goes in one library',
    lede: 'Videos are grouped by the day you saved them, newest first.',
    points: [
      { title: 'Resume', text: 'stop halfway and it picks up there' },
      { title: 'Tabs', text: 'playlists, videos you started, videos you finished' },
      { title: 'Playlists', text: 'play in order or shuffled' },
      { title: 'Offline', text: 'plays without internet, with length and size on disk' },
    ],
    image: videoLibrary,
    imageAlt: 'RuForge video library with recently saved videos and a Continue watching row',
  },
  {
    id: 'music',
    reverse: false,
    pill: 'music',
    title: 'A music player built in',
    headline: 'A music player for what you save from YouTube Music',
    lede: 'Browse YouTube Music in the app and save songs or whole playlists as audio.',
    points: [
      { title: 'Albums and artists', text: 'sorted, with cover art filled in' },
      { title: 'Lyrics', text: 'when the song has them' },
      { title: 'Crossfade and loop', text: 'songs blend into each other, and you can loop one song or the playlist' },
      { title: 'Interrupted downloads', text: 'a playlist remembers which songs already finished' },
    ],
    image: musicHome,
    imageAlt: 'RuForge music home with quick picks, artists, and the player bar',
  },
  {
    id: 'chapters',
    reverse: true,
    pill: 'chapters',
    title: 'Chapters on the seek bar',
    headline: 'Chapters on the seek bar',
    lede: 'If a video has chapters, the seek bar splits into named sections you can jump between.',
    points: [
      { title: 'Hover preview', text: 'hover the seek bar to see that moment' },
      { title: 'Keys', text: 'the buttons, or Shift and the arrow keys' },
      { title: 'Offline', text: 'chapters are saved with the video' },
      { title: 'Long names', text: 'scroll, and previews can be turned off in Settings' },
    ],
    image: playerChapters,
    imageAlt: 'RuForge video player with chapters on the seek bar and a hover preview',
    imagePosition: 'center 80%',
  },
  {
    id: 'sponsorblock',
    reverse: false,
    pill: 'SponsorBlock',
    title: 'Skips sponsors for you',
    headline: 'Skips sponsors, even in videos you already downloaded',
    lede: 'It uses SponsorBlock, the same community database as the browser extension.',
    points: [
      { title: 'Checked once', text: 'the first play saves the segments with the file, so skipping works offline after' },
      { title: 'More than sponsors', text: 'intros, outros and self-promo can be skipped too' },
      { title: 'Colored segments', text: 'they show on the seek bar' },
      { title: 'Private lookup', text: 'it never sends the full video ID' },
    ],
    image: skipFiller,
    imageAlt: 'RuForge video player with a filler segment on the seek bar and a Skip filler button',
  },
];
