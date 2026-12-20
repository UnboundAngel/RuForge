import { readDevCapturePng } from "./devCaptureIpc";

export async function copyDevCapturePngBytesToClipboard(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  const blob = new Blob([bytes], { type: "image/png" });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}

export async function copyDevCapturePngToClipboard(name: string): Promise<void> {
  await copyDevCapturePngBytesToClipboard(await readDevCapturePng(name));
}
