# Dynamic Island: architecture and usability

This document describes how the RuForge activity island expands, animates, and wires playback. Read this before changing island UI, adding onboarding, or refactoring motion code.

**Primary files**

| File | Role |
|------|------|
| `ActivityIsland.tsx` | Integration layer: session state, user expand/collapse, portal mount, handlers, content mapping |
| `DynamicIsland.tsx` | Visual shell: single morphing container + inner content swap |
| `ActivityIslandWaveform.tsx` | Five-bar accent waveform (compact + expanded header) |
| `IslandAudioOutputControl.tsx` | Headphones button with an in-place Music menu kit panel (`MusicMenuPanel`, library theme) that drops from the island's top edge; device list from main content |
| `islandIcons.tsx` | SVG icons for expanded controls |
| `src/lib/activityIslandResolve.ts` | Pure rules: when island shows, when expand is allowed, navigate-to-owner |
| `src/hooks/useCurrentActivity.ts` | Session snapshot: file, paused, time, cover |
| `src/lib/mainPlaybackBridge.ts` | Cross-tree playback telemetry + control callbacks (video + music host) |
| `src/context/MainPlaybackContext.tsx` | Publishes bridge from `PlayerView` / `MainPlaybackHost` |
| `App.tsx` | Mounts `<ActivityIsland />` when `!shellBlocked`; runs `useDesktopIslandOverlay` for minimized/tray desktop island |
| `IslandOverlayApp.tsx` | Desktop overlay webview (`island` label): Dynamic Island only |
| `src/hooks/useDesktopIslandOverlay.ts` | Show/hide desktop island + telemetry push |
| `src/lib/desktopIslandBridge.ts` | Cross-window state/control events for desktop island |
| `src-tauri/src/commands/island_overlay.rs` | Transparent always-on-top `island` window |

Tests for resolve/navigation rules: `src/lib/activityIslandResolve.test.ts`.

---

## Mental model: two layers

```
┌─────────────────────────────────────────────────────────────┐
│  ActivityIsland (logic)                                      │
│  - When does a session exist?                                │
│  - Is user away from owning surface?                         │
│  - Did user tap to expand?                                     │
│  - Maps playback → DynamicIslandContent                      │
│  - Portal to document.body, backdrop, z-index                │
└──────────────────────────┬──────────────────────────────────┘
                           │ state: "idle"|"compact"|"expanded"
                           │ content + event handlers
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  DynamicIsland (presentation)                                │
│  - ONE motion.div morphs width/height/borderRadius           │
│  - AnimatePresence swaps inner content (absolute fill)       │
│  - No second card mount; no cross-fade between two shells    │
└─────────────────────────────────────────────────────────────┘
```

**Rule:** Business logic stays in `ActivityIsland` + hooks/lib. `DynamicIsland` is props-in, pixels-out. Do not read Zustand or the playback bridge inside `DynamicIsland.tsx`.

---

## State machine

Four visual states (`IslandState`); `capture` is dev-only (crash-recovery preview):

| State | Size (px) | When |
|-------|-----------|------|
| `idle` | 120 × 36, radius 18 | No session, or session exists but user is on the owning surface and island chrome is hidden |
| `compact` | 220 × 36, radius 18 | Active session and user is away from owning surface (pill) |
| `capture` | fits label, height 36, radius 18 | Dev crash-recovery preview after a capture saves (wide pill with filename, not full expanded height) |
| `expanded` | 350 × 184, radius 40 | Compact + user tapped pill + expand still allowed |

### Inputs that drive `islandState` (in `ActivityIsland`)

```text
renderState     ← useCurrentActivity (idle | main-music | main-video | mini-owned)
hasSession      ← renderState !== "idle"
awayFromSurface ← activityIslandResolve.resolveActivityAwayFromSurface(...)
userExpanded    ← local useState, toggled by pill click / Escape / backdrop
canExpand       ← hasSession && awayFromSurface
isExpanded      ← userExpanded && canExpand

showIslandChrome ← awayFromSurface || isExpanded

islandState =
  !hasSession || !showIslandChrome → idle
  isExpanded                       → expanded
  else                             → compact
```

```mermaid
stateDiagram-v2
  [*] --> idle: no session
  idle --> compact: hasSession and awayFromSurface
  compact --> expanded: user tap pill
  expanded --> compact: backdrop / Escape / pill click collapse
  compact --> idle: return to owning surface
  expanded --> idle: return to owning surface
```

