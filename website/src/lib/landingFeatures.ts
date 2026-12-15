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
  headline: 'save videos and music from YouTube and play them offline',
};

const LOGIN_CODE_URL = `${SITE.github}/blob/main/src-tauri/src/commands/explorer_cookies.rs`;

/** Paragraphs are trusted HTML so they can carry `.rf-inline-link` anchors. `base` is '' on desktop, '/m' on mobile. */
export function landingLoginTrust(base: '' | '/m') {
  const privacy = `${base}/legal/privacy/`;
  const linkClass = base === '/m' ? 'rf-inline-link rf-m-link' : 'rf-inline-link';
  const link = (href: string, label: string) => `<a class="${linkClass}" href="${href}">${label}</a>`;
  return {
    headline: 'your YouTube login stays between you and YouTube',
    paragraphs: [
      "you sign in on YouTube's own page inside RuForge, the same one you'd see in a browser. when you download something, RuForge hands your session to the downloader for that one job and deletes the copy when it finishes. you can also use the login from your normal browser, or none at all",
      `there's no RuForge account and nothing to pay for, and no ${link(`${privacy}#no-telemetry`, 'usage stats or crash reports')}. ruforge.app counts the ${link(`${privacy}#update-check`, 'update check')} and the poll votes you choose to send, nothing else`,
    ],
    note: `read ${link(`${privacy}#login-cookies`, 'where your login goes')} in the privacy policy, or ${link(LOGIN_CODE_URL, 'the code that handles it')} on GitHub`,
  };
}

export const landingFeatureRows: LandingFeatureRow[] = [
  {
    id: 'downloader',
    reverse: false,
    pill: 'downloader',
    title: 'download YouTube videos',
    headline: 'paste a link to download one video or a whole playlist',
    lede: 'you see the file size before anything downloads, and the tools it needs install themselves',
    points: [
      { title: 'queue as many as you want', text: 'pick how many run at once, then pause, resume or reorder them' },
      { title: 'just the audio', text: 'save any video as an m4a file' },
      { title: 'playlists stay in order', text: 'each one gets its own folder, numbered' },
      { title: 'nothing hangs forever', text: 'a stuck download gets stopped and marked failed' },
    ],
    image: downloaderPaste,
    imageAlt: 'RuForge downloader showing a pasted YouTube video with its length, estimated size, and a download button',
  },
  {
    id: 'library',
    reverse: true,
    pill: 'library',
    title: 'everything in one place',
    headline: 'everything you download lands in one library',
    lede: 'videos are grouped by the day you saved them, newest first',
    points: [
      { title: 'picks up where you left off', text: 'stop halfway and it resumes from there' },
      { title: 'tabs that sort it for you', text: 'playlists, videos you started, videos you finished' },
      { title: 'playlists in order or shuffled', text: 'play the whole thing either way' },
      { title: 'no internet needed', text: 'everything plays offline, with its length and size on disk' },
    ],
    image: videoLibrary,
    imageAlt: 'RuForge video library with recently saved videos and a Continue watching row',
  },
  {
    id: 'music',
    reverse: false,
    pill: 'music',
    title: 'a music player built in',
    headline: 'a music player for everything you save from YouTube Music',
    lede: 'browse YouTube Music inside the app and save songs or whole playlists as audio in one go',
    points: [
      { title: 'sorted by album and artist', text: 'with the cover art filled in' },
      { title: 'lyrics while you listen', text: 'whenever the song has them' },
      { title: 'crossfade and loop', text: 'songs blend into each other, loop one song or the whole playlist' },
      { title: 'interrupted? no restart', text: 'a playlist download remembers which songs already finished' },
    ],
    image: musicHome,
    imageAlt: 'RuForge music home with quick picks, artists, and the player bar',
  },
  {
    id: 'chapters',
    reverse: true,
    pill: 'chapters',
    title: 'chapters on the seek bar',
    headline: 'chapters on the seek bar, so you can jump to the part you want',
    lede: 'if a video has chapters, the seek bar splits into named sections',
    points: [
      { title: 'preview before you jump', text: 'hover the seek bar to see that moment' },
      { title: 'skip with a key', text: 'use the buttons, or Shift and the arrow keys' },
      { title: 'saved with the video', text: 'chapters work offline too' },
      { title: 'nothing cut off', text: 'long chapter names scroll, and previews can be turned off in Settings' },
    ],
    image: playerChapters,
    imageAlt: 'RuForge video player with chapters on the seek bar and a hover preview',
    imagePosition: 'center 80%',
  },
  {
    id: 'sponsorblock',
    reverse: false,
    pill: 'SponsorBlock',
    title: 'skips sponsors for you',
    headline: "skips sponsors, even in videos you've already downloaded",
    lede: 'RuForge uses SponsorBlock, the same community database as the browser extension',
    points: [
      { title: 'looked up once', text: 'the first play saves the segments with the file, so skipping works offline after' },
      { title: 'more than sponsors', text: 'intros, outros and self-promo can go too' },
      { title: 'see what gets skipped', text: 'segments show up in color on the seek bar' },
      { title: 'private lookup', text: 'it never sends the full video ID' },
    ],
    image: skipFiller,
    imageAlt: 'RuForge video player with a filler segment on the seek bar and a Skip filler button',
  },
];
