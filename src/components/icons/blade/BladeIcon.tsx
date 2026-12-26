import type { SVGProps } from "react";
import { cn } from "@/lib/utils";
import { BLADE_SHAPES, type BladeName } from "./bladeShapes";
import "./bladeIcons.css";

type BladeIconProps = Omit<SVGProps<SVGSVGElement>, "name"> & {
  name: BladeName;
  size?: number;
};

export function BladeIcon({ name, size = 16, className, children, ...rest }: BladeIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      fillRule="evenodd"
      aria-hidden
      {...rest}
      className={cn("blade", className)}
      data-blade={name}
    >
      {BLADE_SHAPES[name].map(({ p, d }) => (
        <path key={p} data-p={p} d={d} />
      ))}
      {children}
    </svg>
  );
}
