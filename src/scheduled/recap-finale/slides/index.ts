import type { SlideId } from "../types";
import { calendar } from "./calendar";
import { biggestDay, downloads } from "./downloads";
import { hours } from "./hours";
import { listening, topArtist, topSongs } from "./music";
import { firstSong, opener } from "./opening";
import { personality } from "./personality";
import { games, watching } from "./screen";
import { share } from "./share";
import type { SlideMaker } from "./slide";

export const SLIDES: Record<SlideId, SlideMaker> = {
  opener,
  "first-song": firstSong,
  listening,
  "top-artist": topArtist,
  "top-songs": topSongs,
  watching,
  games,
  downloads,
  "biggest-day": biggestDay,
  calendar,
  hours,
  personality,
  share,
};