### Away-from-surface rules (`activityIslandResolve.ts`)

| `renderState` | Owning surface | `awayFromSurface` when |
|---------------|----------------|------------------------|
| `idle` | n/a | always false |
| `main-music` | Music shell (`navMode === "music"`) | `navMode !== "music"` |
| `main-video` | Player tab (`activeTab === "player"`) | `activeTab !== "player"` |
| `mini-owned` | Mini player | always true (stub pill) |

This is **model A**: the island component stays mounted; visibility is driven by `showIslandChrome` and `islandState`, not by unmounting the tree.

**`idle` is a real, visible state** — a 120×36 empty pill, not "nothing rendered." `ActivityIsland` does not early-return to `null` for "no session." The only thing that suppresses `ActivityIsland`'s render is `onboardingOccupied` (see "Onboarding occupancy" below), so there is exactly one pill at the titlebar slot at all times — either the activity pill (idle/compact/expanded) or the onboarding pill, never both, never neither.

---

## Animation system (do not break)

Library: **`motion/react`** (Framer Motion v11+ import path).

### 1. Single morphing shell

One persistent `motion.div` in `DynamicIsland.tsx`:

```tsx
const ISLAND_DIMENSIONS = {
  idle:     { width: 120, height: 36,  borderRadius: 18 },
  compact:  { width: 220, height: 36,  borderRadius: 18 },
  expanded: { width: 350, height: 184, borderRadius: 40 },
};

<motion.div
  initial={false}
  animate={ISLAND_DIMENSIONS[state]}
  transition={{ type: "spring", stiffness: 350, damping: 27, mass: 0.8 }}
  style={{ originY: 0, WebkitAppRegion: "no-drag" }}
/>
```

**Critical invariants**

- **`initial={false}`** on the shell: avoids a pop-in on first mount when switching from idle to compact.
- **`originY: 0`**: expansion grows **downward** from the top edge. Do not center the expanded island vertically in a short titlebar wrapper (that clips the top off-screen).
- **Animate `width`, `height`, `borderRadius` on this one node only.** Inner layouts must flex inside the box; never animate width/height on children for the expand/collapse effect.
- **Spring constants** (`ISLAND_SPRING`): changing stiffness/damping noticeably changes feel. Treat as product-tuned; adjust only intentionally.
- **`overflow-hidden`** on the shell clips inner content to the pill shape during morph. Expanded content must fit in 350×184 or be truncated/scrolled inside, not spill outside.

### 2. Inner content swap (`AnimatePresence`)

Three mutually exclusive inner trees, absolutely positioned:

| Component | Key | Pointer events |
|-----------|-----|----------------|
| `IdleContent` | `"idle"` | `pointer-events-none` (empty) |
| `CompactContent` | `"compact"` | inner `pointer-events-none`; clicks pass to shell `onClick` |
| `ExpandedContent` | `"expanded"` | `pointer-events-auto` + `stopPropagation` on inner clicks |

```tsx
<AnimatePresence initial={false}>
  {state === "idle" && <IdleContent key="idle" />}
  {state === "compact" && <CompactContent key="compact" ... />}
  {state === "expanded" && <ExpandedContent key="expanded" ... />}
</AnimatePresence>
```

**Critical invariants**

- **`initial={false}`** on `AnimatePresence`: same reason as shell; prevents double-enter on first show.
- **Exactly one branch true** for a given `state`. Never render compact + expanded together.
- **Stable `key` strings** (`"idle"`, `"compact"`, `"expanded"`): required for exit/enter transitions.
- **Compact** uses `ContentShell` (scale 0.8 → 1, opacity fade, 0.1s delay).
- **Expanded** uses its own `motion.div` (scale 0.9 → 1). Do not nest another full-size morphing container inside.

### 3. Waveform (`ActivityIslandWaveform.tsx`)

- Five bars, `scaleY` animation (not height), `repeatType: "mirror"` when playing.
- **`waveformPaused`** can differ from control `paused` in theory; today both come from activity stub/paused flags in `ActivityIsland`.
- Bars use `transform` only (good for perf). Do not switch to width/height animation on bars.

### 4. Progress bar in expanded state

