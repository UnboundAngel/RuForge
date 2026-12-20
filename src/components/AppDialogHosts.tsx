import { AuthorizeCleanupModal } from "./AuthorizeCleanupModal";
import { ExportBundleHost } from "./ExportBundleModal";
import { ConfirmDialogHost } from "./ConfirmDialog";
import { SystemCenterDialog } from "./system-center/SystemCenterDialog";

/** Dialogs that open from their own stores; the System Center renders before the confirm host so its confirms stack on top. */
export function AppDialogHosts() {
  return (
    <>
      <AuthorizeCleanupModal />
      <ExportBundleHost />
      <SystemCenterDialog />
      <ConfirmDialogHost />
    </>
  );
}
