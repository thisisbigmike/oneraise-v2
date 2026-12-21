/**
 * The documents a creator sends for identity review. The settings form, the
 * upload route and the server action all read this one list.
 */
export const IDENTITY_DOCUMENTS = [
  { key: "photoId", label: "Photo ID", meta: "Passport, national ID card or driver's licence" },
  { key: "addressProof", label: "Address proof", meta: "Utility bill or bank statement from the last 3 months" },
  { key: "bankStatement", label: "Bank statement", meta: "Showing the name on your payout account" },
] as const;

export type IdentityDocumentKey = (typeof IDENTITY_DOCUMENTS)[number]["key"];

export const IDENTITY_FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const IDENTITY_MAX_BYTES = 10 * 1024 * 1024;

/** Every creator's files sit under their own folder; the server refuses paths outside it. */
export const identityFolder = (creatorId: number) => `identity/${creatorId}/`;
