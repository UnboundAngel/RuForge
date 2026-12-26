import { useRef, useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import { useAppLogo } from "@/lib/appLogo";
import { cn } from "@/lib/utils";
import { isDevCaptureEnabled } from "@/lib/devCaptureGate";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useSystemCenterStore } from "@/components/system-center/systemCenterStore";
import { useDevCaptureChrome } from "./devCaptureChromeContext";
import {
  DevCaptureTriggerContextMenu,
  type DevCaptureTriggerContextMenuState,
} from "./DevCaptureTriggerContextMenu";

type RuForgeCaptureTriggerProps = {
  screenLabel: string;
  className?: string;
  imgClassName?: string;
};

type LogoButtonProps = Omit<RuForgeCaptureTriggerProps, "screenLabel"> & {
  buttonRef?: React.Ref<HTMLButtonElement>;
  onContextMenu?: (e: React.MouseEvent) => void;
};

const NO_DRAG = { WebkitAppRegion: "no-drag" } as CSSProperties;

function LogoButton({ className, imgClassName = "h-8 w-8 object-cover", buttonRef, onContextMenu }: LogoButtonProps) {
  const logo = useAppLogo(32);
  const show = useSystemCenterStore((s) => s.show);
  const away = useSystemCenterStore((s) => s.logo === "away");
  return (
    <motion.button
      ref={buttonRef}
      type="button"
      data-rf-capture-trigger
      data-tooltip="My RuForge"
      className={cn("relative shrink-0 cursor-pointer overflow-hidden transition-[filter] hover:brightness-110", imgClassName, className)}
      style={NO_DRAG}
      aria-label="Open My RuForge"
      onClick={() => show()}
      onContextMenu={onContextMenu}
      whileTap={{ scale: 0.94 }}
    >
      {/* Lifted out while the System Center is open: the logo itself sits in the panel. */}
      <img
        src={logo}
        width={32}
        height={32}
        alt=""
        className={cn(imgClassName, "transition-opacity duration-200", away && "opacity-0")}
      />
    </motion.button>
  );
}

/** The logo opens the System Center; with dev captures on, its right-click menu also captures. */
export function RuForgeCaptureTrigger({ screenLabel, className, imgClassName }: RuForgeCaptureTriggerProps) {
  const showDebuggingSettings = useRuforgeStore((s) => s.settings.showDebuggingSettings);
  if (!isDevCaptureEnabled(showDebuggingSettings)) {
    return <LogoButton className={className} imgClassName={imgClassName} />;
  }
  return <CaptureEnabledLogo screenLabel={screenLabel} className={className} imgClassName={imgClassName} />;
}

function CaptureEnabledLogo({ screenLabel, className, imgClassName }: RuForgeCaptureTriggerProps) {
  const { captureFromTrigger, capturing, hasLastCapture, openLastCapture, goToDevCaptures } = useDevCaptureChrome();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [contextMenu, setContextMenu] = useState<DevCaptureTriggerContextMenuState | null>(null);

  const capture = () => {
    if (capturing || !buttonRef.current) return;
    void captureFromTrigger(buttonRef.current.getBoundingClientRect(), screenLabel);
  };

  return (
    <>
      <LogoButton
        buttonRef={buttonRef}
        className={className}
        imgClassName={imgClassName}
        onContextMenu={(e) => {
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY });
        }}
      />
      <DevCaptureTriggerContextMenu
        menu={contextMenu}
        hasLastCapture={hasLastCapture}
        capturing={capturing}
        onCapture={capture}
        onEditLast={() => void openLastCapture()}
        onOpenLibrary={goToDevCaptures}
        onClose={() => setContextMenu(null)}
      />
    </>
  );
}
