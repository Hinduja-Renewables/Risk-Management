// Financial impact is held in INR Cr. Bands are half-open: [min, max).
export const EXPOSURE_BANDS = [
  { label: '< 1 Cr', min: 0, max: 1 },
  { label: '1–5 Cr', min: 1, max: 5 },
  { label: '5–10 Cr', min: 5, max: 10 },
  { label: '10–25 Cr', min: 10, max: 25 },
  { label: '25–50 Cr', min: 25, max: 50 },
  { label: '50 Cr+', min: 50, max: Infinity },
];

export const exposureBandFor = (cr) => EXPOSURE_BANDS.find((b) => cr >= b.min && cr < b.max)?.label ?? null;
