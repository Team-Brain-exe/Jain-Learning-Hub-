import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LessonVideo } from "@/components/courses/LessonVideo";
import {
  fetchMediaAsset,
  fetchPendingLessonReviews,
  formatApiError,
  resolveMediaUrl,
  reviewLessonVersion,
  type LessonReviewDecision,
  type PendingLessonReview,
} from "@/lib/api-client";
import { btn, btnGhost, btnOutline, card, Field, input } from "@/components/studio/ui";

function Media({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const asset = await fetchMediaAsset(id);
      if (!asset.signed_url) throw new Error("This media is not ready to view.");
      setUrl(resolveMediaUrl(asset.signed_url));
    } catch (err) {
      setError(formatApiError(err, "Unable to load the lesson media."));
    }
  }

  if (url) return <LessonVideo url={url} title="Submitted lesson media" />;
  return (
    <div>
      <button type="button" className={btnOutline} onClick={() => void load()}>
        View lesson media
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function LessonReviewQueue() {
  const [rows, setRows] = useState<PendingLessonReview[] | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setError("");
    try {
      setRows(await fetchPendingLessonReviews());
    } catch (err) {
      setError(formatApiError(err, "Unable to load lesson reviews."));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, decision: LessonReviewDecision) {
    const note = (feedback[id] ?? "").trim();
    if (decision !== "approve" && !note) {
      toast.error("Add feedback so the creator knows what to fix.");
      return;
    }
    setBusyId(id);
    try {
      await reviewLessonVersion(id, { decision, ...(note ? { feedback: note } : {}) });
      toast.success(
        decision === "approve"
          ? "Lesson approved."
          : decision === "reject"
            ? "Lesson rejected."
            : "Changes requested.",
      );
      setRows((prev) => prev?.filter((r) => r.id !== id) ?? null);
    } catch (err) {
      toast.error(formatApiError(err, "Unable to save your decision."));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="mt-10" aria-labelledby="lesson-reviews">
      <h2 id="lesson-reviews" className="text-lg font-bold">Lesson reviews</h2>
      {error ? (
        <div role="alert" className="mt-3 text-sm text-destructive">
          {error}
          <button type="button" className={btnGhost} onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : !rows ? (
        <p className="mt-3 text-sm">Loading lesson reviews…</p>
      ) : !rows.length ? (
        <p className="mt-3 text-sm text-muted-foreground">No lessons are waiting for review.</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {rows.map((r) => (
            <li key={r.id} className={`${card} space-y-3`}>
              <div>
                <h3 className="font-semibold">{r.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {r.course_title}, {r.module_title}. Version {r.version_number},{" "}
                  {r.duration_minutes} minutes.
                </p>
              </div>
              {r.content && <p className="whitespace-pre-wrap text-sm">{r.content}</p>}
              {r.media_asset_id && <Media id={r.media_asset_id} />}
              <Field label="Feedback" hint="Required to reject or request changes.">
                <textarea
                  rows={3}
                  className={input}
                  value={feedback[r.id] ?? ""}
                  onChange={(e) => setFeedback((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn} disabled={busyId !== null}
                  onClick={() => void decide(r.id, "approve")}>
                  Approve
                </button>
                <button type="button" className={btnOutline} disabled={busyId !== null}
                  onClick={() => void decide(r.id, "request_changes")}>
                  Request changes
                </button>
                <button type="button" className={btnGhost} disabled={busyId !== null}
                  onClick={() => void decide(r.id, "reject")}>
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