- Width driven by CSS `width: ${progress}%` with `transition-[width] duration-150`.
- This is intentional and separate from the spring morph. Do not spring-animate the scrubber.

---

## Layout and stacking (window chrome)

### Portal

`ActivityIsland` uses `createPortal(..., mainWindowPortalRoot())` (`#root`).

**Why:** The app root uses `overflow-hidden`. Mounting the island inside the main column clips expanded height and breaks titlebar alignment.

**Do not** move the island back into `App.tsx` layout without fixing overflow on ancestors.

### Positioning

```tsx
// Wrapper (pointer-events-none except island)
fixed top-0 left-1/2 -translate-x-1/2 z-[110]
pt-[6px]                    // centers 36px pill in 48px titlebar
overflow-visible            // expanded card extends below titlebar
max-w-lg

// Music mode swaps the centered classes for .rf-activity-island-portal--music (index.css):
// the slot spans the gap between the Music logo and MusicTopBar's Home + search group
// (sized from --rf-music-search-w) and uses justify-content: safe center.

// DynamicIsland (pointer-events-auto)
WebkitAppRegion: "no-drag"  // Tauri: clicks hit island, not drag strip
```

Titlebar height token: `--rf-titlebar-h` in `src/index.css` (48px Cozy, 42px Compact; derived from `--rf-density`). The in-app island stays 36px and `--rf-island-top` centers it in either band. Content column uses `pt-[var(--rf-titlebar-h)]`.

### Z-index stack

| Layer | z-index | Purpose |
|-------|---------|---------|
| Drag region | 50 | Window drag strip |
| Expanded backdrop dismiss | 109 | Full-screen transparent button |
| Island portal wrapper | 110 | Pill + expanded card |
| Window controls | 100 | Right titlebar (separate fixed layer) |

Onboarding or coach marks must account for this ordering (see below).

### Shadow

`shadow-2xl` only when `state === "expanded"`. Compact pill has no shadow (functional shadow rule).

---

## Pointer events contract

| User action | Handler | Notes |
|-------------|---------|-------|
| Tap compact pill | Shell `onClick` → `setUserExpanded(true)` | Compact inner content is non-interactive |
| Tap expanded shell padding | Shell `onClick` → collapse | Rare; most area is ExpandedContent |
| Tap backdrop | `setUserExpanded(false)` | Only mounted when expanded |
| Escape | `setUserExpanded(false)` | window listener while expanded |
| Play/pause, skip, seek, open | Expanded buttons; all `stopPropagation` | Shell click must not collapse when using controls |
| Audio output (headphones) | `setAudioOutputDeviceId` on main; desktop overlay emits `audioOutput` control | Applies `setSinkId` on media el + analyser `AudioContext` when MES-routed |
| Open player (airplay icon) | `navigateToActivityOwningSurface` | Music → `setNavMode("music")`, video → `setActiveTab("player")` |

**Do not** remove `stopPropagation` from expanded controls without re-testing collapse behavior.

---

## Playback and content mapping

### Data flow

```text
MainPlaybackHost (music audio)  ─┐
PlayerView (video)               ├── MainPlaybackProvider → mainPlaybackBridge
                                  │
useCurrentActivity ← subscribeMainPlaybackBridge
ActivityIsland     ← useCurrentActivity + playback bridge for controls
DynamicIsland      ← content prop only
```

### `DynamicIslandContent` fields (built in `ActivityIsland`)

| Field | Source |
|-------|--------|
| `paused` | Island UI for play/pause icon |
| `waveformPaused` | `isStub \|\| paused` |
| `showTrackSkip` | `renderState === "main-music"` |
| `showExpandedControls` | `isExpanded && !isStub && hasSession` |
| `canSeek` | bridge has `seek` + duration > 0 + not stub |
| `accentColor` | Settings accent (`ActivityIsland`); waveform fallback when no cover or mini stub |
| `audioOutputDeviceId` | Persisted app-wide sink id (`audioOutputDevices.ts`); empty = system default |
| `audioOutputDevices` | Main-enumerated outputs (pushed to desktop overlay; overlay webview cannot list devices) |

Expanded headphones control opens an in-place `MusicMenuPanel` (library theme) under the icon; it is not portaled because the island window only takes clicks on the island itself. Routes output on the owning main media element. Desktop overlay is remote only: selection goes through `DesktopIslandControl` `{ type: "audioOutput"; deviceId }` and is applied on main (including `AudioContext.setSinkId` when the island waveform uses a media-element source).

