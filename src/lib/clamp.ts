export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const clamp01 = (n: number) => clamp(n, 0, 1);
