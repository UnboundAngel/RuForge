import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

/** False only when the backend confirms no tray host exists; true while unknown. */
export function useTrayHostAvailable(): boolean {
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    let live = true;
    invoke<boolean>("tray_host_available")
      .then((ok) => {
        if (live) setAvailable(ok);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return available;
}
