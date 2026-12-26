/**
 * Shared feature page section data for both desktop and mobile routes.
 * Images are referenced by filename; the consuming .astro file resolves
 * them via import.meta.glob on the tutorials asset directory.
 */

export interface FeatureSectionDef {
  heading: string;
  body: string;
  bullets: string[];
  imageFile: string;
  imageAlt: string;
  /** Full app-window shots show whole instead of the 4:3 crop. */
  fullFrame?: boolean;
  /** Link to the page that covers this section in depth. */
  more?: FeatureSectionLink;
}

export interface FeatureSectionLink {
  href: string;
  label: string;
}

export interface FeaturePageDef {
  slug: string;
  /** Short label for nav, breadcrumbs and prev/next links. */
  title: string;
  /** Page h1 when it should carry a search phrase too long for the nav label. */
  pageHeading?: string;
  metaTitle: string;
  metaDescription: string;
  description: string;
  imageDir: string;
  sections: FeatureSectionDef[];
}

export const FEATURE_PAGES: FeaturePageDef[] = [
  {
    slug: 'downloader',
    title: 'Downloader',
    pageHeading: 'yt-dlp GUI for Windows',
    metaTitle: 'yt-dlp GUI and YouTube downloader for Windows',
    metaDescription: 'Free, open-source yt-dlp GUI for Windows. Download YouTube videos, audio, and playlists, see the file size first, and skip what you already have.',
    description: 'RuForge runs yt-dlp for you, so there is no command line to learn. Paste a link, a playlist, or a whole stack of links. You see what you are getting before it downloads, and the files are yours to keep.',
    imageDir: 'download',
    sections: [
      {
        heading: 'See what you are getting first',
        body: 'Paste a YouTube link and RuForge shows the title, length, and file size before anything downloads. Want just the sound? Switch to audio and the size updates to match.',
        bullets: [
          'Video in 720p, 1080p, or 4K, or whatever the best available is',
          'Audio saves as m4a, mp3, or opus',
          'Turn on captions and they download with the video, in the languages you pick',
        ],
        imageFile: 'dl-link-preview.webp',
        imageAlt: 'RuForge download dialog showing a video title, length, estimated size and source before downloading',
      },
      {
        heading: 'Whole playlists, your way',
        body: 'Paste a playlist link and the full list shows up before anything downloads. Drag videos into the order you want, and switch any one of them to audio only. Videos you already have are tagged In library, so you never grab the same thing twice.',
        bullets: [
          'Turn on Skip Duplicates in Settings and videos you already have are left out on their own',
        ],
        more: { href: '/features/playlist-downloader/', label: 'More on playlists and channels' },
        imageFile: 'dl-playlist.webp',
        imageAlt: 'RuForge playlist download showing total runtime, video count and a numbered list of videos',
      },
      {
        heading: 'Download a lot at once',
        body: 'Paste link after link and they line up as one batch. RuForge works through them in order and shows the progress and speed of each. Raise the limit in Settings to run up to six at the same time.',
        bullets: [
          'If a download gets stuck, RuForge stops it and moves on instead of waiting forever',
        ],
        imageFile: 'dl-batch.webp',
        imageAlt: 'RuForge download carousel with the active video at 14 percent and 19 MB/s',
      },
      {
        heading: 'Keep using the app while you wait',
        body: 'Downloads keep going while you watch something or browse your library. Click the bar at the top of the window to see what is downloading, what is next, and how far along each one is.',
        bullets: [
          'Turn on Auto-save videos from the cloud button in the title bar while you are in Explorer (or in Settings > Downloads), and a video you watch saves itself after 15 seconds',
        ],
        imageFile: 'dl-island-queue.webp',
        imageAlt: 'RuForge download list open from the top of the window, one video at 54 percent and two queued',
      },
    ],
  },
  {
    slug: 'playlist-downloader',
    title: 'Playlists and channels',
    pageHeading: 'YouTube playlist and channel downloader',
    metaTitle: 'YouTube playlist and channel downloader for Windows',
    metaDescription: 'Download whole YouTube playlists into their own folder, follow channels to grab new uploads on their own, and get told when a saved playlist adds videos.',
    description: 'Paste a playlist and get every video in it, sorted into its own folder. Follow the channels you watch and new uploads can download by themselves. Free and open source, built on yt-dlp.',
    imageDir: 'playlists',
    sections: [
      {
        heading: 'See the whole playlist before you download',
        body: 'Paste a playlist link and every video shows up with its length and size, plus the total for the whole thing. Search the list, drag videos into the order you want, and drop the ones you do not need before anything starts.',
        bullets: [
          'Each playlist saves into its own folder',
          'Switch the whole list to audio and save it as m4a, mp3, or opus',
          'Videos you already have are tagged In library, so nothing downloads twice',
        ],
        imageFile: 'v-dlpl.webp',
        imageAlt: 'RuForge playlist download preview with 9 videos, 33 minutes runtime, about 2 GB total, and a numbered list with each video size',
        fullFrame: true,
      },
      {
        heading: 'Playlists you can actually watch',
        body: 'Every downloaded playlist gets its own page with the creators in it, the total length, and a table you can sort by views, upload date, or when you added it. Hit Play all and it plays through on its own.',
        bullets: [
          'RuForge checks saved YouTube playlists for new videos and tells you in the bell, one click to grab them',
          'A Suggested row shows videos from YouTube you do not have yet',
          'Export to .m3u8, or import one',
        ],
        imageFile: 'v-plpage.webp',
        imageAlt: 'RuForge playlist page called mc farms with 8 videos, 1 hour 5 minutes long, and a sortable table of views, upload date and date added',
        fullFrame: true,
      },
      {
        heading: 'Follow a channel, get new uploads on their own',
        body: 'Open any creator and hit Follow. New uploads and premieres show up in the bell at the top of the window, and if you turn on Auto-download new uploads, they land in your library before you even open the app.',
        bullets: [
          'Follow straight from the built-in YouTube browser too',
          'Creator pages split what you already have from everything they posted',
        ],
        imageFile: 'v-creator.webp',
        imageAlt: 'RuForge creator page for a Minecraft channel with a Follow button and the one video already in the library',
        fullFrame: true,
      },
      {
        heading: 'Pick what you want from a channel',
        body: 'The Videos tab lists everything the channel uploaded, with views and upload dates, so you can download just the ones you want instead of the whole back catalog.',
        bullets: [
          'Run up to six downloads at once',
        ],
        imageFile: 'v-creator-vids.webp',
        imageAlt: 'RuForge creator Videos tab showing 30 uploads as large thumbnails with view counts and upload dates',
        fullFrame: true,
      },
    ],
  },
  {
    slug: 'media-library',
    title: 'Media Library',
    metaTitle: 'Local media library for your downloads',
    metaDescription: 'Every video you download lands in a local library on your PC that remembers how far you got in each one, with Continue watching right at the top.',
    description: 'Everything you downloaded, ready to watch, with your place saved in every video.',
    imageDir: 'library',
    sections: [
      {
        heading: 'Everything you downloaded, in one place',
        body: 'Finished downloads go straight into your library. No importing, no sorting. Open the app and the videos you have not finished are waiting at the top under Continue watching.',
        bullets: [
          'Plays mp4, mkv, webm, and m4a files',
          'Download the same video twice and it still shows up once',
        ],
        imageFile: 'lib-home.webp',
        imageAlt: 'RuForge library opening on Continue watching, with two video cards and their progress bars',
      },
      {
        heading: 'Pick up where you left off',
        body: 'RuForge remembers how far you got in every video, even after you close the app. Each card shows your progress, so you can tell at a glance what you finished and what you did not. In progress and Watched tabs sort them for you.',
        bullets: [],
        imageFile: 'lib-watch-progress.webp',
        imageAlt: 'Two RuForge library cards with progress bars showing how much of each video has been watched',
      },
    ],
  },
  {
    slug: 'music',
    title: 'Music mode',
    metaTitle: 'Offline music player for Windows with synced lyrics',
    metaDescription: 'Browse YouTube Music on your PC, save songs and playlists, and play them offline in a Spotify-style player with synced lyrics, crossfade and an equalizer.',
    description: 'A Spotify-style player for the songs on your PC: albums, artists, playlists, synced lyrics, and YouTube Music browsing to find and save new ones. Everything you save plays offline.',
    imageDir: 'music',
    sections: [
      {
        heading: 'Your music home',
        body: 'Music mode opens on a home page built from the songs you already downloaded: quick picks to start something fast, and a row of your artists. Relax and Focus filters narrow it down to the mood you want.',
        bullets: [
          'Quick picks from your own library',
          'Artists row with song counts',
          'Search your songs, or open Explore to find new ones on YouTube Music',
          'Storage bar shows how close you are to your storage limit',
        ],
        imageFile: 'musicHome.png',
        imageAlt: 'RuForge Music mode home page with quick picks and an artists row',
      },
      {
        heading: 'Lyrics and Now Playing',
        body: 'When a song has lyrics, they scroll along with the music and the current line lights up. The side panel shows the cover art, the next lines, and related songs. The player bar at the bottom keeps shuffle, loop, skip, and volume in reach.',
        bullets: [
          'Lyrics follow the song line by line',
          'Crossfade blends the end of one song into the next',
          'Smart shuffle favors songs you like and holds back ones you just heard',
          'Like songs to collect them in Liked Songs',
        ],
        imageFile: 'musicLyrics.png',
        imageAlt: 'RuForge Music mode showing synced lyrics with the current line highlighted',
      },
      {
        heading: 'Artists, albums and playlists',
        body: 'Your songs are grouped into artists and albums automatically. Artist pages add genres, where the artist is from, and a short bio from MusicBrainz and Wikipedia. Make your own playlists, or bring one over from another service and check the matches before anything downloads.',
        bullets: [
          'Artist and album pages built from your downloaded files',
          'Play or shuffle a whole artist in one click',
          'Create, rename, and sort playlists',
          'Import a playlist and review each matched song first',
        ],
        imageFile: 'musicArtist.png',
        imageAlt: 'RuForge Music mode artist page with albums, genre tags, and play and shuffle buttons',
      },
    ],
  },
  {
    slug: 'player',
    title: 'Video Player',
    metaTitle: 'Video player for downloaded videos',
    metaDescription: 'Watch downloaded videos with chapter previews, SponsorBlock skipping, and the comments beside the video, all offline, in a free player for Windows.',
    description: 'Watch what you downloaded without the parts you do not want, and with the comments right there.',
    imageDir: 'player',
    sections: [
      {
        heading: 'Jump straight to the part you want',
        body: 'Long video? Hover the bar to see each chapter name and a preview of that moment, then click to go right there. Shift and the arrow keys skip a whole chapter at a time.',
        bullets: [],
        imageFile: 'vp-chapters.webp',
        imageAlt: 'RuForge player with the cursor over a chapter, showing a preview frame, the time and the chapter name',
      },
      {
        heading: 'Skip sponsors, intros, and filler',
        body: 'SponsorBlock is built in. Sponsor reads, intros, self-promotion, and other filler are marked on the bar, and RuForge either skips them for you or shows a Skip button. Once you have played a video, skipping works offline too.',
        bullets: [],
        imageFile: 'vp-sponsor-skip.webp',
        imageAlt: 'RuForge player at the start of an intro segment, with the segment labeled on the scrub bar and a Skip intro button',
      },
      {
        heading: 'You decide what gets skipped',
        body: 'Set each kind of segment to skip on its own, show a button, or stay off. If you keep pressing Skip on the same kind, RuForge picks up on it and starts skipping those for you. Jump back after a skip and it goes back to asking.',
        bullets: [],
        imageFile: 'vp-sponsor-settings.webp',
        imageAlt: 'RuForge SponsorBlock settings with a mode for each category, such as Auto-skip or Show skip button',
      },
      {
        heading: 'Read the comments with the video',
        body: 'Open the comments beside the video, no browser needed. They are saved with the video, so they are still there when you are offline.',
        bullets: [],
        imageFile: 'vp-comments.webp',
        imageAlt: 'RuForge player with the comments panel open beside the video',
      },
    ],
  },
  {
    slug: 'mini-player',
    title: 'Mini Player',
    metaTitle: 'Mini player: a floating window for your videos',
    metaDescription: 'Pop downloaded videos out into a small window that stays on top of your other apps. Drag it anywhere, resize it, or shrink it down to a thin bar.',
    description: 'Keep a video playing in the corner while you do something else.',
    imageDir: 'mini',
    sections: [
      {
        heading: 'Keep watching while you work',
        body: 'Pop the video out into a small window and get back to whatever you were doing. Pin it and it stays on top of every other app. Drag it anywhere and resize it from the corner.',
        bullets: [],
        imageFile: 'mini-large.webp',
        imageAlt: 'RuForge mini player window with the scrub bar, playback controls and time',
      },
      {
        heading: 'As big or as small as you want',
        body: 'At full size you get the timeline and every control. Shrink it and it turns into a slim bar with just the title, play, and next.',
        bullets: [],
        imageFile: 'mini-sizes.webp',
        imageAlt: 'RuForge mini player at four sizes, from large with full controls down to a thin bar with the title and play button',
      },
    ],
  },
  {
    slug: 'games',
    title: 'Games',
    pageHeading: 'Watch guides and videos over your games',
    metaTitle: 'Watch guides and videos over your games on Windows',
    metaDescription: 'Games mode keeps the videos and guides for each game you play in one place, and an in-game overlay plays them on top of the game without alt-tabbing.',
    description: 'Every game you play gets its own page with its videos, the best community guides, and a YouTube search that already knows the game. Then watch any of it on top of the game itself.',
    imageDir: 'games',
    sections: [
      {
        heading: 'All your games in one place',
        body: 'Open Games from the sidebar or press Alt+3. RuForge spots the games you play, starting with Minecraft Bedrock and Java, and you can add anything else from Steam or the Microsoft Store. Your recent games sit at the top, with the newest videos for all of them under it.',
        bullets: [
          'Videos you download for a game are tagged with it on their own',
        ],
        imageFile: 'g-home.webp',
        imageAlt: 'RuForge Games home with 2 games and 10 tagged videos, a Minecraft Bedrock card under Recent games, and a New in your games row',
        fullFrame: true,
      },
      {
        heading: 'A page for every game',
        body: 'Each game gets a page with its art, links to its store page and website, and the latest videos you saved for it. Overview, Videos, Guides and Search tabs keep it all one click away.',
        bullets: [],
        imageFile: 'g-page.webp',
        imageAlt: 'RuForge game page for Minecraft Bedrock with Microsoft Store and Website buttons and a Latest videos row',
        fullFrame: true,
      },
      {
        heading: 'Guides people actually use',
        body: 'The Guides tab collects wikis, seed maps and other sites for the game, picked by players and checked by hand, instead of whatever ranks first on a search. Know a better one? Suggest a site right from the tab.',
        bullets: [],
        imageFile: 'g-guides.webp',
        imageAlt: 'RuForge Guides tab listing community guide sites for Minecraft Bedrock, grouped into Wikis and Seed maps',
        fullFrame: true,
      },
      {
        heading: 'Search YouTube for just that game',
        body: 'The Search tab looks up videos for that game only, so you are not scrolling past stuff for other games. Popular guides are already there before you type, and anything you download from here lands in that game\'s videos.',
        bullets: [],
        imageFile: 'g-search.webp',
        imageAlt: 'RuForge Search tab for Minecraft Bedrock with a search field and a Popular guides row of tutorial videos',
        fullFrame: true,
      },
      {
        heading: 'Watch on top of the game',
        body: 'Press Ctrl+Alt+O in game and the overlay opens with what is playing, your downloads, your notifications, and a guide viewer. Drag and resize any of it, and pin what you want to keep on screen. The mini player also fades out on its own while a game has focus, so it never gets in your way.',
        bullets: [
          'Turn off the fade for one game and RuForge remembers its corner, size and see-through level for that game',
          'Pause at the end of each chapter, so a tutorial waits while you build',
          'The overlay shows in borderless and windowed games',
        ],
        imageFile: 'g-settings4.webp',
        imageAlt: 'RuForge Games settings with Detect games, In-game overlay and its Ctrl Alt O shortcut, and Minecraft Bedrock and Java set to Auto-ghost',
        fullFrame: true,
      },
    ],
  },
];

export function findFeaturePage(slug: string): FeaturePageDef | undefined {
  return FEATURE_PAGES.find((p) => p.slug === slug);
}

const tutorialImages = import.meta.glob<{ default: ImageMetadata }>('../assets/tutorials/**/*.{png,webp}');

export async function featureSectionsWithImages(page: FeaturePageDef) {
  return Promise.all(
    page.sections.map(async (section) => {
      const path = `../assets/tutorials/${page.imageDir}/${section.imageFile}`;
      const load = tutorialImages[path];
      if (!load) throw new Error(`Missing feature image: ${path}`);
      return {
        heading: section.heading,
        body: section.body,
        bullets: section.bullets,
        image: (await load()).default,
        imageAlt: section.imageAlt,
        fullFrame: section.fullFrame,
        more: section.more,
      };
    }),
  );
}

export function featureReadingMinutes(page: FeaturePageDef): number {
  const words = [page.description, ...page.sections.flatMap((s) => [s.heading, s.body, ...s.bullets])]
    .join(' ')
    .split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

export function featurePageSlugs(): string[] {
  return FEATURE_PAGES.map((p) => p.slug);
}

export function featureDetailHref(slug: string): string {
  return `/features/${slug}/`;
}
