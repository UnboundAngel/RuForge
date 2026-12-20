import type { NotificationItem } from "@/notifications/types";
import type { RecordKind } from "./NotificationRecordRow";

export function recordKind(item: NotificationItem): RecordKind | null {
  if (item.id.includes("best:fastest")) return "fastest";
  if (item.id.includes("best:binge")) return "binge";
  return null;
}