### Video bridge note

`PlayerView` uses `MainPlaybackProvider` with `liveTelemetry`. Time/paused/duration patch from the `<video>` element on `timeupdate`; provider preserves live telemetry when refreshing callbacks. **Do not** republish stale React state over live video telemetry when touching `MainPlaybackContext`.

### Stub mode (`mini-owned`)

Mini player owns playback. Island shows cover + stub label; expanded controls hidden (`showExpandedControls` false). Play/open navigates via `navigateToActivityOwningSurface`.

---

## App integration

```tsx
// App.tsx
{!shellBlocked && <ActivityIsland />}
```

`shellBlocked = Boolean(postInstall)` only. **Onboarding no longer factors into this guard.** `ActivityIsland` is mounted whenever the shell isn't post-install-blocked, including for the entire duration of onboarding — it just renders `null` while onboarding is occupying the island (see "Onboarding occupancy" below).

Music mode: island portal still renders above `MusicShell` when away from music surface (e.g. user switched to default mode while audio continues via `MainPlaybackHost`).

---

## Desktop overlay (minimized / tray-hidden)

When the **main** window is OS-minimized or hidden to tray, and playback is **main-owned** (`main-music` / `main-video`), a separate transparent always-on-top webview (`label: island`) shows only the Dynamic Island at the **top center** of the monitor the main window was on (cached before minimize/hide; falls back to primary).

**Show rules**

- Triggers: minimize **or** close-to-tray hide (`ruforge:main-hidden` from Rust CloseRequested path).
- Session required: active main-owned session (paused still counts).
- Suppress when `activityOwner` is mini (`video-mini` / `music-mini`): mini is already the surface.
- Hide when main is restored/shown, session ends, or mini takes ownership.

**Architecture**

- Media stays in `main`. Overlay is remote control only (no media element).
- Events: `desktop-island-state` (main → island), `desktop-island-control` (island → main). Control types include play/seek/skip/volume/mute/loop/`audioOutput`/open/popOut.
- Both events are payload-free pings. The state (latest slot) and controls (queue) go through `src/lib/privateMailbox.ts` and the `private_mailbox_*` commands, because a targeted `emitTo` still reaches any webview listening with the `Any` target, including the youtube.com Explorer.
- Window width is fixed at 366 (resize and re-center are two calls and the webview repaints late, so a width change slides the pill). Height hugs the pill (52) and is 220 / 272 when expanded for the shadow and audio output menu (`islandOverlayBounds`). `useIslandOverlayBounds` grows the window at once and shrinks it only after the spring settles (600 ms). Rust keeps the last bounds so a re-show does not reset them.
- Click-through: `useIslandClickThrough` polls `island_cursor_position` every 50 ms and calls `set_island_click_through` so the window ignores the cursor unless it is over `[data-island-hit]` (never mid-press). Clicks in the transparent margin reach whatever is underneath.
- Expanded collapses on Escape or when the overlay window blurs (click outside).
- Placement uses the main window's monitor (`note_main_window_monitor` on move/resize and before tray hide); minimized outer coords are ignored so the island does not jump to the primary display.
- Reuses `DynamicIsland` presentation; does not mount idle empty pill on the desktop (window hidden when nothing to show).
- Monitor: the foreground window's monitor first (`foreground_monitor`, skips the island itself), then the one under the cursor, then the cached main-window monitor, then primary. While visible and not expanded, the overlay calls `island_follow_active_monitor` every 750 ms; it moves only when the foreground window's monitor changed (cursor alone never moves it).
- Desktop pills are compact (`compactPills`): collapsed pills are 32 tall and 12 narrower; the in-app island stays at 36 to match the onboarding island in the same slot. Top gap is 4 physical px plus a 6px CSS inset.
- Expand/collapse: each content layer renders inside `IslandStage`, fixed to its own state's size and anchored top-center, so it never reflows while the shell springs; exiting layers keep their old size. The shell stays `overflow-hidden` until the expand spring completes (`sizeSettled`), then goes visible for the menus.

**Downloads and background notices (replaces the old bottom-right `notify` window)**

