import type { ConfirmDialogOptions } from "./ConfirmDialog";

export type PendingConfirm = ConfirmDialogOptions & {
  resolve: (approved: boolean, optedOut: boolean) => void;
};

let host: ((pending: PendingConfirm) => void) | null = null;

/** The mounted host claims the asks; returns the release for its cleanup. */
export function claimConfirmHost(next: (pending: PendingConfirm) => void): () => void {
  host = next;
  return () => {
    if (host === next) host = null;
  };
}

/** Promise resolves `true` on confirm, `false` on cancel or if host is not mounted. */
export function askConfirm(options: ConfirmDialogOptions): Promise<boolean> {
  if (!host) {
    return Promise.resolve(false);
  }
  const mounted = host;
  return new Promise((resolve) => {
    mounted({ ...options, resolve });
  });
}

/** `askConfirm` plus the state of its "don't ask again" box, which only counts on confirm. */
export function askConfirmOptOut(
  options: ConfirmDialogOptions & { optOutLabel: string },
): Promise<{ approved: boolean; optedOut: boolean }> {
  if (!host) return Promise.resolve({ approved: false, optedOut: false });
  const mounted = host;
  return new Promise((resolve) => {
    mounted({ ...options, resolve: (approved, optedOut) => resolve({ approved, optedOut: approved && optedOut }) });
  });
}
