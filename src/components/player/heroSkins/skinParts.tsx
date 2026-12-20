import { lazy, Suspense } from "react";
import type { HeroSkin } from "./heroSkin";

const CartoonDoodles = lazy(() => import("./cartoon/CartoonDoodles"));
const GothicOrnaments = lazy(() => import("./gothic/GothicOrnaments"));
const CountryOrnaments = lazy(() => import("./country/CountryOrnaments"));
const ElectroOrnaments = lazy(() => import("./electro/ElectroOrnaments"));
const ElectroBackdrop = lazy(() => import("./electro/ElectroBackdrop"));
const StreetOrnaments = lazy(() => import("./street/StreetOrnaments"));
const StreetBackdrop = lazy(() => import("./street/StreetBackdrop"));
const MuseumOrnaments = lazy(() => import("./museum/MuseumOrnaments"));
const MuseumBackdrop = lazy(() => import("./museum/MuseumBackdrop"));
const AeroOrnaments = lazy(() => import("./aero/AeroOrnaments"));
const AeroBackdrop = lazy(() => import("./aero/AeroBackdrop"));
const PunkOrnaments = lazy(() => import("./punk/PunkOrnaments"));
const PunkBackdrop = lazy(() => import("./punk/PunkBackdrop"));
const LofiOrnaments = lazy(() => import("./lofi/LofiOrnaments"));
const LofiBackdrop = lazy(() => import("./lofi/LofiBackdrop"));

const SCENE_SKINS: ReadonlySet<HeroSkin> = new Set(["electro", "street", "museum", "aero", "punk", "lofi"]);

/** Full-bleed scene layers for skins that replace the blurred-cover backdrop. */
export function SkinScene({ skin, coverSrc }: { skin: HeroSkin; coverSrc: string | null }) {
  if (!SCENE_SKINS.has(skin)) return null;
  return (
    <Suspense fallback={null}>
      {skin === "electro" && <ElectroBackdrop coverSrc={coverSrc} />}
      {skin === "street" && <StreetBackdrop coverSrc={coverSrc} />}
      {skin === "museum" && <MuseumBackdrop />}
      {skin === "aero" && <AeroBackdrop />}
      {skin === "punk" && <PunkBackdrop />}
      {skin === "lofi" && <LofiBackdrop />}
    </Suspense>
  );
}

/** Decoration around the jacket; must sit inside the sized art box so sibling layers share its vars. */
export function SkinOrnaments({
  skin,
  coverSrc,
  animate,
  bobbing,
}: {
  skin: HeroSkin;
  coverSrc: string | null;
  animate: boolean;
  bobbing: boolean;
}) {
  return (
    <Suspense fallback={null}>
      {skin === "cartoon" && <CartoonDoodles bobbing={bobbing} />}
      {skin === "gothic" && <GothicOrnaments animate={animate} coverSrc={coverSrc} />}
      {skin === "country" && <CountryOrnaments animate={animate} />}
      {skin === "electro" && <ElectroOrnaments />}
      {skin === "street" && <StreetOrnaments />}
      {skin === "museum" && <MuseumOrnaments />}
      {skin === "aero" && <AeroOrnaments animate={animate} coverSrc={coverSrc} />}
      {skin === "punk" && <PunkOrnaments />}
      {skin === "lofi" && <LofiOrnaments />}
    </Suspense>
  );
}
