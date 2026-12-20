import { invoke } from "@tauri-apps/api/core";
import type { DevCaptureEntry, DevCaptureScreenshotResult } from "./devCapturesTypes";

// Rust takes capture names only and joins them to its own folder; paths never go back over IPC.

export const listDevCaptures = () => invoke<DevCaptureEntry[]>("list_dev_captures");

export const devCapturesFolderPath = () => invoke<string>("dev_captures_folder_path");

export const captureMainWindowDev = (contextLabel: string) =>
  invoke<DevCaptureScreenshotResult>("capture_main_window_dev", { contextLabel });

/** Path of the cached 512px JPEG; build the URL with `convertFileSrc`. */
export const devCaptureThumb = (name: string) => invoke<string>("dev_capture_thumb", { name });

export async function readDevCapturePng(name: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await invoke<ArrayBuffer>("read_dev_capture_png", { name }));
}

/** Overwrites the PNG; Rust keeps the untouched original the first time. */
export const writeDevCapturePng = (name: string, bytes: Uint8Array) =>
  invoke<{ name: string; modifiedMs: number }>("write_dev_capture_png", bytes, {
    headers: { "x-rf-capture-name": encodeURIComponent(name) },
  });

/** Returns the batch id `restoreDevCaptures` takes. */
export const trashDevCaptures = (names: string[]) => invoke<string>("trash_dev_captures", { names });

/** Resolves with the names that could not come back because the name was taken again. */
export const restoreDevCaptures = (batch: string) => invoke<string[]>("restore_dev_captures", { batch });

export const startDevCaptureFileDrag = (names: string[]) => invoke("start_dev_capture_file_drag", { names });
