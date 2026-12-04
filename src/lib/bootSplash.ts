const BOOT_ID = "rf-boot";
const OUT_CLASS = "rf-boot--out";
const HIDDEN_CLASS = "rf-boot--hidden";
const PREVIEW_ATTR = "preview";
/** sessionStorage: one splash per app session; survives dev refresh, clears on quit. */
export const BOOT_SEEN_SESSION_KEY = "rf-boot-seen";

/** Traced over the original boot art; keep in sync with the copy in index.html. */
const BOOT_HEART_PATH =
  "M676 642C670 600 720 575 780 580C840 585 880 640 960 635C1030 630 1075 580 1082 520C1088 475 1108 430 1101 397C1095 366 1072 360 1060 377C1046 395 1038 420 1035 440C1028 412 1008 397 983 399C955 401 940 425 948 450C958 485 1010 505 1080 515C1150 522 1230 472 1276 425";

const BOOT_INNER_HTML = `
  <svg class="rf-boot__art" viewBox="0 0 1920 1071" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <image class="rf-boot__owl" href="/boot/owl.webp" x="0" y="370" width="824" height="701" />
    <image class="rf-boot__cat" href="/boot/cat.webp" x="1188" y="0" width="732" height="685" />
    <path class="rf-boot__heart" pathLength="1" d="${BOOT_HEART_PATH}" />
  </svg>
  <div class="rf-boot__container" role="status" aria-live="polite" aria-label="Loading RuForge">
    <div class="rf-boot__title-wrap">
      <h1 class="rf-boot__title">RuForge</h1>
      <div class="rf-boot__progress"><div class="rf-boot__progress-fill"></div></div>
    </div>
  </div>
`;

let previewClickHandler: ((event: MouseEvent) => void) | null = null;
let previewKeyHandler: ((event: KeyboardEvent) => void) | null = null;

function getBootEl(): HTMLElement | null {
  return document.getElementById(BOOT_ID);
}

function ensureBootEl(): HTMLElement {
  let el = getBootEl();
  if (el) return el;

  el = document.createElement("div");
  el.id = BOOT_ID;
  el.dataset.mode = "default";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = BOOT_INNER_HTML;

  const root = document.getElementById("root");
  if (root?.parentNode) {
    root.parentNode.insertBefore(el, root);
  } else {
    document.body.prepend(el);
  }

  return el;
}

function detachPreviewClickHandler(): void {
  const el = getBootEl();
  if (el && previewClickHandler) {
    el.removeEventListener("click", previewClickHandler);
  }
  previewClickHandler = null;
  if (previewKeyHandler) {
    window.removeEventListener("keydown", previewKeyHandler, true);
  }
  previewKeyHandler = null;
}

/** index.html sets --rf-boot-accent once at launch; an accent changed since then would show stale in the preview. */
function syncPreviewAccent(): void {
  const root = document.documentElement;
  const accent = getComputedStyle(root).getPropertyValue("--accent").trim();
  if (accent) root.style.setProperty("--rf-boot-accent", accent);
}

export function isBootSplashSkipped(): boolean {
  return document.documentElement.dataset.bootSkip === "1";
}

export function isBootSplashPreview(): boolean {
  return getBootEl()?.dataset[PREVIEW_ATTR] === "1";
}

export function readBootNavMode(): "default" | "music" {
  try {
    return localStorage.getItem("ruforge-nav-mode") === "music" ? "music" : "default";
  } catch {
    return "default";
  }
}

export function syncBootNavMode(): void {
  const el = getBootEl();
  if (!el) return;
  el.dataset.mode = readBootNavMode();
}

export function hideBootSplashImmediate(): void {
  const el = getBootEl();
  if (!el) return;
  detachPreviewClickHandler();
  delete el.dataset[PREVIEW_ATTR];
  el.classList.remove(OUT_CLASS);
  el.classList.add(HIDDEN_CLASS);
  el.setAttribute("aria-hidden", "true");
}

export function dismissBootSplash(): void {
  if (!isBootSplashPreview() && isBootSplashSkipped()) return;

  const el = getBootEl();
  if (!el || el.classList.contains(OUT_CLASS)) return;

  detachPreviewClickHandler();
  delete el.dataset[PREVIEW_ATTR];
  el.classList.add(OUT_CLASS);
  el.setAttribute("aria-hidden", "true");

  window.setTimeout(() => {
    el.classList.remove(OUT_CLASS);
    el.classList.add(HIDDEN_CLASS);
  }, 480);
}

export function showBootSplashPreview(): void {
  const el = ensureBootEl();
  detachPreviewClickHandler();

  el.classList.remove(HIDDEN_CLASS, OUT_CLASS);
  el.dataset[PREVIEW_ATTR] = "1";
  el.dataset.mode = readBootNavMode();
  el.setAttribute("aria-hidden", "false");
  syncPreviewAccent();

  previewClickHandler = () => {
    dismissBootSplash();
  };
  el.addEventListener("click", previewClickHandler);

  // Capture phase so Esc closes the splash, not the Settings dialog hidden under it.
  previewKeyHandler = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    dismissBootSplash();
  };
  window.addEventListener("keydown", previewKeyHandler, true);
}
