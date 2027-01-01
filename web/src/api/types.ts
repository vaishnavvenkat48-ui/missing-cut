// The wire shapes of MISSING_CUT.md section 4, field for field. Do not add, rename or loosen anything here.
export const TAGS = ["repair", "entry", "welcome", "dance", "reaction", "award", "curtain", "packdown"] as const;
export type Tag = (typeof TAGS)[number];

export interface Ratings { clarity: number; stability: number; framing: number }
export interface Rights { local: boolean; external: boolean; public: boolean }
export interface Proposal {
  suggestion: string; observation: string; evidence_ms: number[]; needs_review: true;
  source: "saved" | "gemini"; model_id: string | null; prompt_version: string;
}
export type ReviewStatus = "pending" | "unsure" | "confirmed";
export interface Review {
  proposal: Proposal | null; confirmed_tags: string[]; basis: string; organiser_note: string; status: ReviewStatus;
}
export interface Frame { ms: number; url: string }
export interface Clip {
  id: string; title: string; source_order: number; media_version: string; media_kind: "illustration" | "recording";
  first_frame: number; frame_count: number; status: "processing" | "ready" | "failed" | "withdrawn";
  reason: string | null; rights: Rights; review: Review; ratings: Ratings | null; q: number | null; eligible: boolean;
  proxy_url: string | null; thumbnail_url: string | null; frames: Frame[]; note: string;
}
export interface Action {
  type: "draft" | "swap" | "lock" | "unlock" | "undo"; in: string | null; out: string | null;
  clip_id: string | null; restored_id: string | null;
}
export interface Revision {
  id: string; parent_id: string | null; clip_ids: string[]; locks: string[]; action: Action;
  state_at_save: number; media_versions: Record<string, string>; blocked_ids: string[];
}
export interface Coverage {
  covered: string[]; missing: string[]; other_missing: string[]; candidates: Record<string, string[]>;
  unresolved_ids: string[]; other_angle_ids: string[]; priority_count: number; priority_total: number; mean_q: number | null;
}
export interface Project {
  id: string; name: string; fps: 30; target_frames: 600; priorities: string[]; state_version: number;
  head_id: string | null; approved_revision_id: string | null; clips: Clip[]; revisions: Revision[];
  coverage: Coverage; undo_target_id: string | null;
}
export interface Option {
  incoming: string; outgoing: string; clip_ids: string[]; gained: string[]; lost: string[];
  rank: [number, number, number, string]; priority_count: number; mean_q: number;
}
export interface Options { state_version: number; head_id: string; incoming: string; options: Option[] }
export interface Job {
  id: string; project_id: string; type: "media" | "analysis" | "edl" | "mp4"; clip_id: string | null;
  revision_id: string | null; status: "queued" | "running" | "done" | "failed" | "cancelled";
  error_code: string | null; message: string; output_url: string | null;
}
export interface ProjectSummary { id: string; name: string; state_version: number }
export interface ProviderStatus { available: boolean; provider: "gemini"; model_id: string | null }
export interface ReviewEvent { at: string; review: Review }

/** Sent with every write to an existing project. */
export interface Mutation { base_version: number; request_id: string }
export type RevisionOperation =
  | { operation: "swap"; incoming: string; outgoing: string }
  | { operation: "lock" | "unlock"; clip_id: string }
  | { operation: "undo" };
export interface ReviewWrite { status: ReviewStatus; confirmed_tags: string[]; basis: string; organiser_note: string }
export interface ClipPatch {
  source_order?: number; ratings?: Ratings | null; rights?: Rights; note?: string; review?: ReviewWrite;
}
