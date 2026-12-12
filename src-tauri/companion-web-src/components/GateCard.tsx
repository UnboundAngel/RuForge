import { useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { SessionState } from "../types";
import { PairBackdrop } from "./PairBackdrop";
import "./pair.css";

const CODE_LEN = 8;

type Gate = Exclude<SessionState, "loading" | "paired">;

type Screen = {
  title: string;
  /** Only when the title alone leaves the user asking why. */
  sub?: string;
  steps?: ReactNode[];
};

const Sep = () => <span className="pair-where-sep" aria-hidden>›</span>;

const PC_WHERE = (
  <><strong>Settings</strong><Sep /><strong>Browser companion</strong><Sep /><strong>Pair a phone</strong></>
);

const LOCAL_WHERE = (
  <><strong>Settings</strong><Sep /><strong>Browser companion</strong><Sep /><strong>Copy link</strong></>
);

const REMOTE: Record<Gate, Screen> = {
  unpaired: { title: "Enter the code from your PC" },
  "session-lost": { title: "Pair again", sub: "RuForge signed this phone out." },
  expired: { title: "That code expired", sub: "Codes work once, for two minutes." },
  disconnected: {
    title: "Can't reach your PC",
    steps: [
      <>Open <strong>RuForge</strong> on your PC</>,
      <>Turn on <strong>Browser companion</strong> in Settings</>,
      <>Connect <strong>Tailscale</strong> on both devices</>,
    ],
  },
};

const LOCAL: Record<Gate, Screen> = {
  unpaired: { title: "Paste a pairing link or code" },
  "session-lost": { title: "Pair again", sub: "RuForge signed this browser out." },
  expired: { title: "That link expired", sub: "Links work once, for two minutes." },
  disconnected: {
    title: "RuForge is closed",
    steps: [
      <>Open <strong>RuForge</strong> on this PC</>,
      <>Turn on <strong>Browser companion</strong> in Settings</>,
    ],
  },
};

function isRemoteHost(): boolean {
  const h = window.location.hostname;
  return h !== "localhost" && h !== "127.0.0.1" && h !== "[::1]";
}

function isIosSafariTab(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  return ios && !standalone;
}

function cleanCode(raw: string): string {
  const fromLink = /[?&]c=([A-Za-z0-9]+)/.exec(raw)?.[1];
  return (fromLink ?? raw).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LEN);
}

function pickScreen(session: Gate, remote: boolean): Screen {
  const offline = remote && session === "disconnected" && typeof navigator !== "undefined" && !navigator.onLine;
  if (offline) return { title: "No internet on this phone", sub: "Connect to Wi-Fi or mobile data, then try again." };
  return (remote ? REMOTE : LOCAL)[session];
}

