import type { MediaFile } from "@/types";

export const incrementViewCount = (file: MediaFile) => {
  const saved = localStorage.getItem(`views-${file.path}`);
  const current = saved ? parseInt(saved) : 0;
  localStorage.setItem(`views-${file.path}`, (current + 1).toString());
};
