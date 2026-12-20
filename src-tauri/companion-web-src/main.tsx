import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import App from "./App";
import { bootCatalog } from "./catalogCache";
import { installMotionVars } from "./motion";
import "./components/hidden.css";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
}

installMotionVars(document.documentElement);

const syncHidden = () => document.documentElement.toggleAttribute("data-page-hidden", document.hidden);
document.addEventListener("visibilitychange", syncHidden);
window.addEventListener("pagehide", () => document.documentElement.setAttribute("data-page-hidden", ""));
window.addEventListener("pageshow", syncHidden);
syncHidden();

const root = document.getElementById("root");
if (!root) throw new Error("No #root element");
// A new build lands in the cache and applies on the next cold launch or pull to refresh, never by reloading a page someone is looking at.
void bootCatalog().finally(() => createRoot(root).render(
  <StrictMode>
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
));
