export const GLANCE_POPOUT_QUERY = "glance-popout";
export const GLANCE_POPOUT_WINDOW_LABEL = "glance-popout";
/** Empty ping from main after a pin change; pop-out pulls via `glance_popout_session`. */
export const GLANCE_POPOUT_SESSION_EVENT = "glance-popout-session";

export type GlancePopoutSession = {
  gameId: string;
  gameName: string;
  /** Empty when no pin (empty-state strip). */
  url: string;
  name: string;
  accent: string;
  opacity: number;
};

export function glancePopoutSessionHasPage(session: GlancePopoutSession): boolean {
  return session.url.startsWith("https://");
}

export function isGlancePopoutDocument(): boolean {
  return new URLSearchParams(window.location.search).get("rfWindow") === GLANCE_POPOUT_QUERY;
}
