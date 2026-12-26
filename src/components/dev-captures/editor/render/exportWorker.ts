import { sizeUnit, type Box, type Mark } from "../doc/markTypes";
import { exportFrame, paintBase, paintDoc } from "./drawMark";

/** `fill` is the CSS color of the canvas a crop grew past the image. */
export type ExportJob = { bmp: ImageBitmap; marks: readonly Mark[]; crop: Box | null; fill: string };
export type ExportDone = { png: ArrayBuffer } | { error: string };

const reply = (msg: ExportDone, transfer: Transferable[] = []) => self.postMessage(msg, { transfer });

self.onmessage = ({ data }: MessageEvent<ExportJob>) => {
  const { bmp, marks, crop, fill } = data;
  const f = exportFrame(crop, bmp.width, bmp.height);
  const u = sizeUnit(bmp.width, bmp.height);
  const canvas = new OffscreenCanvas(f.w, f.h);
  const ctx = canvas.getContext("2d");
  if (!ctx) return reply({ error: "no 2D canvas" });
  paintBase(ctx, bmp, { w: bmp.width, h: bmp.height }, f, fill);
  bmp.close();
  paintDoc(ctx, marks, u, f);
  canvas
    .convertToBlob({ type: "image/png" })
    .then((blob) => blob.arrayBuffer())
    .then((png) => reply({ png }, [png]))
    .catch((e: unknown) => reply({ error: String(e) }));
};
