import { useCallback, useEffect, useRef, useState } from "react";
import type { DuplicateMatch } from "../../../duplicateDownload";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { DuplicateDownloadChoice } from "../../DuplicateDownloadDialog";

export function useDuplicateChoiceDialog(url: string) {
  const setDownloaderDuplicateDialogOpenInStore = useRuforgeStore(
    (s) => s.setDownloaderDuplicateDialogOpen,
  );
  const duplicateChoiceResolverRef = useRef<((choice: DuplicateDownloadChoice) => void) | null>(null);
  const [replaceDialogOpen, setReplaceDialogOpen] = useState(false);
  const [replaceDialogMatch, setReplaceDialogMatch] = useState<DuplicateMatch | null>(null);

  useEffect(() => {
    const resolve = duplicateChoiceResolverRef.current;
    if (resolve) {
      duplicateChoiceResolverRef.current = null;
      resolve("cancel");
    }
    setReplaceDialogOpen(false);
    setReplaceDialogMatch(null);
  }, [url]);

  const promptDuplicateChoice = useCallback((match: DuplicateMatch) => {
    return new Promise<DuplicateDownloadChoice>((resolve) => {
      duplicateChoiceResolverRef.current = resolve;
      setReplaceDialogMatch(match);
      setReplaceDialogOpen(true);
    });
  }, []);

  const handleDuplicateChoice = useCallback((choice: DuplicateDownloadChoice) => {
    const resolve = duplicateChoiceResolverRef.current;
    duplicateChoiceResolverRef.current = null;
    setReplaceDialogOpen(false);
    setReplaceDialogMatch(null);
    if (resolve) {
      resolve(choice);
    }
  }, []);

  useEffect(() => {
    setDownloaderDuplicateDialogOpenInStore(replaceDialogOpen);
    return () => {
      setDownloaderDuplicateDialogOpenInStore(false);
    };
  }, [replaceDialogOpen, setDownloaderDuplicateDialogOpenInStore]);

  return { replaceDialogOpen, replaceDialogMatch, promptDuplicateChoice, handleDuplicateChoice };
}
