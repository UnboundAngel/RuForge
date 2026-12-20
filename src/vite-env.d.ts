/// <reference types="vite/client" />

/** Short git hash of the build, from `vite.config.ts`; "unknown" outside a checkout. */
declare const __RF_REVISION__: string;

interface Window {
  /** Set by index.html; tells its pre-React recovery screen that the app mounted. */
  __rfBootOk?: () => void;
}

declare module "*.svg" {
  const src: string;
  export default src;
}

declare module "*.mp4" {
  const src: string;
  export default src;
}
