import type { CSSProperties } from "react";
import { guideHost, type GuideOpenMode, type GuideResource } from "../../lib/guides";
import { cn } from "@/lib/utils";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { useSiteColor, useSiteIcon } from "../siteLook";
import { CARD_SURFACE, OPEN_MODE } from "./resourceCardTokens";

/** The site's own icon, crisp on a neutral tile; a letter until (or unless) one is found. */
export function SiteTile({
  url,
  name,
  className,
  iconClassName = "h-7 w-7",
}: {
  url: string;
  name: string;
  className?: string;
  iconClassName?: string;
}) {
  const icon = useSiteIcon(url);
  const letter = (name.trim()[0] ?? guideHost(url)[0] ?? "?").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[color:var(--rf-field)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]",
        className,
      )}
    >
      {icon ? (
        <img src={icon} alt="" draggable={false} className={cn("object-contain", iconClassName)} />
      ) : icon === null ? (
        <span className="text-[19px] font-bold text-stone-400">{letter}</span>
      ) : null}
    </span>
  );
}

/** Banner tinted from the site's own icon, the icon tile sitting on its lower edge, then the text. */
export function ResourceCardFace({
  resource,
  active,
  mode = resource.open,
}: {
  resource: GuideResource;
  active?: boolean;
  mode?: GuideOpenMode;
}) {
  const { Icon, action, tip } = OPEN_MODE[mode];
  const icon = useSiteIcon(resource.url);
  const color = useSiteColor(resource.url);
  return (
    <>
      <span
        aria-hidden
        style={color ? ({ "--site": color } as CSSProperties) : undefined}
        className="relative block h-[72px] overflow-hidden bg-[linear-gradient(150deg,color-mix(in_srgb,var(--site,var(--rf-field-hover))_34%,var(--rf-well-raised))_0%,color-mix(in_srgb,var(--site,var(--rf-field))_12%,var(--rf-well-raised))_100%)]"
      >
        {icon ? (
          <img
            src={icon}
            alt=""
            draggable={false}
            className={cn(
              "absolute -top-5 right-12 h-28 w-28 rotate-[-14deg] object-contain opacity-[0.16] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
              active && "-rotate-[6deg] scale-110",
            )}
          />
        ) : null}
      </span>
      <span
        data-tooltip={tip}
        className={cn(
          "absolute right-3 top-3 flex h-8 items-center rounded-full px-2 text-[12px] font-semibold transition-colors duration-200",
          CARD_SURFACE,
          active ? "text-[color:var(--accent)]" : "text-stone-400",
        )}
      >
        <span
          className={cn(
            "overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-out",
            active ? "max-w-[120px] pl-1 pr-1.5 opacity-100" : "max-w-0 opacity-0",
          )}
        >
          {action}
        </span>
        <Icon size={16} strokeWidth={2.25} />
      </span>
      <span className="relative -mt-7 block px-4">
        <SiteTile
          url={resource.url}
          name={resource.name}
          className="h-14 w-14 rounded-[16px] outline-[5px] outline-[color:var(--rf-well-raised)]"
          iconClassName="h-8 w-8"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col px-4 pb-4 pt-3">
        <span className="text-[15px] font-bold leading-tight text-stone-50">
          <HoverMarqueeText text={resource.name || "Name"} active={active} />
        </span>
        <span className="mt-1.5 line-clamp-2 min-h-[2.8em] text-[13px] font-medium leading-[1.4] text-stone-400">
          {resource.line}
        </span>
        <span className="mt-3 flex min-w-0 items-center gap-1.5 text-[11.5px] font-semibold text-stone-500">
          <span className="truncate">{guideHost(resource.url)}</span>
          {resource.credit ? (
            <>
              <span aria-hidden className="text-stone-700">
                ·
              </span>
              <span className="truncate font-medium text-stone-600">by {resource.credit}</span>
            </>
          ) : null}
        </span>
      </span>
    </>
  );
}
