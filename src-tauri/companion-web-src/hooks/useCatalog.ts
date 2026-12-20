import { useCallback, useEffect, useRef, useState } from "react";
import { requestIntro } from "../intro";
import { listOffline } from "../offline";
import { bootedCatalog, readCatalog, touchCatalog, writeCatalog } from "../catalogCache";
import { flushProgressQueue } from "../sideData";
import { runSaveQueue, setReachable } from "../offlineStore";
import { wipeCachedData } from "../storage";
import { usePullToRefresh } from "../components/PullToRefresh";
import { reloadIfNewBuild, useOnResume } from "../shellUpdate";
import { checkHealth, fetchLibrary, pairWithCode, postProgress } from "../api";
import { useFlash } from "../queueAdd";
import type { CompanionItem, SessionState } from "../types";
import { readPairingCode, SESSION_GATE_CODES, sessionStateForAuthCode } from "./sessionAuth";

const RECONNECT_BASE_MS = 5000;
const RECONNECT_MAX_MS = 30000;
const CATALOG_REFRESH_MAX_POLLS = 60;

const SESSION_ERRORS = new Set(["no_session", "invalid_session", "session_revoked", "expired"]);

export function useCatalog(flash: ReturnType<typeof useFlash>[1]) {
  const [session, setSession] = useState<SessionState>(() => (bootedCatalog() ? "paired" : "loading"));
  const [items, setItems] = useState<CompanionItem[]>(() => bootedCatalog()?.items ?? []);
  const [refreshing, setRefreshing] = useState(() => bootedCatalog()?.refreshing ?? false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [catalogAt, setCatalogAt] = useState<number | null>(() => bootedCatalog()?.fetchedAt ?? null);

  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelay = useRef(RECONNECT_BASE_MS);
  const reconnectInFlight = useRef(false);
  const catalogPollCount = useRef(0);
  const catalogPollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef<SessionState>("loading");
  const offlineModeRef = useRef(false);
  const offlinePickRef = useRef(false);
  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => {
    offlineModeRef.current = offlineMode;
    setReachable(!offlineMode);
    document.documentElement.classList.toggle("rf-offline", offlineMode);
    if (offlineMode) requestIntro("offline");
  }, [offlineMode]);

  const etagRef = useRef<string | null>(null);
  const hasCatalogRef = useRef(false);

  const applyRefreshing = (on: boolean) => {
    if (on) {
      setRefreshing(true);
      scheduleCatalogPoll();
    } else {
      setRefreshing(false);
      catalogPollCount.current = 0;
    }
  };

  const loadLibrary = useCallback(async (silent = false) => {
    // Offline picked from the menu holds until it is turned off, however reachable the PC is.
    if (offlinePickRef.current) return;
    if (!silent && !hasCatalogRef.current) setSession("loading");
    let result = await fetchLibrary(etagRef.current);
    if (!result.ok && result.error.kind === "session") {
      const pairingCode = readPairingCode();
      if (pairingCode) {
        const paired = await pairWithCode(pairingCode);
        if (!paired.ok && paired.error.kind !== "network") {
          await dropCatalog();
          setSession(sessionStateForAuthCode(paired.error.code ?? "invalid_pairing_code"));
          return;
        }
        if (paired.ok) {
          etagRef.current = null;
          result = await fetchLibrary();
        } else {
          result = { ok: false, error: { kind: "network" } };
        }
      }
    }
    if (!result.ok) {
      const code = result.error.code ?? "";
      if (result.error.kind === "session" || SESSION_ERRORS.has(code) || SESSION_GATE_CODES.has(code)) {
        await dropCatalog();
        setSession(sessionStateForAuthCode(code));
        return;
      }
      if (hasCatalogRef.current) {
        // Saves outlive their PC entry, so a copy removed on the PC still plays here.
        const saved = await listOffline();
        setItems((cur) => {
          const known = new Set(cur.map((i) => i.id));
          const extra = saved.filter((e) => !known.has(e.id));
          return extra.length ? [...cur, ...extra] : cur;
        });
        setOfflineMode(true);
        setSession("paired");
      } else if (!silent || sessionRef.current !== "paired") {
        const saved = await listOffline();
        if (saved.length > 0) {
          setItems(saved);
          setOfflineMode(true);
          setSession("paired");
        } else {
          setSession("disconnected");
        }
      }
      scheduleReconnect();
      return;
    }
    reconnectDelay.current = RECONNECT_BASE_MS;
    if (offlineModeRef.current) {
      flash("Back online");
      void flushProgressQueue(postProgress);
      setReachable(true);
      void runSaveQueue();
    }
    setOfflineMode(false);
    setSession("paired");
    etagRef.current = result.etag;
    const now = Date.now();
    setCatalogAt(now);
    if (result.notModified) {
      void touchCatalog(now);
      return;
    }
    const nextItems = result.data.items ?? [];
    const busy = !!result.data.refreshing;
    hasCatalogRef.current = true;
    setItems(nextItems);
    void writeCatalog({ items: nextItems, etag: result.etag, refreshing: busy, fetchedAt: now });
    applyRefreshing(busy);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function dropCatalog() {
    hasCatalogRef.current = false;
    etagRef.current = null;
    setItems([]);
    setOfflineMode(false);
    setCatalogAt(null);
    await wipeCachedData();
  }

  function scheduleReconnect() {
    if (reconnectInFlight.current) return;
    if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    reconnectTimer.current = setTimeout(async () => {
      // The resume handler reloads the library, which restarts this loop if the PC is still away.
      if (document.hidden) return;
      reconnectInFlight.current = true;
      const alive = await checkHealth();
      reconnectInFlight.current = false;
      if (alive) {
        await loadLibrary(true);
      } else {
        reconnectDelay.current = Math.min(reconnectDelay.current * 1.5, RECONNECT_MAX_MS);
        scheduleReconnect();
      }
    }, reconnectDelay.current);
  }

  const scheduleCatalogPoll = useCallback(() => {
    if (catalogPollTimer.current) clearTimeout(catalogPollTimer.current);
    catalogPollCount.current += 1;
    if (catalogPollCount.current > CATALOG_REFRESH_MAX_POLLS) {
      setRefreshing(false);
      return;
    }
    catalogPollTimer.current = setTimeout(async () => {
      if (document.hidden) return;
      const result = await fetchLibrary(etagRef.current);
      if (!result.ok) return;
      if (result.notModified) {
        scheduleCatalogPoll();
        return;
      }
      const nextItems = result.data.items ?? [];
      const busy = !!result.data.refreshing;
      etagRef.current = result.etag;
      setItems(nextItems);
      void writeCatalog({ items: nextItems, etag: result.etag, refreshing: busy, fetchedAt: Date.now() });
      if (busy) {
        scheduleCatalogPoll();
      } else {
        setRefreshing(false);
        catalogPollCount.current = 0;
      }
    }, 3000);
  }, []);

  // Paint from the stored catalog first; the PC only confirms or replaces it.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cached = bootedCatalog() ?? (await readCatalog());
      if (cancelled) return;
      if (cached) {
        hasCatalogRef.current = true;
        setCatalogAt(cached.fetchedAt);
        etagRef.current = cached.etag;
        setItems(cached.items);
        setRefreshing(cached.refreshing);
        setSession("paired");
      }
      await loadLibrary(!!cached);
      if (!cancelled && cached?.refreshing && !catalogPollTimer.current) scheduleCatalogPoll();
    })();
    return () => {
      cancelled = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (catalogPollTimer.current) clearTimeout(catalogPollTimer.current);
    };
  }, [loadLibrary, scheduleCatalogPoll]);

  const pullRefresh = useCallback(async () => {
    await loadLibrary(true);
    // The offline flag lands on the next render.
    await new Promise((r) => window.setTimeout(r, 60));
    // The spinner easing away already says it worked; only a failure needs words.
    if (offlineModeRef.current) flash("Still can't reach your PC.");
    else void reloadIfNewBuild();
  }, [loadLibrary, flash]);
  const pull = usePullToRefresh({
    enabled: session === "paired",
    onRefresh: pullRefresh,
  });

  useOnResume(useCallback(() => {
    if (sessionRef.current === "paired") void loadLibrary(true);
  }, [loadLibrary]));

  useEffect(() => {
    if (session === "paired" && window.location.pathname !== "/paired") {
      window.history.replaceState(null, "", "/paired");
    }
  }, [session]);

  const pickOffline = useCallback((on: boolean) => {
    offlinePickRef.current = on;
    if (on) setOfflineMode(true);
    else void loadLibrary(true);
  }, [loadLibrary]);

  return {
    session,
    setSession,
    items,
    refreshing,
    offlineMode,
    offlineModeRef,
    catalogAt,
    etagRef,
    loadLibrary,
    pull,
    pickOffline,
  };
}
