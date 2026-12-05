import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 14, children, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

/** A bauble with a cap and loop, for the kicker. */
export function BaubleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 2.5v2.2" />
      <rect x="9.5" y="4.7" width="5" height="2.6" rx="0.8" />
      <circle cx="12" cy="14.3" r="7" />
      <path d="M5.6 12.4c2 1.4 4.2 2 6.4 2s4.4-.6 6.4-2" opacity={0.6} />
    </Icon>
  );
}
