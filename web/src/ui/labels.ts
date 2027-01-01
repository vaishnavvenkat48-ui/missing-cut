import type { Tag } from "../api/types";

export const TAG_LABELS: Record<Tag, string> = {
  repair: "Repair", entry: "Entry", welcome: "Welcome", dance: "Dance",
  reaction: "Reaction", award: "Award", curtain: "Curtain call", packdown: "Packing up",
};

/** The word people see for an activity. A saved suggestion can also be "unknown". */
export function tagLabel(tag: string): string {
  return TAG_LABELS[tag as Tag] ?? (tag === "unknown" ? "Unknown" : tag);
}
