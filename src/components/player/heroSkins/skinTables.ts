import { lazy } from "react";
import { ClassicVinylDisc } from "./classic/ClassicVinylDisc";
import type { HeroSkin } from "./heroSkin";

const CartoonVinylDisc = lazy(() => import("./cartoon/CartoonVinylDisc"));
const GothicVinylDisc = lazy(() => import("./gothic/GothicVinylDisc"));
const CountryVinylDisc = lazy(() => import("./country/CountryVinylDisc"));
const ElectroVinylDisc = lazy(() => import("./electro/ElectroVinylDisc"));
const StreetVinylDisc = lazy(() => import("./street/StreetVinylDisc"));
const MuseumVinylDisc = lazy(() => import("./museum/MuseumVinylDisc"));
const AeroCdDisc = lazy(() => import("./aero/AeroCdDisc"));
const PunkVinylDisc = lazy(() => import("./punk/PunkVinylDisc"));
const LofiReelDisc = lazy(() => import("./lofi/LofiReelDisc"));

export const COVER_FACE_FRAME: Record<HeroSkin, string> = {
  classic:
    "relative z-10 block h-full w-full overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl ring-1 ring-white/10",
  // Right/bottom inset leaves room for the hard shadow inside the jacket clip.
  cartoon:
    "relative z-10 block h-[calc(100%-8px)] w-[calc(100%-8px)] overflow-hidden rounded-[22px] border-[4px] border-[#f4ecdc] bg-black shadow-[8px_8px_0_0_rgba(0,0,0,0.9)]",
  gothic: "relative z-10 block h-full w-full overflow-hidden bg-black",
  country: "relative z-10 block h-full w-full overflow-hidden bg-black",
  electro: "relative z-10 block h-full w-full overflow-hidden bg-black",
  street: "relative z-10 block h-full w-full overflow-hidden bg-black",
  museum: "relative z-10 block h-full w-full overflow-hidden bg-black",
  aero: "relative z-10 block h-full w-full overflow-hidden rounded-[18px] bg-black",
  punk: "relative z-10 block h-full w-full overflow-hidden bg-black",
  lofi: "relative z-10 block h-full w-full overflow-hidden rounded-[10px] bg-black",
};

export const SKIN_BACKDROP: Partial<Record<HeroSkin, string>> = {
  gothic:
    "bg-[radial-gradient(ellipse_at_center,rgba(40,0,4,0.25)_20%,rgba(18,0,2,0.7)_65%,rgba(0,0,0,0.92)_100%)]",
  country:
    "bg-[radial-gradient(ellipse_at_center,rgba(120,75,30,0.2)_20%,rgba(45,25,10,0.65)_68%,rgba(12,7,3,0.9)_100%)]",
  electro:
    "bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55)_10%,rgba(0,0,0,0.88)_55%,#000_100%)]",
};

export const SKIN_DISC: Record<HeroSkin, React.ComponentType<{ coverSrc: string | null }>> = {
  classic: ClassicVinylDisc,
  cartoon: CartoonVinylDisc,
  gothic: GothicVinylDisc,
  country: CountryVinylDisc,
  electro: ElectroVinylDisc,
  street: StreetVinylDisc,
  museum: MuseumVinylDisc,
  aero: AeroCdDisc,
  punk: PunkVinylDisc,
  lofi: LofiReelDisc,
};
