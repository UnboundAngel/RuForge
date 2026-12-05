# Angel's tooltip drafts

Tooltip and setting-description copy Angel wrote himself. Use these as the template for new hint text. Voice rules live in [`angel-voice.md`](angel-voice.md).

## How to ship his draft

Only clean it up: capitalize the first word and proper nouns (YouTube Music), fix apostrophes and spelling, add the period. Keep his words and word order.

## Pattern

- One sentence. What it does, then why it's nicer ("for smoother downloads").
- Starts with the verb; the setting title already names the thing.
- No "where to toggle it" tail, no "anytime", no "the moment you", no "no X needed".
- No mechanism ("a song is sent to YouTube Music to find similar ones"). Say what the user gets.
- If the title says it all, no description at all (`description=""`, no More info).
- Aim under 88 characters: then it shows inline instead of hiding behind More info.
- Keep an honest side effect in a few words when it matters ("restarts RuForge", "Sort switches to Custom").
- Plain words over internals: "USB drive" not "removable drive", "song" not "track", no yt-dlp, sidecars, WebView2 or flag names.

## Mint drafts Angel approved as-is ("all good")

> Uses your GPU for smoother video. Turn off if you see glitches (restarts RuForge).

> When a song ends, plays the next one in the same folder.

> Tells you when playlists you downloaded get new videos, so you can grab them too.

> More room for the video. Move your mouse to the top or left edge to bring the bars back.

## Drafts (verbatim, then shipped)

**Settings > Auto-save Playing Songs** (`src/components/SettingsView.tsx`)

Was: "When browsing YouTube Music, automatically queue an audio download the moment you play a song, no copy-paste needed. Toggle anytime from the Music bar."

> automatically queues the song youre listening to in youtube music for smoother downloads

Shipped: "Automatically queues the song you're listening to in YouTube Music for smoother downloads."

**Settings > Suggest songs from YouTube Music** (`src/components/settings/MusicSettingItems.tsx`)

Was: "Playlist recommendations also show songs you haven't downloaded. A song from the playlist is sent to YouTube Music to find similar ones."

> Uses your downloaded songs to suggest new ones from youtube music

Shipped: "Uses your downloaded songs to suggest new ones from YouTube Music."

**Settings > Ask before merging playlists** (`src/components/settings/MusicSettingItems.tsx`)

Was: "Dropping a playlist onto another in Your Library asks first. Off merges right away, with Undo."

> doesnt even need a more info

Shipped: no description.

**Settings > YouTube feed in Video Library** (`src/components/SettingsView.tsx`)

Was: "Mixes videos from your YouTube home feed in with your downloads so you can preview and grab them without opening YouTube. Uses your signed-in cookies."

> already pretty good, id just keep it shorter

Shipped: "Mixes your YouTube home feed in with your downloads so you can grab videos here."
