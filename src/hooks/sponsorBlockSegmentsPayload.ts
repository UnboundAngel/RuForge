import type { SponsorBlockSegment } from "../sponsorBlock";

export type EnsurePayload = {
  segments?: Array<Record<string, unknown>>;
  fromCache?: boolean;
};

export function mapSegments(raw: Array<Record<string, unknown>> | undefined): SponsorBlockSegment[] {
  if (!raw?.length) return [];
  const out: SponsorBlockSegment[] = [];
  for (const row of raw) {
    const seg = row.segment;
    if (!Array.isArray(seg) || seg.length < 2) continue;
    const a = Number(seg[0]);
    const b = Number(seg[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const uuid = String(row.UUID ?? row.uuid ?? "");
    const category = String(row.category ?? "");
    const actionType = String(row.actionType ?? row.action_type ?? "skip")
      .trim()
      .toLowerCase();
    out.push({
      segment: [a, b],
      UUID: uuid,
      category,
      actionType,
      locked: typeof row.locked === "number" ? row.locked : undefined,
      votes: typeof row.votes === "number" ? row.votes : undefined,
      videoDuration:
        typeof row.videoDuration === "number"
          ? row.videoDuration
          : typeof row.video_duration === "number"
            ? row.video_duration
            : undefined,
      description:
        typeof row.description === "string" && row.description.trim()
          ? row.description
          : undefined,
    });
  }
  return out;
}
