import { useInvoked, formatBytes } from "./systemCenterData";

/** Mirrors Rust `system_center::drives::Drive`. */
type Drive = {
  letter: string;
  label: string | null;
  totalBytes: number;
  freeBytes: number;
  removable: boolean;
  system: boolean;
  appData: boolean;
};

function driveLetterOf(path: string): string | null {
  return /^[A-Za-z]:/.test(path) ? path[0].toUpperCase() : null;
}

/** A real Windows drive letter ("C"), as opposed to a Linux/macOS mount point like "/". */
function isDriveLetter(letter: string): boolean {
  return /^[A-Za-z]$/.test(letter);
}

function driveName(d: Drive): string {
  if (d.label) return d.label;
  // Off Windows `letter` is a mount point, never a single character.
  if (d.system) return isDriveLetter(d.letter) ? "Windows" : "System disk";
  return d.removable ? "Removable drive" : "Local disk";
}

type Share = { downloadsBytes: number; appBytes: number };

/** The drive a folder lives on: by letter on Windows, by longest mount-point prefix elsewhere. */
function driveHolding(drives: Drive[], dir: string): Drive | undefined {
  const letter = driveLetterOf(dir);
  if (letter) return drives.find((d) => d.letter === letter);
  const inside = (mount: string) => mount === "/" || dir === mount || dir.startsWith(mount.replace(/\/+$/, "") + "/");
  return drives
    .filter((d) => !isDriveLetter(d.letter) && inside(d.letter))
    .sort((a, b) => b.letter.length - a.letter.length)[0];
}

function ruforgeShare(d: Drive, downloadsDrive: Drive | undefined, share: Share): number {
  return (d === downloadsDrive ? share.downloadsBytes : 0) + (d.appData ? share.appBytes : 0);
}

/** Two segments on one track: RuForge's share in the accent, everything else on the drive in stone. */
function UsageBar({ used, total, ours }: { used: number; total: number; ours: number }) {
  const pct = (n: number) => `${total > 0 ? Math.min(100, (n / total) * 100) : 0}%`;
  const oursShown = ours > 0 ? `max(3px, ${pct(ours)})` : "0px";
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-[color:var(--rf-field-raised)]">
      <div className="h-full bg-[color:var(--accent)]" style={{ width: oursShown }} />
      <div className="h-full bg-stone-500/70" style={{ width: `calc(${pct(used)} - ${oursShown})` }} />
    </div>
  );
}

function DriveRow({ drive, ours }: { drive: Drive; ours: number }) {
  const used = drive.totalBytes - drive.freeBytes;
  const low = drive.freeBytes / drive.totalBytes < 0.1;
  return (
    <div className="py-3">
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <p className="min-w-0 truncate text-[13.5px] text-stone-100">
          <span className="font-semibold">{drive.letter}{isDriveLetter(drive.letter) ? ":" : ""}</span>
          <span className="ml-2 text-stone-400">{driveName(drive)}</span>
        </p>
        <p className="shrink-0 text-[12.5px] tabular-nums text-stone-400">
          <span className={low ? "text-[#d49a7a]" : "text-stone-200"}>{formatBytes(drive.freeBytes)} free</span>
          {` of ${formatBytes(drive.totalBytes)}`}
        </p>
      </div>
      <UsageBar used={used} total={drive.totalBytes} ours={ours} />
      {ours > 0 && <p className="mt-1.5 text-[11.5px] text-stone-500">RuForge uses {formatBytes(ours)} here</p>}
    </div>
  );
}

/** Every drive at a glance, with RuForge's own footprint marked where it lives. */
export function DrivesOverview({ downloadDir, share }: { downloadDir: string; share: Share }) {
  const drives = useInvoked<Drive[]>("system_center_drives");
  const downloadsDrive = drives ? driveHolding(drives, downloadDir) : undefined;
  const free = drives?.reduce((n, d) => n + d.freeBytes, 0) ?? 0;
  const total = drives?.reduce((n, d) => n + d.totalBytes, 0) ?? 0;

  return (
    <section className="rounded-[22px] bg-[color:var(--rf-field)] px-5 pb-2 pt-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-display text-[34px] font-semibold leading-none tracking-tight tabular-nums text-stone-50">
            {drives ? formatBytes(free) : "..."}
            <span className="ml-2 text-[15px] font-medium tracking-normal text-stone-400">free on this PC</span>
          </p>
          <p className="mt-2 text-[12.5px] text-stone-500">
            {drives ? `${formatBytes(total)} across ${drives.length} ${drives.length === 1 ? "drive" : "drives"}` : "Reading your drives"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-4 pb-0.5 text-[11.5px] text-stone-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-full bg-[color:var(--accent)]" aria-hidden />
            RuForge
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-full bg-stone-500/70" aria-hidden />
            Everything else
          </span>
        </div>
      </div>
      <div className="mt-3">
        {drives?.map((d) => <DriveRow key={d.letter} drive={d} ours={ruforgeShare(d, downloadsDrive, share)} />)}
      </div>
    </section>
  );
}
