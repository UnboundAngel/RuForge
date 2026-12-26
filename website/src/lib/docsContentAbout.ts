/** Body content for the Troubleshooting (limits, FAQ) and About RuForge docs pages. See `docsContent.ts` for the block shapes. */

import type { DocsPageContent } from './docsContent';
import { NETWORK_TABLE } from './docsNetworkTable';
import { SOURCE } from './siteCopy';

export const DOCS_CONTENT_ABOUT: Record<string, DocsPageContent> = {
  /* ------------------------------------------------------------------ */
  /*  Troubleshooting > Known limitations                                */
  /* ------------------------------------------------------------------ */
  'known-limitations': {
    'Windows only': {
      paragraphs: [
        'RuForge runs on <strong>64-bit Windows 10 and 11</strong>. There are no Mac or Linux versions yet. Both are on the <a href="/roadmap/">roadmap</a>.',
      ],
    },
    'Made for YouTube': {
      paragraphs: [
        'RuForge is built and tested for <strong>YouTube</strong> and <strong>YouTube Music</strong>. Dragging in links and picking them up from your clipboard only works with YouTube links.',
        'Links from other sites can sometimes download, because yt-dlp supports them, but they aren\'t supported. If one breaks, there\'s no fix coming.',
      ],
    },
    'Signed-in videos need cookies': {
      paragraphs: [
        'Age-restricted, members-only, and some private videos only download with your YouTube sign-in. See <a href="/docs/cookies-and-ytdlp/">yt-dlp and cookies</a>.',
      ],
    },
    'Audio playback': {
      bullets: [
        'Songs can crossfade, but there\'s no true gapless playback, so albums that flow from track to track may have a short gap.',
      ],
    },
  },

  /* ------------------------------------------------------------------ */
  /*  Troubleshooting > FAQ                                              */
  /* ------------------------------------------------------------------ */
  faq: {
    'Is RuForge free?': {
      paragraphs: [
        'Yes. RuForge is free and open source under the Apache-2.0 license. No ads, no subscription, no account.',
      ],
    },
    'Do I need a YouTube account?': {
      paragraphs: [
        'No. Public videos download without signing in. You only need your sign-in for age-restricted or members-only videos. See <a href="/docs/cookies-and-ytdlp/">yt-dlp and cookies</a>.',
      ],
    },
    'Where do my downloads go?': {
      paragraphs: [
        'To <code>C:\\RuForge\\Media</code> by default. You can pick any folder instead. See <a href="/docs/library-folders/">Library folders</a>.',
      ],
    },
    'Can I download whole playlists?': {
      paragraphs: [
        'Yes. Paste a playlist link and RuForge lists every video first. Reorder them, switch single videos to audio only, and see which ones you already have. Each playlist saves to its own folder, in order.',
      ],
    },
    'Does it work offline?': {
      paragraphs: [
        'Your library and the player work fully offline. You only need internet to download, check for updates, and load things like lyrics and SponsorBlock segments the first time.',
      ],
    },
    'How do updates work?': {
      paragraphs: [
        'RuForge checks for a new version when it opens and every hour after that. When one is out, click <strong>Install &amp; Restart</strong>. Your library and settings stay put. See <a href="/docs/install/">Download and install</a>.',
      ],
    },
    'Is there a Mac or Linux version?': {
      paragraphs: [
        'Not yet. RuForge is Windows only for now. Both are on the <a href="/roadmap/">roadmap</a>.',
      ],
    },
    'Does RuForge collect my data?': {
      paragraphs: [
        'No. There are no accounts, no ads, no usage stats and no crash reports. ruforge.app counts update checks, and keeps poll votes and reactions only if you send them. <a href="/docs/security-and-privacy/">Security and privacy</a> lists everything RuForge connects to and why.',
      ],
    },
  },

  /* ------------------------------------------------------------------ */
  /*  About RuForge > About                                              */
  /* ------------------------------------------------------------------ */
  about: {
    'What RuForge does': {
      paragraphs: [
        'RuForge is a free Windows app that saves YouTube videos and music to your PC, keeps them in one library, and plays them offline.',
        'Paste a link or a whole playlist and RuForge downloads it in the quality you pick. Everything you save shows up in one library, with a player that has chapters, subtitles, sponsor skipping, and a mini player you can pin on top of other windows. Music gets its own mode, with albums, lyrics, and playlists.',
      ],
    },
    'What it is built on': {
      paragraphs: [
        'RuForge downloads with <strong>yt-dlp</strong> and joins video and audio with <strong>ffmpeg</strong>, two of the most trusted open tools for the job. The app itself is built with <strong>Tauri</strong> and <strong>Rust</strong>, with a <strong>React</strong> interface.',
        '<a href="/docs/built-with/">Built with</a> covers each one and what it does inside RuForge.',
      ],
    },
    'Why Windows first': {
      paragraphs: [
        'Doing one platform well beats doing three badly. RuForge is built and tested on Windows 10 and 11 first. Mac and Linux are on the <a href="/roadmap/">roadmap</a>.',
      ],
    },
    'Free and open source': {
      paragraphs: [SOURCE.about],
    },
  },

  /* ------------------------------------------------------------------ */
  /*  About RuForge > Open source                                        */
  /* ------------------------------------------------------------------ */
  'open-source': {
    License: {
      paragraphs: [
        'RuForge is licensed under <strong>Apache-2.0</strong>. You can use it, change it, and share it, including in your own projects, as long as you keep the license and copyright notices.',
        'The RuForge icon artwork is not covered by that license and stays all rights reserved.',
        'Read the full text in the <a href="https://github.com/UnboundAngel/RuForge/blob/main/LICENSE">LICENSE file</a>.',
      ],
    },
    'Source code': {
      paragraphs: [...SOURCE.details],
    },
    'Open projects inside RuForge': {
      paragraphs: [
        'RuForge stands on other open projects:',
      ],
      bullets: [
        '<strong>yt-dlp</strong> downloads the videos.',
        '<strong>ffmpeg</strong> joins video and audio and converts audio formats.',
        '<strong>SponsorBlock</strong> supplies the sponsor segments the player skips.',
        '<strong>MusicBrainz</strong> and <strong>Cover Art Archive</strong> fill in song details and album art.',
        '<strong>LRCLIB</strong> supplies synced lyrics.',
      ],
      paragraphs2: [
        'From RuForge 0.5, their license texts install with the app, in the <code>licenses</code> folder inside the RuForge install folder.',
      ],
    },
    'Get involved': {
      bullets: [
        'Ideas and questions: <a href="https://github.com/UnboundAngel/RuForge/discussions">GitHub Discussions</a>.',
        'Bugs: <a href="/docs/report-a-bug/">Report a bug</a>.',
        'What\'s planned next: the <a href="/roadmap/">roadmap</a>.',
      ],
    },
  },

  /* ------------------------------------------------------------------ */
  /*  About RuForge > Security and privacy                               */
  /* ------------------------------------------------------------------ */
  'security-and-privacy': {
    'No account, no ads': {
      paragraphs: [
        'RuForge has no account and no ads. Your library, history, and settings stay on your PC.',
      ],
    },
    'What leaves your PC': {
      paragraphs: [
        'RuForge only connects to a service when a feature needs it:',
      ],
      table: NETWORK_TABLE,
    },
    'Your YouTube sign-in': {
      bullets: [
        'Signing in is optional. RuForge only uses your sign-in when you pick a cookie source for a download.',
        'Cookies are handed to yt-dlp and go only to YouTube. With <strong>Internal</strong>, they\'re copied to a temporary file for that download and deleted after.',
        'When you\'re signed in to Explorer, your library home loads your YouTube recommendations and watch history to show next to your downloads. Turn the recommendations off with <strong>YouTube feed in Video Library</strong> in Settings.',
      ],
    },
    'Usage stats and crash reports': {
      paragraphs: [
        'RuForge doesn\'t collect usage stats or crash reports. ruforge.app counts update checks, and keeps the votes and reactions you choose to send on From the dev posts. That\'s it.',
        'The <strong>Report</strong> button on the error screen opens a GitHub issue in your browser for you to read first. Nothing is sent on its own.',
      ],
    },
    'Signed updates': {
      paragraphs: [
        'Updates come from RuForge\'s GitHub releases. Each one is signed, and RuForge checks the signature before installing, so a tampered update gets rejected.',
      ],
    },
    'Where your data lives': {
      bullets: [
        'Your downloads: <code>C:\\RuForge\\Media</code>, or the folder you picked.',
        'Settings, playlists, and your Explorer sign-in: <code>%APPDATA%\\com.attic.ruforge</code>.',
        'Caches like channel pictures: <code>%LOCALAPPDATA%\\com.attic.ruforge</code>.',
      ],
      paragraphs2: [
        'The full details are in the <a href="/legal/privacy/">privacy policy</a>. Found a security problem? See <a href="/docs/contact/">Contact</a>.',
      ],
    },
  },

  /* ------------------------------------------------------------------ */
  /*  About RuForge > Contact and community                             */
  /* ------------------------------------------------------------------ */
  contact: {
    'Questions and ideas': {
      paragraphs: [
        'Ask questions, share ideas, and request features on <a href="https://github.com/UnboundAngel/RuForge/discussions">GitHub Discussions</a>.',
      ],
    },
    Bugs: {
      paragraphs: [
        'Post bugs on <a href="https://github.com/UnboundAngel/RuForge/issues/new">GitHub Issues</a>. <a href="/docs/report-a-bug/">Report a bug</a> covers what to include.',
      ],
    },
    'Security issues': {
      paragraphs: [
        'Please don\'t post security problems in public. Report them privately through <a href="https://github.com/UnboundAngel/RuForge/security/advisories/new">GitHub security advisories</a>.',
      ],
    },
  },
};
