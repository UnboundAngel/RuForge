import type { OnboardingGuidePhase } from "@/lib/onboardingSteps";

/** Height of the 16:10 clip across the card's 310px inner width. */
export const GUIDE_CLIP_H = 194;

const CHROME_H = 112;
const CARD_GAP = 8;
const CAPTION_MIN_H = 40;
const CAPTION_LINE_H = 18;
const CAPTION_CHARS_PER_LINE = 46;
const ACTION_HINT_H = 16 + CARD_GAP;

/** Card height for the current beat: the caption's lines, the action hint, and room for a clip when the beats have one. */
export function checklistCardHeight(withClip: boolean, beat: OnboardingGuidePhase | null | undefined): number {
  const captionH = Math.ceil((beat?.expandedCaption.length ?? 0) / CAPTION_CHARS_PER_LINE) * CAPTION_LINE_H;
  return (
    CHROME_H +
    Math.max(0, captionH - CAPTION_MIN_H) +
    (beat?.action ? ACTION_HINT_H : 0) +
    (withClip ? GUIDE_CLIP_H + CARD_GAP : 0)
  );
}
