import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useRuforgeStore } from "../../store/ruforgeStore";

type Status = { installed: string | null };
type Install = { version: string; changed: boolean };

/** uBlock Origin Lite for glance: installed version plus install, update and remove. */
export function useGlanceAdblock(active: boolean) {
  const notify = useRuforgeStore((s) => s.notify);
  const [installed, setInstalled] = useState<string | null>(null);
  const [busy, setBusy] = useState<"install" | "remove" | null>(null);

  const refresh = useCallback(async () => {
    try {
      setInstalled((await invoke<Status>("glance_adblock_status")).installed);
    } catch {
      setInstalled(null);
    }
  }, []);

  useEffect(() => {
    if (active) void refresh();
  }, [active, refresh]);

  const install = useCallback(async () => {
    const updating = installed !== null;
    setBusy("install");
    try {
      const r = await invoke<Install>("glance_adblock_install");
      if (!r.changed) notify(`uBlock Origin Lite ${r.version} is already the latest.`, "info");
      else notify(updating ? `uBlock Origin Lite updated to ${r.version}.` : `uBlock Origin Lite ${r.version} installed.`);
    } catch (e) {
      notify(`Could not get uBlock Origin Lite: ${typeof e === "string" ? e : "download failed"}.`, "error");
    } finally {
      setBusy(null);
      void refresh();
    }
  }, [installed, notify, refresh]);

  const remove = useCallback(async () => {
    setBusy("remove");
    try {
      await invoke("glance_adblock_remove");
      notify("uBlock Origin Lite removed. Glance is back to the built-in blocker.");
    } catch (e) {
      notify(`Could not remove uBlock Origin Lite: ${typeof e === "string" ? e : "unknown error"}.`, "error");
    } finally {
      setBusy(null);
      void refresh();
    }
  }, [notify, refresh]);

  return { installed, busy, install, remove };
}
