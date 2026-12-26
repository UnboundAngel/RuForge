// Must match every network call the app makes; release step 8e checks it.
export const NETWORK_TABLE = {
  headers: ['Service', 'When', 'What it gets'],
  rows: [
    ['<strong>YouTube</strong>', 'Downloads, video details, thumbnails, channel pages', 'The videos and channels you ask for, plus the videos you watch if Auto-save videos is on'],
    ['<strong>SponsorBlock</strong>', 'Playing a video, if SponsorBlock is on in Settings &gt; Playback', 'A short piece of a hash of the video ID, never the ID itself'],
    ['<strong>MusicBrainz</strong>, <strong>Cover Art Archive</strong>', 'After an audio download', 'The artist and song title'],
    ['<strong>LRCLIB</strong>', 'Loading lyrics', 'The artist, title, album, and length'],
    ['<strong>Wikipedia</strong>, <strong>Wikidata</strong>', 'Opening an artist page', 'The artist name'],
    ['<strong>ruforge.app</strong>, <strong>GitHub</strong>', 'When RuForge opens, then every hour', 'A check for new RuForge and yt-dlp versions. The RuForge check goes to ruforge.app, which counts it and points it to GitHub. If ruforge.app is down, it reads the same file straight from GitHub'],
    ['<strong>ruforge.app</strong>', 'When RuForge opens', 'A small list of dates for features that turn on later, so they unlock on time even if your PC clock is off'],
    ['<strong>GitHub</strong>, <strong>ruforge.app</strong>', 'First launch, after you confirm, or Download tools in Settings &gt; Updates', 'Downloads yt-dlp from its GitHub releases, ffmpeg from RuForge\'s GitHub releases (listed in ruforge.app/tools-v2.json) and Deno from its GitHub releases. yt-dlp and ffmpeg are checked against their SHA-256 before use'],
    ['<strong>ruforge.app</strong>', 'When RuForge opens, then every 15 minutes', 'Fetches signed From the dev announcements and polls. Voting or reacting sends the post, your choice and a random ID made for this install. ruforge.app stores the vote and a salted hash of your IP to stop repeat votes, never your IP itself'],
    ['<strong>Steam</strong>, <strong>Microsoft Store</strong>', 'Games: searching for a game or opening its page', 'The name you typed or the game\'s store ID'],
    ['<strong>ruforge.app</strong>', 'Games: opening guides, or suggesting one', 'Loads the guides list for the game you open. A suggestion sends what you filled in. Each guide\'s icon comes from its own site or DuckDuckGo\'s icon service, which gets the site name'],
    ['<strong>pgl.yoyo.org</strong>, <strong>GitHub</strong>', 'Games: Glance, about once a week', 'Downloads a public ad-server list to block ads in Glance, or uBlock Origin Lite from its GitHub releases if you install it in Settings'],
    ['<strong>Discord</strong>', 'Only if you turn it on in Settings &gt; General (off by default)', 'What you\'re playing, sent to the Discord app on your PC: the title, the artist, a link to the cover and a Watch on YouTube link'],
    ['<strong>Cover Art Archive</strong>', 'Playing a song, if your Discord status is on', 'The song\'s release ID, to find a cover Discord can show'],
  ],
};
