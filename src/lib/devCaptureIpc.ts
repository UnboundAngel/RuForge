import { invoke } from "@tauri-apps/api/core";
import type { DevCaptureEntry, DevCaptureScreenshotResult } from "./devCapturesTypes";

// Rust takes capture names only and joins them to its own folder; paths never go back over IPC.

export const listDevCaptures = () => invoke<DevCaptureEntry[]>("list_dev_captures");

export const devCapturesFolderPath = () => invoke<string>("dev_captures_folder_path");

export const captureMainWindowDev = (contextLabel: string) =>
  invoke<DevCaptureScreenshotResult>("capture_main_window_dev", { contextLabel });

/** Path of the cached 512px JPEG (poster frame for clips); build the URL with `convertFileSrc`. */
export const devCaptureThumb = (name: string) => invoke<string>("dev_capture_thumb", { name });

/** True when a thumb call failed because the file was deleted outside the app. */
export const isCaptureMissingError = (e: unknown) => typeof e === "string" && e.startsWith("not_found");

export async function readDevCapturePng(name: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await invoke<ArrayBuffer>("read_dev_capture_png", { name }));
}

/** Overwrite keeps the untouched original the first time; copy writes a new `_marked` file and returns its name. */
export const writeDevCapturePng = (name: string, bytes: Uint8Array, mode: "overwrite" | "copy" = "overwrite") =>
  invoke<{ name: string; modifiedMs: number }>("write_dev_capture_png", bytes, {
    headers: { "x-rf-capture-name": encodeURIComponent(name), "x-rf-capture-mode": mode },
  });

export const readDevCaptureMarks = (name: string) => invoke<string | null>("read_dev_capture_marks", { name });

export const writeDevCaptureMarks = (name: string, json: string) =>
  invoke<void>("write_dev_capture_marks", { name, json });

/** Puts the saved original back over the capture and drops its marks; resolves with the new mtime. */
export const revertDevCapture = (name: string) => invoke<number>("revert_dev_capture", { name });

export const revealDevCapture = (name: string) => invoke<void>("reveal_dev_capture", { name });

/** Returns the batch id `restoreDevCaptures` takes. */
export const trashDevCaptures = (names: string[]) => invoke<string>("trash_dev_captures", { names });

/** Resolves with the names that could not come back because the name was taken again. */
export const restoreDevCaptures = (batch: string) => invoke<string[]>("restore_dev_captures", { batch });

export const startDevCaptureFileDrag = (names: string[]) => invoke("start_dev_capture_file_drag", { names });
