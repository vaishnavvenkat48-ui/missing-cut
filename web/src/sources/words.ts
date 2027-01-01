// What the sources screens say about a clip, and the small things two of them share.
import type { Clip } from "../api/types";
import { tagLabel } from "../ui/labels";

export const tagWords = (tags: string[]) => tags.map(tagLabel).join(", ");

const WHY: Record<string, string> = {
  withdrawn: "permission was withdrawn",
  "unapproved for local use": "not approved for review here",
  "not ready": "still processing",
};

/** Why the clip cannot be used at all, or null. A missing review or rating is not that. */
export function unavailable(clip: Clip): string | null {
  if (clip.status === "ready" && clip.rights.local) return null;
  const reason = clip.reason ?? (clip.status === "processing" ? "not ready" : clip.status);
  return WHY[reason] ?? reason;
}

export type ReviewState = "pending" | "unsure" | "confirmed" | "unavailable";
export const reviewState = (clip: Clip): ReviewState => (unavailable(clip) ? "unavailable" : clip.review.status);

export function stateWords(clip: Clip): string {
  const why = unavailable(clip);
  if (why) return `Unavailable: ${why}`;
  if (clip.review.status === "unsure") return "Unsure";
  if (clip.review.status === "pending") return "Needs review";
  return `Confirmed as ${tagWords(clip.review.confirmed_tags)}`;
}

/** Ref for a <dialog> that is only rendered while it should be open. */
export const openModal = (dialog: HTMLDialogElement | null) => {
  if (dialog && !dialog.open) dialog.showModal();
};
