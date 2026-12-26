export type DevCaptureEntry = {
  path: string;
  name: string;
  modifiedMs: number;
  bytes: number;
  kind?: "png" | "mp4";
  originalPath?: string | null;
  hasMarks?: boolean;
};

export type DevCaptureScreenshotResult = Pick<DevCaptureEntry, "path" | "name" | "modifiedMs"> & {
  width: number;
  height: number;
};

/** Agent clips (scripts/dev/record.mjs --agent) share the folder with shots; they play instead of annotating. */
export const isDevCaptureClip = (path: string) => /\.mp4$/i.test(path);
