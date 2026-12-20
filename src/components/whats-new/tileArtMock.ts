// Bundled CC0 stand-ins (sources in src/assets/whats-new/mock/CREDITS.md) for libraries too empty to fill a tile.
import coverCity from "@/assets/whats-new/mock/cover-city.webp";
import coverConcert from "@/assets/whats-new/mock/cover-concert.webp";
import coverRoad from "@/assets/whats-new/mock/cover-road.webp";
import coverTrails from "@/assets/whats-new/mock/cover-trails.webp";
import coverVinyl from "@/assets/whats-new/mock/cover-vinyl.webp";
import coverWave from "@/assets/whats-new/mock/cover-wave.webp";
import gameCaves from "@/assets/whats-new/mock/game-caves.webp";
import gameDusk from "@/assets/whats-new/mock/game-dusk.webp";
import gameForest from "@/assets/whats-new/mock/game-forest.webp";
import gameSpace from "@/assets/whats-new/mock/game-space.webp";
import gameSunny from "@/assets/whats-new/mock/game-sunny.webp";
import gameTown from "@/assets/whats-new/mock/game-town.webp";
import videoController from "@/assets/whats-new/mock/video-controller.webp";
import videoDesk from "@/assets/whats-new/mock/video-desk.webp";
import videoLake from "@/assets/whats-new/mock/video-lake.webp";
import videoWok from "@/assets/whats-new/mock/video-wok.webp";
import type { ArtSong } from "./tileArtMedia";

export const MOCK_VIDEO = videoController;

export const MOCK_SONGS: ArtSong[] = [
  { key: "wn-mock-a", covers: [coverTrails] },
  { key: "wn-mock-b", covers: [coverVinyl] },
  { key: "wn-mock-c", covers: [coverRoad] },
  { key: "wn-mock-d", covers: [coverConcert] },
];

export const MOCK_GAMES = [gameCaves, gameSunny, gameTown, gameDusk, gameSpace, gameForest];

// Videos and covers alternate so the wall reads as a mixed library; none repeat the Library or Music tiles.
export const MOCK_WALL = [videoLake, coverCity, videoWok, coverConcert, videoDesk, coverWave];
