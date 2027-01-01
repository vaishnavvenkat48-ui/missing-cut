import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Clip, Project, Proposal, ReviewEvent } from "../api/types";
import { tagWords } from "./words";
import css from "./ReviewPanel.module.css";

export const proposalSource = (proposal: Proposal) =>
  proposal.source === "saved" ? "Precomputed example" : proposal.model_id ?? "AI model";

const STATUS = { pending: "Needs review", unsure: "Unsure", confirmed: "Confirmed as" };

export function History({ project, clip }: { project: Project; clip: Clip }) {
  const [items, setItems] = useState<ReviewEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    api.reviews(project.id, clip.id, abort.signal).then(
      (reply) => { if (!abort.signal.aborted) setItems(reply.items); },
      () => { if (!abort.signal.aborted) setFailed(true); },
    );
    return () => abort.abort();
  }, [project.id, project.state_version, clip.id, attempt]);

  if (failed) {
    return (
      <p>Earlier decisions could not be loaded.{" "}
        <button type="button" className="btn" onClick={() => setAttempt(attempt + 1)}>Try again</button>
      </p>
    );
  }
  if (!items) return <p>Loading earlier decisions…</p>;
  if (!items.length) return <p>No earlier suggestions or decisions.</p>;
  return (
    <details className={css.history} open>
      <summary>Earlier suggestions and decisions ({items.length})</summary>
      <ol>
        {items.map(({ at, review }, index) => (
          <li key={index}>
            <time dateTime={at}>{new Date(at).toLocaleString()}</time>
            <p>{STATUS[review.status]} {tagWords(review.confirmed_tags)}</p>
            {review.proposal && (
              <p>{proposalSource(review.proposal)} suggested {tagWords([review.proposal.suggestion])}: {review.proposal.observation}</p>
            )}
            {review.basis && <p>Reason: {review.basis}</p>}
            {review.organiser_note && <p>Organiser: {review.organiser_note}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
