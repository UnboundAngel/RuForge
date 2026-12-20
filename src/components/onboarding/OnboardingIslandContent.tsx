import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

import type { OnboardingGuidePhase, OnboardingIslandStep } from "@/lib/onboardingSteps";
import { CelebrateHint } from "./CelebrateBurst";
import { CompactHint, type CompactGuideInfo } from "./CompactHint";
import { ExpandedDemo } from "./ExpandedDemo";
import { GuideChecklistCard, GuideExpanded } from "./GuideExpanded";
import { SHRINK_EASE } from "./islandShared";

function IdleHint() {
  return (
    <motion.div
      key="idle"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.14, ease: SHRINK_EASE } }}
      exit={{ opacity: 0, transition: { duration: 0.12, ease: SHRINK_EASE } }}
      className="absolute inset-0 pointer-events-none"
      aria-hidden
    />
  );
}

type OnboardingIslandContentProps = Pick<
  OnboardingIslandStep,
  | "compactPurpose"
  | "compactFollowUp"
  | "compactVariant"
  | "expandedCaption"
  | "mediaSrc"
  | "mediaAlt"
  | "mediaObjectFit"
  | "doneLabel"
> & {
  contentKey: string;
  celebrateStage: 0 | 1;
  guidePhases: readonly OnboardingGuidePhase[] | undefined;
  guideIndex: number;
  currentGuide: OnboardingGuidePhase | null | undefined;
  introClip: OnboardingGuidePhase["clip"] | undefined;
  lightboxUrl: string | undefined;
  lightboxOpen: boolean;
  isTapSettings: boolean;
  holdComplete: boolean;
  guideInfo: CompactGuideInfo | null;
  onContinue: () => void;
  onOpenLightbox: () => void;
};

export function OnboardingIslandContent({
  compactPurpose,
  compactFollowUp,
  compactVariant,
  expandedCaption,
  mediaSrc,
  mediaAlt,
  mediaObjectFit = "cover",
  doneLabel,
  contentKey,
  celebrateStage,
  guidePhases,
  guideIndex,
  currentGuide,
  introClip,
  lightboxUrl,
  lightboxOpen,
  isTapSettings,
  holdComplete,
  guideInfo,
  onContinue,
  onOpenLightbox,
}: OnboardingIslandContentProps) {
  return (
    <AnimatePresence initial={false}>
      {contentKey === "celebrate" ? (
        <CelebrateHint
          key="celebrate"
          label={celebrateStage === 1 && doneLabel ? doneLabel : "nice!"}
        />
      ) : contentKey === "idle" ? (
        <IdleHint key="idle" />
      ) : contentKey === "guide-card" && guidePhases ? (
        <GuideChecklistCard key="guide-card" phases={guidePhases} index={guideIndex} />
      ) : contentKey.startsWith("guide-") && currentGuide ? (
        <GuideExpanded
          key={contentKey}
          caption={currentGuide.expandedCaption}
        />
      ) : contentKey === "expanded" && (mediaSrc || introClip) ? (
        <ExpandedDemo
          key="expanded"
          mediaSrc={mediaSrc}
          mediaAlt={mediaAlt ?? ""}
          caption={expandedCaption}
          objectFit={mediaObjectFit}
          lightboxSrc={lightboxUrl}
          mediaPaused={lightboxOpen}
          showClickContinue={isTapSettings}
          clip={introClip}
          onContinue={isTapSettings ? onContinue : undefined}
          onOpenLightbox={lightboxUrl ? onOpenLightbox : undefined}
        />
      ) : (
        <CompactHint
          key="compact"
          purpose={compactPurpose}
          followUp={compactFollowUp}
          holdComplete={holdComplete}
          guide={guideInfo}
          demoIcon={guidePhases?.[0]?.icon}
          variant={compactVariant}
        />
      )}
    </AnimatePresence>
  );
}

export function OnboardingDismissButton({
  show,
  label,
  onDismiss,
}: {
  show: boolean;
  label: string;
  onDismiss: () => void;
}) {
  return (
    <AnimatePresence>
      {show ? (
        <motion.button
          key="dismiss"
          type="button"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1, transition: { duration: 0.16, ease: SHRINK_EASE } }}
          exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12, ease: SHRINK_EASE } }}
          onClick={onDismiss}
          data-tooltip="Dismiss tip"
          aria-label={`Dismiss ${label} tip`}
          className="absolute top-[6px] -right-[30px] flex h-6 w-6 items-center justify-center rounded-full bg-black text-stone-500 transition-colors hover:text-stone-100 focus-visible:text-stone-100 focus-visible:outline-none"
        >
          <X size={12} strokeWidth={2.5} />
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}
