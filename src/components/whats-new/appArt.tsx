import {
  Bell,
  BellRing,
  Camera,
  Clock,
  Compass,
  Download,
  Eye,
  Flame,
  FolderOpen,
  Gamepad2,
  Headphones,
  Heart,
  Info,
  LayoutGrid,
  ListMusic,
  Lock,
  Music,
  Palette,
  Pencil,
  Play,
  Scissors,
  Search,
  Settings,
  Shield,
  Star,
  Tag,
  Trash2,
  Trophy,
  Volume2,
  Hourglass,
} from "@/components/icons/blade/icons";
import { AutoSaveCloud } from "../icons/AutoSaveCloud";
import { FallbackImg } from "../ui/FallbackImg";
import { useArtWall } from "./tileArtMedia";
import { MOCK_WALL } from "./tileArtMock";

const PACK = [
  [Bell, Heart, Download, Gamepad2, Music, Compass, Star, FolderOpen, Trophy, Search],
  [Camera, Play, Tag, Headphones, Settings, Flame, Palette, ListMusic, Volume2, Scissors],
  [Clock, Eye, Lock, Shield, Pencil, Trash2, Info, LayoutGrid, BellRing, Hourglass],
].flat();

/** The house icons laid out as a pack sheet, a few picked out in the accent. */
export function IconsArt() {
  return (
    <span className="absolute inset-0 grid grid-cols-10 grid-rows-3 overflow-hidden bg-[color:var(--rf-field)] p-1" aria-hidden>
      {PACK.map((Icon, i) => (
        <span
          key={i}
          className={`flex items-center justify-center ${i % 7 === 1 ? "text-[color:var(--accent)]" : "text-stone-200"}`}
        >
          <Icon size={18} />
        </span>
      ))}
    </span>
  );
}

/** A video from the user's library, saved by the same cloud the YouTube tab shows. */
export function AutoSaveArt() {
  const src = useArtWall()[0] ?? [];
  return (
    <span className="absolute inset-0 flex items-center justify-center overflow-hidden text-white" aria-hidden>
      <FallbackImg
        src={src}
        local
        className="absolute inset-0 size-full object-cover"
        fallback={<img src={MOCK_WALL[0]} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />}
      />
      <span className="absolute inset-0 bg-black/50" />
      <span className="relative">
        <AutoSaveCloud on size={52} />
      </span>
    </span>
  );
}
