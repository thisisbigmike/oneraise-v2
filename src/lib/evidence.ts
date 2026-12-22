/** What a creator attaches to show a stage is done. The upload form and the server read the same limits. */
export const EVIDENCE_PHOTOS = 8;

/** The browser redraws photos to fit this, and the server takes nothing bigger. */
export const EVIDENCE_PHOTO = { maxSide: 1600, maxBytes: 1.5 * 1024 * 1024 };

/** Receipts keep more detail, so small print can be read. A function on Vercel accepts 4.5 MB in all. */
export const EVIDENCE_RECEIPT = { maxSide: 2200, maxBytes: 4 * 1024 * 1024 };