function ShareGlyph() {
  return (
    <svg className="pair-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-label="Share">
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

type Mood = "idle" | "checking" | "error" | "done";

/** The app icon heads every state at the same spot, so switching states never moves it. */
function Mark({ mood = "idle" }: { mood?: Mood }) {
  return (
    <div className={`pair-mark pair-mark--${mood}`}>
      <span className="pair-disc" aria-hidden>
        <span className="pair-disc-in">
          <span className="pair-disc-spin" />
          {mood === "done" ? (
            <svg className="pair-mark-badge" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="12" />
              <path d="m7 12.5 3.2 3.2L17 9" />
            </svg>
          ) : null}
        </span>
      </span>
      <img src="/apple-touch-icon.png" alt="" draggable={false} />
    </div>
  );
}

function Head({ title, sub, mood }: { title: string; sub?: string; mood?: Mood }) {
  return (
    <>
      <Mark mood={mood} />
      <h1 className="pair-title">{title}</h1>
      {sub ? <p className="pair-sub">{sub}</p> : null}
    </>
  );
}

/** Every state renders through this, so the backdrop keeps its place and phase when the state swaps. */
function Screen({ children, splash, lit }: { children: ReactNode; splash?: boolean; lit?: boolean }) {
  return (
    <div className={`pair-screen${splash ? " pair-screen--splash" : ""}`} aria-busy={splash || undefined}>
      <PairBackdrop lit={lit} />
      {children}
    </div>
  );
}

/** A code was just accepted: same frame as the code screen, so only the content below the title changes. */
function PairLoading({ pairing }: { pairing: boolean }) {
  if (!pairing) {
    return (
      <Screen splash>
        <img className="pair-splash-icon" src="/apple-touch-icon.png" alt="" draggable={false} />
      </Screen>
    );
  }
  return (
    <Screen lit>
      <div className="pair-column">
        <Head title="Paired" sub="Loading your library" mood="done" />
        <div className="pair-progress" role="progressbar" aria-label="Loading" />
      </div>
    </Screen>
  );
}

function CodeCells({ code, activeIndex, error }: { code: string; activeIndex: number; error: boolean }) {
  const cell = (i: number) => {
    const ch = code[i];
    const cls = ["pair-cell"];
    if (i === activeIndex) cls.push("pair-cell--active");
    if (ch) cls.push("pair-cell--filled");
    if (error) cls.push("pair-cell--error");
    return (
      <span key={i} className={cls.join(" ")} style={{ "--i": i } as CSSProperties}>
        {ch ? <span key={ch} className="pair-char">{ch}</span> : i === activeIndex ? <span className="pair-caret" /> : null}
      </span>
    );
  };
  return (
    <>
      <span className="pair-cell-group">{[0, 1, 2, 3].map(cell)}</span>
      <span className="pair-cell-group">{[4, 5, 6, 7].map(cell)}</span>
    </>
  );
}

function Steps({ items, onRetry }: { items?: ReactNode[]; onRetry: () => void }) {
  return (
    <>
      {items ? (
        <ol className="pair-steps">
          {items.map((item, i) => (
            <li key={i} className="pair-step">
              <span className="pair-step-num" aria-hidden>{i + 1}</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <button type="button" className="pair-cta" onClick={onRetry}>Try again</button>
      <p className="pair-hint">This page also retries on its own.</p>
    </>
  );
}

/** Hidden once the cells take focus: the iOS keyboard would cover it anyway. Hidden, not removed, so nothing above moves. */
function InstallTip({ hidden }: { hidden: boolean }) {
  return (
    <p className={`pair-tip${hidden ? " pair-tip--hidden" : ""}`} aria-hidden={hidden}>
      Tap <ShareGlyph /> then <strong>Add to Home Screen</strong> before pairing, so RuForge stays signed in on this phone.
    </p>
  );
}

function entryMood(pairing: boolean, pairError: string | null): Mood {
  if (pairing) return "checking";
  return pairError ? "error" : "idle";
}

function cellsClass(shaken: boolean, checking: boolean): string {
  return `pair-cells${shaken ? " pair-cells--shake" : ""}${checking ? " pair-cells--checking" : ""}`;
}

type Props = {
  session: SessionState;
  onRetry: () => void;
  onPair: (code: string) => Promise<"network" | "invalid" | null>;
};

export function GateCard({ session, onRetry, onPair }: Props) {
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  if (session === "loading" || session === "paired") return <PairLoading pairing={pairing} />;

  const remote = isRemoteHost();
  const screen = pickScreen(session, remote);

  if (session === "disconnected") {
    return (
      <Screen>
        <div className="pair-column">
          <Head title={screen.title} sub={screen.sub} />
          <Steps items={screen.steps} onRetry={onRetry} />
        </div>
      </Screen>
    );
  }

  const submit = async (value: string) => {
    if (value.length !== CODE_LEN || pairing) return;
    setPairing(true);
    setPairError(null);
    const err = await onPair(value);
    setPairing(false);
    if (!err) return;
    setPairError(err === "network" ? "Can't reach your PC right now." : "That code didn't work. Show a new one on your PC.");
    setShakeKey((k) => k + 1);
    setCode("");
    inputRef.current?.focus();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(code);
  };

  const activeIndex = focused && !pairing ? Math.min(code.length, CODE_LEN - 1) : -1;
  const mood = entryMood(pairing, pairError);

  return (
    <Screen>
      <form className="pair-column" onSubmit={onSubmit}>
        <Head title={screen.title} sub={screen.sub} mood={mood} />
        <label className="pair-code" onClick={() => inputRef.current?.focus()}>
          <input
            ref={inputRef}
            className="pair-code-input"
            value={code}
            onChange={(e) => {
              const next = cleanCode(e.target.value);
              setCode(next);
              setPairError(null);
              if (next.length === CODE_LEN) void submit(next);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-label="Pairing code"
            readOnly={pairing}
          />
          <span key={shakeKey} className={cellsClass(shakeKey > 0, pairing)} aria-hidden>
            <CodeCells code={code} activeIndex={activeIndex} error={pairError !== null} />
          </span>
        </label>
        {pairError ? (
          <p className="pair-hint pair-hint--error" role="alert">{pairError}</p>
        ) : (
          <p className="pair-hint">{pairing ? "Pairing..." : remote ? PC_WHERE : LOCAL_WHERE}</p>
        )}
        {remote && isIosSafariTab() ? <InstallTip hidden={focused || code.length > 0} /> : null}
      </form>
    </Screen>
  );
}
