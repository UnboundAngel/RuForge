# RuForge on Linux (beta)

RuForge now runs on Linux as a beta. It's the same downloader, library and player, but a few Windows-only things aren't there yet. Expect rough edges, and tell me what breaks.

## What you get

- 64-bit Linux (x86_64) with glibc 2.35 or newer. It's built on Ubuntu 22.04, so Ubuntu 22.04 and newer and most distros from 2022 on work.
- Two downloads: a `.AppImage` that updates itself, and a `.deb` for Debian and Ubuntu.
- Downloads (YouTube and local files), Library, the player, Music and the Explorer.
- Media keys and your desktop's media controls work through MPRIS.

## Not in the beta

- **Games.** The Games mode is left out of Linux builds.
- **Taskbar thumbnail buttons** (play, pause, next on the taskbar preview). Your desktop's media controls do the same job.
- **Native Wayland.** RuForge runs through XWayland on a Wayland session, so it may look a bit blurry with fractional scaling. `RUFORGE_ALLOW_WAYLAND=1` runs it on Wayland directly, at your own risk: windows that need a position (like the island) can land in the wrong spot. On Wayland, global shortcuts only fire while a RuForge window is focused.
- **The floating island** needs X11 or XWayland with a compositor running. Without one it stays inside the app window.
- **Minimize to tray** needs a tray host. On GNOME that's the AppIndicator extension (Ubuntu has it on already); without one, closing the window works like it does without the tray option.
- No `.rpm`, Flatpak, Snap, AUR or ARM64 builds yet.

## Install the AppImage

```
chmod +x RuForge_<version>_amd64.AppImage
./RuForge_<version>_amd64.AppImage
```

On Ubuntu 24.04 and newer the AppImage may need `libfuse2`: `sudo apt install libfuse2t64` (on 22.04 it's `libfuse2`). If it won't start, install that or run it with `--appimage-extract-and-run`. (To re-check on the first real AppImage: newer AppImage runtimes don't need libfuse2 at all.)

The AppImage doesn't add itself to your app menu; start it from wherever you keep it. It updates itself: RuForge tells you when a new version is out and swaps the file in place, so keep it somewhere you can write to.

## Install the .deb

```
sudo apt install ./RuForge_<version>_amd64.deb
```

Use `apt install ./file.deb` rather than `dpkg -i` so the dependencies come along. RuForge shows up in your app menu.

When an update is out, RuForge downloads the new `.deb` and asks for your password to install it with `dpkg -i`. If that fails (usually a missing dependency), download the new `.deb` from the release and run `sudo apt install ./RuForge_<version>_amd64.deb`.

## Video and audio codecs

Playing H.264 video and AAC audio, which is most of what YouTube gives you, needs `gstreamer1.0-libav`. The `.deb` recommends it, so apt usually installs it for you. If it's missing, Settings > Downloads can install it, or run `sudo apt install gstreamer1.0-libav`.

## Verify your download

Each release lists a SHA-256 for both files. Check yours with `sha256sum <file>`.

## Known limits

Everything under "Not in the beta" above, plus: the beta is built by hand and I've only run it on Ubuntu so far, so other distros may need a library or two that I haven't hit yet. If something breaks, say which distro you're on.
