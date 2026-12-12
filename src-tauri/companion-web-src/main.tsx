import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import App from "./App";
import { reloadWhenIdle } from "./shellUpdate";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
  // The shell opens from cache, so a new build would otherwise wait for the launch after next.
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "shell-updated") reloadWhenIdle();
  });
}

const root =document.getElementById("root");
if (!root) throw new Error("No #root element");
createRoot(root).render(
  <StrictMode>
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