- While main is **unfocused** (not just minimized), the island shows active downloads: `download` state (280×36 pill: cover, title, % or spinner, `+N` queued) with `IslandProgressRing` traced around the edge.
- If music is also showing, the music `compact` pill stays and only the ring is added. Ring is CSS-geometry SVG so it follows the spring width.
- `deliverUserNotification` emits `desktop-island-notice` to main when RuForge is not focused; main shows it as a `notice` for ~4.5s. Foreground still uses the in-app toast.
- Clicking a download or notice pill restores main.

**Watchlist variant (new uploads from followed channels)**

- Source: `useWatchlistStore` `islandBatchIds` / `islandBatchAt`, filled by `handleNewUploads` only while RuForge is unfocused and `watchlistAlerts` is on. Main builds `IslandWatchlist` with `buildIslandWatchlist` (batch ids still unseen, faces up to 3, rows up to 6) and pushes it as `payload.watchlist`. Avatars resolve in main (`islandAvatars.ts`); the island never fetches.
- States: `watchlist` (collapsed pill, ~240×36: stacked channel avatars + "N new uploads") and `watchlist-expanded` (350×248, radius 24: header with faces, count and "Mark all seen"; up to 3 rows with 16:9 thumb, title, channel, Queue and Open; "+N more in RuForge"). Overlay bounds go to 380×272 while expanded (Rust caps at 420×280).
- Priority (`resolveOverlayIslandState`): watchlist expanded, music expanded, notice, `watchlist` while `takeover` (first 8 s of a batch) or when no music session, music compact, download, idle. After the takeover a single re-sync hands the slot back to music.
- Controls: `watchlistQueue`, `watchlistOpen`, `watchlistMarkAllSeen`, `watchlistShowAll`. Main resolves every id against its own snapshot (`islandWatchlistControls.ts`) and ignores unknown ids, seen rows and upcoming rows for Queue. Open and "+N more" restore main first.
- Collapse on Escape, blur, focus loss, and when `watchlist` becomes null. Main clears the batch when it regains focus.

**Notifications variant (experiment, Settings > Debugging > Notifications in island)**

