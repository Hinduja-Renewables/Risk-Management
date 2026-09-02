// docx-preview only runs when someone views a .docx attachment, so it's
// fetched on demand instead of shipped on every page load.
let pending;

export const loadDocxPreview = () => {
  if (!pending) pending = import('docx-preview');
  return pending;
};
