import { parseTimestamp } from "@/lib/videoDescription";

export type MaterialItem = {
  id: string;
  label: string;
  seconds?: number;
  done: boolean;
};

const MAX_ROWS = 40;
const CHAPTERS_RATIO = 0.7;

const LEADING_TS_RE = /^[^\p{L}\p{N}]*?((?:\d{1,2}:)?\d{1,2}:\d{2})(?!\w|[:.]\d)/u;
const TRAILING_TS_RE = /(?<![\w:./])((?:\d{1,2}:)?\d{1,2}:\d{2})[^\p{L}\p{N}]*$/u;
const BULLET_RE = /^(?:[-*•]|\d+[.)])\s+/;
const PURE_URL_RE = /^https?:\/\/\S+$/i;
const MATERIALS_HEADING_RE = /materials|ingredients|you need|crafting|required/i;
/** Item x64 / Item ×64 / trailing xN, 64x Item, or bare x64. */
const QUANTITY_RE =
  /(?:^|\s)(?:\d+\s*[x×]\s+\S|\S.*\s*[x×]\s*\d+\b|[x×]\d+\b)|[x×]\d+\s*$/i;

function stripBullet(line: string): string {
  return line.replace(BULLET_RE, "").trim();
}

function startsWithTimestamp(line: string): boolean {
  return LEADING_TS_RE.test(line);
}

function extractSeconds(line: string): number | undefined {
  const lead = LEADING_TS_RE.exec(line);
  if (lead) {
    const sec = parseTimestamp(lead[1]);
    if (sec !== null) return sec;
  }
  const trail = TRAILING_TS_RE.exec(line);
  if (trail) {
    const sec = parseTimestamp(trail[1]);
    if (sec !== null) return sec;
  }
  return undefined;
}

/** Label with bullet and edge timestamps removed; quantity text stays. */
function cleanLabel(line: string): string {
  let t = stripBullet(line);
  const lead = LEADING_TS_RE.exec(t);
  if (lead) {
    t = t.slice(lead.index + lead[0].length).replace(/^[\s\-:|]+/, "").trim();
  }
  const trail = TRAILING_TS_RE.exec(t);
  if (trail) {
    t = t.slice(0, trail.index).replace(/[\s\-:|]+$/, "").trim();
  }
  return t;
}

function isTimestampAlone(line: string): boolean {
  return cleanLabel(line).length === 0 && extractSeconds(line) !== undefined;
}

function hasQuantity(label: string): boolean {
  return QUANTITY_RE.test(label);
}

function isMaterialsHeading(line: string): boolean {
  const t = stripBullet(line).replace(/:\s*$/, "").trim();
  return t.length > 0 && MATERIALS_HEADING_RE.test(t);
}

/** Colon-terminated lines, or a materials heading, open/close sections. */
function isHeading(line: string): boolean {
  const t = stripBullet(line).trim();
  if (!t) return false;
  if (isMaterialsHeading(t)) return true;
  return /:\s*$/.test(t);
}

/**
 * Pull material rows from a video description. Chapters-heavy descriptions
 * and bare timestamp lines are ignored so chapter lists do not flood the checklist.
 */
export function parseMaterials(description: string): MaterialItem[] {
  if (!description) return [];

  const rawLines = description.split(/\r?\n/).map((l) => l.trim());
  const contentLines = rawLines.filter((l) => l.length > 0 && !PURE_URL_RE.test(l));
  if (!contentLines.length) return [];

  const tsLead = contentLines.filter(startsWithTimestamp).length;
  if (tsLead / contentLines.length > CHAPTERS_RATIO) return [];

  const out: MaterialItem[] = [];
  let inMaterials = false;

  for (const line of rawLines) {
    if (out.length >= MAX_ROWS) break;

    if (!line) {
      inMaterials = false;
      continue;
    }
    if (PURE_URL_RE.test(line)) continue;

    if (isMaterialsHeading(line)) {
      inMaterials = true;
      continue;
    }

    if (inMaterials && isHeading(line)) {
      inMaterials = false;
      continue;
    }

    if (isTimestampAlone(line)) continue;

    const label = cleanLabel(line);
    if (!label) continue;

    if (!hasQuantity(label) && !inMaterials) continue;

    const seconds = extractSeconds(line);
    const item: MaterialItem = {
      id: `m${out.length}`,
      label,
      done: false,
    };
    if (seconds !== undefined) item.seconds = seconds;
    out.push(item);
  }

  return out;
}
