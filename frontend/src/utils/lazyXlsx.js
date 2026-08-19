// SheetJS is ~1MB of the bundle and only ever runs when someone clicks Export,
// so it is fetched on demand instead of shipped on every page load. Cached after
// the first call, so repeat exports are instant.
let pending;

export const loadXlsx = () => {
  if (!pending) pending = import('xlsx-js-style').then((mod) => mod.default || mod);
  return pending;
};
