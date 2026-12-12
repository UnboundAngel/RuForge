import type { DocsPageContent } from './docsContent';

/** Getting started > Glossary. */
export const GLOSSARY_PAGE: DocsPageContent = {
  Downloading: {
    paragraphs: [
      'A <strong>job</strong> is one download. The <strong>queue</strong> is every job that\'s waiting or running.',
    ],
    bullets: [
      '<span class="docs-term" data-term="job"><strong>Job</strong></span>: one download. Paste a link and click <strong>Download</strong> to start one.',
      '<span class="docs-term" data-term="queue"><strong>Queue</strong></span>: all the jobs that are waiting or running. While any are, the <strong>Download</strong> button in the sidebar shows a progress ring.',
      '<span class="docs-term" data-term="hero"><strong>Hero</strong></span>: the big area in the downloader with the video\'s title, thumbnail, and progress.',
      '<span class="docs-term" data-term="processing"><strong>Finishing up</strong></span>: the last step of a download, when the video and audio get joined into one file.',
      '<span class="docs-term" data-term="stall watchdog"><strong>Stall watchdog</strong></span>: notices a download that stopped making progress and steps in, so it doesn\'t hang forever.',
    ],
  },
  'Your library': {
    paragraphs: [
      'An <strong>entry</strong> is one item in your library: a single file or a whole playlist.',
    ],
    bullets: [
      '<span class="docs-term" data-term="entry"><strong>Entry</strong></span>: one item in your library.',
      '<span class="docs-term" data-term="card"><strong>Card</strong></span>: the tile you click in the library, with a thumbnail and title.',
      '<span class="docs-term" data-term="playlist collection"><strong>Playlist collection</strong></span>: videos downloaded together as a playlist. They show up as one stack you can open.',
      '<span class="docs-term" data-term="gallery"><strong>Gallery</strong></span>: another name for the library grid.',
      '<span class="docs-term" data-term="internal vault"><strong>Internal vault</strong></span>: RuForge\'s own download folder, <code>C:\\RuForge\\Media</code> by default. It\'s always in your library.',
      '<span class="docs-term" data-term="scan folder"><strong>Scan folder</strong></span>: a folder you added so its files show up in your library. The internal vault is always one of them.',
    ],
  },
  'Files next to your videos': {
    paragraphs: [
      'Each download comes with a few small files saved next to it. Keep them with the video when you move it.',
    ],
    bullets: [
      '<span class="docs-term" data-term="sidecar"><strong>Sidecar</strong></span>: any of these small files that describe a video.',
      '<span class="docs-term" data-term=".info.json"><strong>.info.json</strong></span>: the video\'s details from YouTube, like title, channel, chapters, and the original link. The library reads it to show the right info offline.',
      '<span class="docs-term" data-term=".sponsorblock.json"><strong>.sponsorblock.json</strong></span>: saved sponsor segments for a video, so RuForge doesn\'t have to look them up every time you play it.',
      '<span class="docs-term" data-term="sprite sheet"><strong>Sprite sheet</strong></span>: a grid of small frames from the video. It powers the preview you see when you hover the seek bar.',
      '<span class="docs-term" data-term="poster"><strong>Poster</strong></span>: a cover image RuForge makes from a frame of the video.',
    ],
  },
  'Watching and listening': {
    paragraphs: [
      'The <strong>player</strong> plays your downloads right in the RuForge window.',
    ],
    bullets: [
      '<span class="docs-term" data-term="player"><strong>Player</strong></span>: plays video and audio, with chapters, subtitles, keyboard shortcuts, and SponsorBlock.',
      '<span class="docs-term" data-term="mini player"><strong>Mini player</strong></span>: a small separate window, so you can keep watching while you use other apps.',
      '<span class="docs-term" data-term="control dock"><strong>Control dock</strong></span>: the bar at the bottom of the player with play/pause, volume, and loop.',
      '<span class="docs-term" data-term="chapter scrubber"><strong>Chapter scrubber</strong></span>: the seek bar split into the video\'s chapters. Hover a part to see its name, click it to jump there.',
      '<span class="docs-term" data-term="scrub preview"><strong>Scrub preview</strong></span>: the small picture that shows up when you hover the seek bar.',
      '<span class="docs-term" data-term="auto-advance"><strong>Auto-advance</strong></span>: when a video ends, the next file in the same folder starts.',
      '<span class="docs-term" data-term="volume leveling"><strong>Volume leveling</strong></span>: plays every video and song at the same volume. Pick Smooth or Per file in Settings > Playback.',
      '<span class="docs-term" data-term="equalizer"><strong>Equalizer</strong></span>: shapes how every song and video sounds. Pick a sound style or drag the curve in Settings > Playback, and hold Compare to hear the original.',
    ],
  },
};
