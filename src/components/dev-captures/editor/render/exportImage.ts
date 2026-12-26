import { canvasFill, sizeUnit, type CaptureDoc } from "../doc/markTypes";
import { exportFrame, paintBase, paintDoc } from "./drawMark";
import type { ExportDone, ExportJob } from "./exportWorker";

/** Spec 7.4: the PNG encode of a 4K shot runs in a worker; the main thread only decodes and waits. */
function inWorker(job: ExportJob): Promise<ArrayBuffer> {
  const worker = new Worker(new URL("./exportWorker.ts", import.meta.url), { type: "module" });
  const done = new Promise<ArrayBuffer>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<ExportDone>) => ("png" in data ? resolve(data.png) : reject(new Error(data.error)));
    worker.onerror = (e) => reject(new Error(e.message));
  });
  worker.postMessage(job, [job.bmp]);
  return done.finally(() => worker.terminate());
}

/** Spec 11.4: where a module worker or `convertToBlob` is missing (older WebKitGTK), the main thread encodes. */
async function onMainThread(img: HTMLImageElement, doc: CaptureDoc): Promise<ArrayBuffer> {
  const f = exportFrame(doc.crop, img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = f.w;
  canvas.height = f.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  paintBase(ctx, img, { w: img.naturalWidth, h: img.naturalHeight }, f, canvasFill(doc));
  paintDoc(ctx, doc.marks, sizeUnit(img.naturalWidth, img.naturalHeight), f);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("PNG encode failed");
  return blob.arrayBuffer();
}

/** Flattens base + marks at natural size, cut to the crop or grown to it.The CORS load keeps the canvas readable for the encode. */
export async function exportImage(src: string, doc: CaptureDoc): Promise<Uint8Array> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  const png = await createImageBitmap(img)
    .then((bmp) => inWorker({ bmp, marks: doc.marks, crop: doc.crop, fill: canvasFill(doc) }))
    .catch(() => onMainThread(img, doc));
  return new Uint8Array(png);
}
