# Microsoft Store listing

Paste-ready text for Partner Center, Store ID 9MZDVLLHZ6H0 (package RuForge.RuForge). Each section names the Partner Center field it goes in. Facts are from the 0.13.0 code; recheck the tools line and the feature bullets before each new submission.

## Privacy policy URL

https://ruforge.app/legal/privacy/

## Restricted capability: runFullTrust

Field: Submission options > Restricted capabilities, "Why do you need the runFullTrust capability, and how will it be used in your product?"

> RuForge is a desktop app (Rust and WebView2, built with Tauri) packaged with the Desktop Bridge, so it needs runFullTrust to run as a normal Win32 app. It downloads videos and music with yt-dlp and FFmpeg, which it starts as separate processes, and it has to read and write the library folders the user picks anywhere on their drives (other drives and USB sticks included), not only its own app data. It also uses things a sandboxed app can't: global keyboard shortcuts (player controls and the in-game overlay), a tray icon, taskbar thumbnail buttons, small always-on-top windows (mini player, the island, and widgets over a game the user is playing), finding installed Steam, Epic, GOG and Microsoft Store games so they can get their own pages, and an optional local connection to the Discord app for Rich Presence. RuForge has no server of its own and needs no admin rights.

## Notes for certification

Field: Submission options > Notes for certification.

> On first launch RuForge asks before it downloads yt-dlp and FFmpeg into its app data folder. They are not in the package because they update often (YouTube changes break older yt-dlp versions). FFmpeg comes from a pinned GitHub release URL with a SHA-256 check, and yt-dlp only from github.com/yt-dlp/yt-dlp/releases, which RuForge runs with --version before using it. Nothing else is downloaded and run. To test: accept the tools prompt, press Ctrl+D, paste any YouTube video link and press Download, then open it from the library. No account is needed. Self-update is turned off in the Store build, so the Store handles updates.
>
> The Windows App Certification Kit's optional "Blocked executables" test flags ruforge.exe. RuForge starts processes for three reasons: running yt-dlp, FFmpeg and Deno from its own app data folder, opening a downloaded file or its folder with the default app or File Explorer, and ending its own child processes with taskkill when a download is cancelled. It never runs cmd.exe, PowerShell, reg.exe or any script host. The cmd.exe and PowerShell strings the kit finds come from the Rust standard library (its batch file argument handling) and from a built-in file type table, not from code that launches them.

## Short description

Field: Store listings > Short description.

> Save videos and music to your PC, then watch and listen to them offline from one library, with a separate music player for your songs.

## Description

Field: Store listings > Description.

> RuForge saves videos and music from YouTube to your PC and keeps them in one library you can actually use offline. Paste a link (or a whole playlist) and it downloads in the quality you pick, or as audio only. No converter websites, no ads, no account.
>
> Your songs get their own music mode, separate from your videos: artist and album pages, liked songs, playlists you build yourself, synced lyrics, crossfade, an equalizer and listening stats. Videos get a player made for downloads, with chapters, previews on the seek bar, subtitles, the video's comments, sponsor skipping and resume where you left off.
>
> Everything stays in normal folders on your own drive, so your files are yours. You can follow channels and get their new uploads in the notification bell, set a storage limit, and restore anything you deleted from the Recycle Bin.
>
> Good to know before you install:
> - Downloads run on yt-dlp and FFmpeg, two free tools RuForge does not include in the package. On first launch it asks to download them (about 190 MB) and keeps them up to date from their GitHub releases.
> - RuForge sends no usage stats and no crash reports. Your downloads, library and history stay on your PC. The privacy policy lists every service it connects to and why.
> - It's made by one dev (me). You can read most of the code on GitHub.
> - You're responsible for what you download. Only save things you have the right to, and follow the terms of the sites you use.
>
> RuForge does not support YouTube Shorts.

## What's new in this version

Field: Store listings > What's new in this version. Rewrite every release from the teaser in `docs/agents/release/notes-<version>.json`.

0.13.0:

> - My RuForge: click the logo at the top left for health checks, storage and recovery
> - Library: tags get their own icons and colors, and can hide their videos from the main library
> - Music: a calmer Queue you can drag songs around in, and three new ways to view Your Library
> - Games you installed through Steam, Epic or GOG show up on their own
> - Failed downloads say why in plain words, with a Sign in button when that's what fixes it

## Product features

Field: Store listings > Product features (up to 20 lines, 200 characters each).

- Paste a video or playlist link and save it in the quality you want, or as audio only
- Up to 6 downloads at once, and unfinished downloads come back after a restart
- A music mode just for your songs, with artist, album and liked songs pages
- Synced lyrics that follow the song, plus crossfade and an equalizer
- Your own playlists, which you can drag to reorder or import and export as .m3u8
- A video player with chapters, seek bar previews, subtitles and the video's comments
- Skips sponsor segments while you watch (with an Unskip button), without cutting the file
- Picks up where you left off, in videos and in playlists
- Videos and songs play at the same volume, so you stop adjusting it every file
- Follow channels and get their new uploads in the notification bell
- One library in normal folders on your drive, with a storage limit and a Recycle Bin
- Copy videos to a USB drive or another folder
- A mini player, media key support and the Windows media flyout
- A Games mode with a page for each game you play and an overlay over your game
- Pick your own accent color and a Cozy or Compact layout
- No account, no ads, no usage stats and no crash reports

## Search terms

Field: Store listings > Search terms (7 max, 30 characters each, 21 words total). Kept free of other brands' trademarks.

1. video downloader
2. music player
3. playlist downloader
4. audio downloader
5. offline videos
6. media library
7. yt-dlp

## Age rating questionnaire (IARC)

Field: Age ratings. Category: Utilities or tools (not a game, not social).

| Question | Answer | Why |
| --- | --- | --- |
| Violence, blood, gore | No | RuForge ships no media of its own; it plays what the user saves |
| Fear or horror content | No | Same |
| Sexual content or nudity | No | Same |
| Crude humor or bad language | No | Same |
| Drugs, alcohol, tobacco | No | Same |
| Gambling or simulated gambling | No | None in the app |
| Can users interact or exchange content with each other? | Yes | The built-in YouTube view (Explorer) is the real youtube.com, so a signed-in user can comment there. RuForge itself has no chat, profiles or sharing between users |
| Does the app share the user's current location with other users? | No | No location access at all |
| Can users buy digital goods? | No | Free, no in-app purchases |
| Does the app give unrestricted access to the internet? | No | The only web view opens YouTube and Google sign-in pages and blocks everything else. Other links open in the user's own browser |
| Does the app collect personal data? | No | No account, analytics or crash reports. An optional YouTube sign-in stays in a local WebView2 profile and goes only to YouTube |
| Ads | No | None |

If the questionnaire asks a yes/no on "shares user generated content from the internet", answer Yes for the same Explorer reason, since the videos are user uploads on YouTube.