- Main window only. `notifications` state (400 wide, height fits the panel's measured content up to 560 or the viewport, radius 24) renders the shared `NotificationCenterPanel`; props come from `useIslandNotifications` so `DynamicIsland` stays store-free.
- Driven by the same `popoverOpen` flag as the bell popover. With the flag on, `NotificationCenterPopover` skips Host A and Host B but still hides the Explorer via `setNativeSurfaceCoveredBy("popover")` (`src/lib/nativeSurfaceCover.ts`; on Linux it hides Music Explore too), since the island panel is page DOM under the child webview.
- Entry points: bell, and tapping the empty idle pill (`idleTappable`). Wins over notice, update, download and music expanded while open. Closes on backdrop, Escape, shell padding click, or surface change.

**Do not** drive desktop overlay from Zustand inside `DynamicIsland.tsx`. Keep bridge apply logic in `desktopIslandBridge.ts` / `useDesktopIslandOverlay.ts`.

---

## Safe change guide (for agents)

### Allowed without animation risk

- Copy, typography, colors, spacing **inside** fixed expanded layout (350×184).
- Adding non-interactive badges in compact/expanded content.
- New handlers wired from `ActivityIsland` through existing callback props.
- Waveform bar fill: blurred cover slices (`ActivityIslandWaveform` + `.rf-island-waveform-art-bg`). No canvas palette extraction on the island path.
- Waveform response: each band tracks its own adaptive floor and ceiling (`islandBandRange.ts`, fast to widen, slow to narrow) and reports where the current sample sits between them, so bars ride the middle and move independently. No shared AGC boost; volume gain only scales down (mute). Band value is mostly average with some peak, since the peak bin alone pins near max.
- Waveform shape: one mirrored lens (28x16), not bars. The five band levels set the crests of a Catmull-Rom top edge, the bottom mirrors it, and both taper to points at the ends. Drawn as a CSS `clip-path: path()` over the blurred cover with a top sheen (`.rf-island-waveform-sheen`). Silence is a 1px-thick ribbon. A white top sheen (`.rf-island-waveform-bar::after`) gives a glassy tube look. No outline.
- Tests in `activityIslandResolve.test.ts`.

### Change with care (read this doc first)

- `ISLAND_DIMENSIONS` sizes: update expanded layout padding if height/width change.
- `ISLAND_SPRING`: product feel change; verify compact ↔ expanded ↔ idle.
- `showExpandedControls` conditions: affects whether scrubber/controls appear.
- z-index or portal target: test against titlebar drag, window controls, onboarding.
- `shellBlocked` interaction: onboarding z-index vs 109/110.

### Do not do (common breakages)

| Anti-pattern | Why it breaks |
|--------------|----------------|
| Second morphing wrapper around `DynamicIsland` | Double animation, layout fight |
| Replace single shell with separate compact/expanded components | Loses morph; reintroduces flash |
| Mount island inside `overflow-hidden` ancestor without portal | Expanded top clipped |
| Vertically center expanded island in a 48px-tall flex row | Expanded grows upward off-screen |
| Animate inner content width/height for expand | Jank; violates perf rules |
| Drive expand by CSS class on App root instead of `state` prop | Bypasses AnimatePresence keys |
| Call `setActiveTab("player")` for music sessions | Breaks audio; use `navigateToActivityOwningSurface` |
| Read store inside `DynamicIsland.tsx` | Couples presentation to logic; hard to test/onboard |
| Remove `initial={false}` | First-show pop / double enter |
| Remove `originY: 0` | Expansion anchor wrong |
| Fade an island to `opacity: 0` and unmount on completion | Island "disappears" — there must always be exactly one pill (idle or otherwise) at the titlebar slot |
| Add a second always-mounted island component for onboarding/coach marks | Two competing pills; use the occupancy bridge to time-share the existing slot instead |
| Gate `ActivityIsland` mount on `onboardingOpen`/`shellBlocked` for onboarding | Reintroduces the gap this architecture closes; use `setOnboardingIslandOccupied` instead |

---

## Adding onboarding later

Onboarding lives in `src/components/onboarding/` + `src/lib/onboardingSteps.ts` (see `AGENTS.md` onboarding contract). The island is a good walkthrough target because it is discoverable and gesture-based.

### Recommended approach

1. **Add a registry step** in `onboardingSteps.ts` (copy + optional media under `src/assets/onboarding/`).
2. **Run after `shellBlocked` clears** so `ActivityIsland` is mounted (same pattern as post-install → onboarding chain in `App.tsx`).
3. **Coach mark / spotlight** should sit **below** the island (`z < 109`) or use a cutout that does not intercept island clicks (`pointer-events-none` on overlay, hole over pill).
4. **Do not mount a fake island** for the tutorial. Prefer:
   - **Option A:** Real playback session (user starts music/video, navigates away, then step highlights compact pill).
   - **Option B:** Dev-only demo flag on `ActivityIsland` that forces `userExpanded` + mock `content` (keep behind `import.meta.env.DEV` or explicit debug setting; never ship fake playback in production).
5. **If demonstrating expand:** call flow that sets `userExpanded` through a ref or tiny context **owned by `ActivityIsland`**, not by duplicating `DynamicIsland` in onboarding UI.
6. **Dismiss expanded state** when onboarding step advances (`setUserExpanded(false)` in step cleanup) so backdrop (`z-109`) does not block onboarding chrome.

### Suggested extension point (not implemented yet)

If onboarding needs programmatic control, add to `ActivityIsland` only:

```tsx
// Example future API — implement when onboarding step is authored
export type ActivityIslandDemoController = {
  forceExpanded: boolean;
  mockContent?: Partial<DynamicIslandContent>;
};
```

Wire via React context consumed **only** by `ActivityIsland`, merging mock content over real activity when demo flag set. **`DynamicIsland` props stay the same.**

### Onboarding step ideas (product)

- Step 1: compact pill appears when you leave the player while something plays.
- Step 2: tap pill to expand; show scrubber + controls.
- Step 3: tap open icon returns to music mode or player (mode-aware).

### Onboarding island (Alt radial step)

`OnboardingIsland.tsx` reuses the titlebar portal slot (`z-110`, `pt-[6px]`) but is **not** `ActivityIsland`. It mounts during onboarding island steps only (`OnboardingFlow`), portaled to `#root` via `mainWindowPortalRoot()` (same as `ActivityIsland`).

- **Compact:** `Switch app modes · hold` + key cap until ring completes; then `Click` + RuForge icon + `to change modes` (latched); upward fade; 268×36 pill.
- **Outer progress:** holding Alt fills the pill perimeter (~500ms); release early resets; ring hides once complete.
- **Complete:** radial center click triggers celebrate (~1.6s) then unmount; `onboardingLastSeenVersion` persisted so the pill does not return until a new step ships (Settings > Debugging replay resets last-seen to `0.0.0`).
- **Expanded (tap pill):** placeholder GIF + caption; 350×268 shell with backdrop at `z-109`. Alt-hold progress still works while expanded.
- **No full-screen onboarding overlay for island steps.** The island steps stay a pill. The first-run welcome cards (`src/components/welcome/`) are shipped and separate: they run once on a fresh install, and in a session where they ran the island offers only the Alt tip per the tip budget (`src/lib/starterProgress.ts`).
- **Shell block:** onboarding never sets `shellBlocked`; Alt radial stays enabled.

#### Phases

`OnboardingIsland` phases: `"active"` → `"celebrate"` ("nice!" ~1s) → `"idle"` (empty pill, releases occupancy) → unmount via `onDismiss()`. Timers use a stable dismiss ref so parent re-renders do not reset the countdown.

#### Onboarding occupancy bridge

Two islands exist in the tree simultaneously during onboarding (`OnboardingIsland` + always-mounted `ActivityIsland`), so a pub/sub in `onboardingRadialBridge.ts` arbitrates which one renders:

```ts
// OnboardingIsland: publishes occupancy on every phase change
setOnboardingIslandOccupied(phase !== "idle");
// on unmount: setOnboardingIslandOccupied(false)

// ActivityIsland: subscribes via useSyncExternalStore
const onboardingOccupied = useSyncExternalStore(
  subscribeOnboardingIslandOccupiedChange,
  getOnboardingIslandOccupied,
  getOnboardingIslandOccupied,
);
if (onboardingOccupied) return null;
```

- While `OnboardingIsland` is in `"active"` or `"celebrate"`, `ActivityIsland` renders `null` — no double pill.
- The moment `OnboardingIsland` reaches `"idle"`, occupancy flips to `false` and `ActivityIsland` resumes rendering its own `idle`/`compact`/`expanded` pill immediately (before `OnboardingIsland` has even unmounted), per the dims/content invariant above.
- **Precedence rule:** onboarding hint takes priority until dismissed; real playback activity (even if it starts mid-onboarding) only becomes visible once onboarding reaches `idle` and releases occupancy.
- If you add more onboarding island steps or other overlays that share this slot, they must follow the same occupancy contract — never assume `ActivityIsland` is unmounted; assume it's suppressed via this flag.

### Verification checklist after any island/onboarding change

- [ ] Start video, leave player tab: compact pill visible, waveform moves, top not clipped.
- [ ] Tap pill: expands downward to full 350×184, backdrop dismiss works.
- [ ] Play/pause, seek, skip (music), open player: correct mode navigation.
- [ ] Start music in music mode, switch to default mode: pill visible; open goes to music mode, audio continues.
- [ ] Return to owning surface: pill returns to idle (empty pill stays visible), no orphan backdrop.
- [ ] Escape collapses expanded state.
- [ ] With post-install open: island hidden entirely.
- [ ] Onboarding island step plays through to completion: hint → celebrate ("nice!") → idle pill, with **no flash/disappear/pop** at any transition, including the final handoff to `ActivityIsland`.
- [ ] Start real playback mid-onboarding: activity pill stays hidden until the onboarding hint reaches idle/dismisses (precedence rule).
- [ ] Resize window: pill stays centered horizontally, aligned to titlebar (Music: centered in the logo-to-Home gap, never over the search pill, down to the 900px min width).
- [ ] Play content, minimize main: desktop island appears top-center; expand + transport work; Open restores main.
- [ ] Play content, close-to-tray: desktop island appears; restore via tray Show hides it.
- [ ] Mini owns playback + minimize main: no desktop island.

---

## Related docs

- `AGENTS.md`: Shipped log, onboarding contract, pointer to this file.
- `STATE.md`: Current release focus.
- `docs/ruforge/plans/`: Feature specs (if any island-specific plan exists).

When you change expand behavior or animation constants, append one line to the `AGENTS.md` Shipped log under the current `(unreleased)` version. If you discover a new invariant or usability rule, append it **here** (see `AGENTS.md` Dynamic Island section).
