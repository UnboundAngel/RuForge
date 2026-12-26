import { chordKeyLabels, hotkeyAction, HOTKEY_ACTIONS, type HotkeyActionId, type HotkeyGroup } from "@/lib/hotkeys";
import { altKeyLabel, dragMoveKeyLabel, modKeyLabel } from "@/lib/shortcutLabels";
import { FixedHotkeyKeys } from "./HotkeyBindingControl";
import { MOUSE_DOUBLE_CLICK, MOUSE_DRAG, MOUSE_HOLD, MOUSE_SCROLL } from "./hotkeyMouseTokens";
import { SettingItem } from "./settingsChrome";

function keys(id: HotkeyActionId, slot = 0): string[] {
  return chordKeyLabels(hotkeyAction(id).defaults[slot]!);
}

/** Alt plus 1 to n, one per go-to action; Games adds its own when present. */
function sectionKeys(prefix: string): string[] {
  const ids = HOTKEY_ACTIONS.filter((a) => a.id.startsWith(prefix)).map((a) => a.id);
  return [...keys(ids[0]!).slice(0, -1), `1-${ids.length}`];
}

type Row = {
  title: string;
  description: string;
  keywords?: string;
  combos: string[][];
};

const DRAG = [MOUSE_DRAG];

function rowsFor(group: HotkeyGroup): Row[] {
  switch (group) {
    case "app":
      return [
        { title: "Keyboard shortcuts", description: "Opens this page.", combos: [keys("app.openShortcuts")] },
        {
          title: "Radial menu",
          description: "Hold to open, move toward a section, release to go there.",
          combos: [[altKeyLabel()]],
        },
        {
          title: "Close or go back",
          description: "Closes the open dialog, menu, search, glance or side panel, or cancels a drag.",
          keywords: "cancel a drag escape",
          combos: [["Esc"]],
        },
        {
          title: "Recap slideshow",
          description: "Arrows or a click on either half change the slide. Space or holding the mouse pauses, Esc closes.",
          keywords: "recap slides previous next pause close",
          combos: [["←"], ["→"], ["Space"], ["Esc"], [MOUSE_HOLD]],
        },
      ];
    case "library":
      return [
        {
          title: "Go to a section",
          description: "Alt and a number opens that sidebar section, counting from the top.",
          keywords: "go to videos go to youtube",
          combos: [sectionKeys("library.go")],
        },
        {
          title: "Search library",
          description: "Opens the title bar search and puts the cursor in it.",
          combos: [keys("library.search")],
        },
        { title: "Toggle sidebar", description: "Expands or collapses the left rail.", combos: [keys("library.toggleSidebar")] },
        {
          title: "Paste a link in Downloads",
          description: "With Downloads open, pastes a YouTube link into the link box without clicking it first.",
          keywords: "paste link from clipboard downloader",
          combos: [[modKeyLabel(), "V"]],
        },
        {
          title: "Cancel a range or set the start video",
          description: "Shift-click cancels or brings back a range. Drag a number onto the cover to start there.",
          keywords: "cancel a range of playlist videos set a playlist's start video",
          combos: [["Shift", "Click"], DRAG],
        },
        {
          title: "Tag by dragging",
          description: "Drop a video on a tag under Tags on the library home.",
          keywords: "add a tag to a video drag onto tag shelf",
          combos: [DRAG],
        },
        {
          title: "Drag a video into another app",
          description: "Drag a video out of the window to drop the file in a folder, Discord, a chat or an upload box.",
          keywords: "drag out export share send file to file explorer discord browser upload copy",
          combos: [DRAG],
        },
      ];
    case "music":
      return [
        {
          title: "Go to Home, Explore or Library",
          description: "Alt and a number, in sidebar order.",
          keywords: "go to home go to explore go to library",
          combos: [sectionKeys("music.go")],
        },
        { title: "Search", description: "Puts the cursor in the Music search bar.", combos: [keys("music.search")] },
        {
          title: "Toggle Your Library panel",
          description: "Expands or collapses the left panel.",
          combos: [keys("music.toggleNav")],
        },
        { title: "New playlist", description: "Creates an empty playlist and opens it.", combos: [keys("music.newPlaylist")] },
        {
          title: "Add to last playlist",
          description: "Adds the playing song to the playlist you last added a song to.",
          combos: [keys("music.addToLastPlaylist")],
        },
        {
          title: "Select several songs",
          description: "Ctrl-click to pick songs one by one, Shift-click for a range, then drag them together.",
          combos: [[modKeyLabel(), "Click"], ["Shift", "Click"]],
        },
        {
          title: "Add to a playlist by dragging",
          description: `Drop songs, albums or files on a playlist or Liked Songs. Hold ${dragMoveKeyLabel()} to move them.`,
          keywords:
            "add an album, artist or playlist to a playlist like songs by dragging open a playlist while dragging hover move songs between playlists import from file explorer",
          combos: [DRAG, [dragMoveKeyLabel(), MOUSE_DRAG]],
        },
        {
          title: "Make a playlist by dragging",
          description: "Drop songs, albums or a folder on + or empty space in Your Library.",
          keywords: "import from file explorer folder new playlist artist named after it",
          combos: [DRAG],
        },
        {
          title: "Queue or play by dragging",
          description: "Drop songs on the queue to play next or last, or on the player bar to play now.",
          combos: [DRAG],
        },
        {
          title: "Reorder or merge playlists",
          description: "Drag a playlist between two others to move it, or onto another to merge them.",
          keywords: "reorder music playlists merge music playlists combine sort custom",
          combos: [DRAG],
        },
        {
          title: "Drag songs into another app",
          description: "Drag songs out of the window to drop the files in a folder, Discord, a chat or an upload box.",
          keywords: "drag out export share send file to file explorer discord browser upload copy",
          combos: [DRAG],
        },
        {
          title: "Set a playlist's cover",
          description: "Drop a song or an image file on a playlist's cover to use it.",
          combos: [DRAG],
        },
      ];
    case "player":
      return [
        {
          title: "Play / pause",
          description: "Video player and mini player.",
          combos: [keys("player.playPause"), keys("player.playPause", 1)],
        },
        {
          title: "Rewind or forward 15 seconds",
          description: "Video player and mini player.",
          keywords: "seek back seek forward",
          combos: [keys("player.seekBack"), keys("player.seekForward")],
        },
        {
          title: "Previous or next chapter",
          description: "Only on videos with chapters.",
          combos: [keys("player.prevChapter"), keys("player.nextChapter")],
        },
        {
          title: "Previous or next video",
          description: "In the playlist or Next up. Queued videos play first.",
          combos: [keys("player.prevVideo"), keys("player.nextVideo")],
        },
        {
          title: "Volume and mute",
          description: "Arrows change the volume by 10%.",
          keywords: "volume up volume down mute unmute",
          combos: [keys("player.volumeUp"), keys("player.volumeDown"), keys("player.mute")],
        },
        {
          title: "Slower or faster",
          description: "Steps playback speed. Shift works too.",
          keywords: "playback speed",
          combos: [keys("player.speedDown"), keys("player.speedUp")],
        },
        {
          title: "Jump through the video",
          description: "Home or 0 goes to the start, 1 to 9 to that tenth, End to the end.",
          keywords: "jump to start jump to end seek to 10% through 90% number keys",
          combos: [keys("player.jumpStart"), ["0-9"], keys("player.jumpEnd")],
        },
        {
          title: "Subtitles, fullscreen and loop",
          description: "C turns subtitles on or off, F toggles fullscreen, L cycles loop off, all, one.",
          keywords: "captions loop mode",
          combos: [keys("player.subtitles"), keys("player.fullscreen"), keys("player.loop")],
        },
        {
          title: "Zoom a paused frame",
          description: "Ctrl+scroll zooms up to 8x while paused. Drag pans, Esc or double-click resets.",
          keywords: "zoom paused frame pan zoomed frame reset zoom",
          combos: [["Ctrl", MOUSE_SCROLL], DRAG, ["Esc"], [MOUSE_DOUBLE_CLICK]],
        },
        {
          title: "Shape the equalizer",
          description:
            "In Settings > Playback, drag a dot, or focus it and use the arrow keys. Shift moves 3 dB at a time. Double-click a band to put it back at 0 dB.",
          keywords: "reset an equalizer band eq",
          combos: [DRAG, ["↑"], ["↓"], [MOUSE_DOUBLE_CLICK]],
        },
        {
          title: "Compare with the original",
          description:
            "Hold Compare in the equalizer to hear the song without it, at the same loudness. Focus it and hold Enter to do the same from the keyboard.",
          keywords: "equalizer eq bypass a/b before after",
          combos: [[MOUSE_HOLD], ["Enter"]],
        },
      ];
    default:
      return [];
  }
}

/** Keys and gestures that work out of the box but are not remappable, merged where they pair up. */
export function FixedActionRows({ group }: { group: HotkeyGroup }) {
  return (
    <>
      {rowsFor(group).map((row) => (
        <SettingItem
          key={row.title}
          title={row.title}
          description={row.description}
          keywords={row.keywords}
          control={<FixedHotkeyKeys combos={row.combos} />}
        />
      ))}
    </>
  );
}
