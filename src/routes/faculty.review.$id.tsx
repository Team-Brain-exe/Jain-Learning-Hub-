import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import {
  fetchCourseById,
  fetchFacultyCourseReviewDetail,
  fetchMediaAsset,
  submitFacultyPublicationDecision,
  resolveMediaUrl,
  type BackendCourse,
  type FacultyReviewDetail,
  type FacultyPublicationDecisionPayload,
} from "@/lib/api-client";
import { btn, btnOutline, card, Empty, input, RequireRole } from "@/components/studio/ui";

export const Route = createFileRoute("/faculty/review/$id")({ component: Gate });

function Gate() {
  const { user } = useAuth();
  const { id } = Route.useParams();
  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty title="Faculty sign in required">
          <Link to="/login" search={{ review: id }} className={btn}>
            Sign in
          </Link>
        </Empty>
      </div>
    );
  }
  return (
    <RequireRole roles={["reviewer"]}>
      <Review key={id + ":" + user.id} />
    </RequireRole>
  );
}

function Video({ id }: { id: string }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    setError("");
    setUrl("");
    try {
      const a = await fetchMediaAsset(id);
      if (!a.signed_url || a.upload_status.toUpperCase() !== "FINALIZED") {
        throw new Error("Video is not available");
      }
      setUrl(resolveMediaUrl(a.signed_url));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Video unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button className={btnOutline} disabled={busy} onClick={load}>
        {busy ? "Loading…" : url ? "Refresh video link" : "Load video"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {url && (
        <video
          className="mt-2 w-full rounded-lg"
          controls
          preload="metadata"
          src={url}
          onError={() => setError("Playback failed. Refresh the video link or check storage.")}
        />
      )}
    </div>
  );
}

type TranscriptSegment = {
  asset_id?: string;
  segment_index?: number;
  location_type?: string;
  location_value?: string;
  text?: string;
  metadata?: {
    asset_name?: string;
    timestamp_seconds?: number;
    transcription_available?: boolean;
    requires_manual_review?: boolean;
    is_unprocessed?: boolean;
  };
};

function TranscriptViewer({ transcriptsJson }: { transcriptsJson: string }) {
  let parsed: Record<string, TranscriptSegment[]> | null = null;
  try {
    parsed = JSON.parse(transcriptsJson);
  } catch {
    parsed = null;
  }

  if (!parsed || typeof parsed !== "object" || Object.keys(parsed).length === 0) {
    return (
      <details className="mt-3">
        <summary className="cursor-pointer font-semibold text-xs text-muted-foreground hover:underline">
          Extracted transcript data
        </summary>
        <pre className="mt-2 whitespace-pre-wrap break-all text-xs bg-muted p-2 rounded">{transcriptsJson}</pre>
      </details>
    );
  }

  const entries = Object.entries(parsed);

  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
          Extracted Spoken Transcripts & Timestamps
        </h3>
        <span className="text-[11px] text-muted-foreground">{entries.length} media asset(s)</span>
      </div>

      {entries.map(([assetKey, segments]) => {
        const first = segments[0];
        const assetName = first?.metadata?.asset_name || assetKey;
        const isUnprocessed = segments.some(
          (s) =>
            s.metadata?.transcription_available === false ||
            s.metadata?.requires_manual_review ||
            s.text?.includes("speech transcription unavailable")
        );

        return (
          <div key={assetKey} className="rounded-lg border bg-card/60 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1 pb-2 border-b">
              <span className="font-semibold text-foreground">{assetName}</span>
              {isUnprocessed ? (
                <span className="rounded bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                  Speech transcription unavailable · Manual review required
                </span>
              ) : (
                <span className="rounded bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                  {segments.length} segment{segments.length === 1 ? "" : "s"} transcribed
                </span>
              )}
            </div>

            <div className="mt-2 space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {segments.map((seg, idx) => (
                <div key={idx} className="flex items-start gap-2 py-0.5">
                  <span className="shrink-0 font-mono text-[11px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-medium">
                    {seg.location_value?.replace("timestamp: ", "") || `00:${String(idx * 15).padStart(2, "0")}`}
                  </span>
                  <p className="flex-1 text-xs leading-relaxed text-foreground">{seg.text}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <details className="mt-2">
        <summary className="cursor-pointer text-[11px] text-muted-foreground hover:underline">
          Extracted transcript data (Raw JSON)
        </summary>
        <pre className="mt-2 whitespace-pre-wrap break-all text-xs bg-muted p-2 rounded">{transcriptsJson}</pre>
      </details>
    </div>
  );
}

function Review() {
  const { id } = Route.useParams();
  const [course, setCourse] = useState<BackendCourse | null>(null);
  const [detail, setDetail] = useState<FacultyReviewDetail | null>(null);
  const [error, setError] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    setCourse(null);
    setDetail(null);
    Promise.all([fetchCourseById(id), fetchFacultyCourseReviewDetail(id)])
      .then(([c, d]) => {
        if (active) {
          setCourse(c);
          setDetail(d);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Unable to load course");
      });
    return () => {
      active = false;
    };
  }, [id, retry]);

  const job = detail?.latest_ai_job;
  const pending = !!course && course.status.toUpperCase() === "FACULTY_REVIEW";
  const aiActive =
    !!job && ["QUEUED", "PROCESSING", "EXTRACTING", "VERIFYING"].includes(job.status.toUpperCase());

  async function decide(decision: FacultyPublicationDecisionPayload["decision"]) {
    if (!pending || busy || aiActive) return;
    if (decision !== "APPROVE" && !remarks.trim()) {
      toast.error("Enter feedback first.");
      return;
    }
    if (
      decision === "APPROVE" &&
      !confirm("Approve and publish this course? Confirm that you have manually reviewed its content.")
    ) {
      return;
    }
    setBusy(true);
    try {
      const updated = await submitFacultyPublicationDecision(id, {
        decision,
        remarks: remarks.trim(),
      });
      setCourse(updated);
      toast.success("Decision saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Decision failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link to="/faculty" className="text-primary font-semibold">
        ← Review queue
      </Link>
      {error ? (
        <Empty title="Unable to load course" body={error}>
          <button className={btnOutline} onClick={() => setRetry((v) => v + 1)}>
            Retry
          </button>
        </Empty>
      ) : !course || !detail ? (
        <p>Loading course…</p>
      ) : (
        <>
          <h1 className="mt-3 text-2xl font-extrabold">{course.title}</h1>
          <p className="text-sm text-muted-foreground">
            {course.category} · {course.level} · {course.status.replace(/_/g, " ")}
          </p>
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
            <div className="space-y-6">
              <section className={card}>
                <h2 className="font-bold">Description</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm">{course.description}</p>
              </section>

              <section className="space-y-3">
                <h2 className="font-bold">Modules & lessons</h2>
                {course.modules.map((m) => (
                  <div key={m.id} className={card}>
                    <h3 className="font-semibold">{m.title}</h3>
                    <p>{m.description}</p>
                    {m.lessons.map((l) => (
                      <div key={l.id} className="mt-3 border-t pt-3">
                        <p className="font-semibold">
                          {l.title} · {l.duration_minutes} min
                        </p>
                        <p className="whitespace-pre-wrap text-sm">{l.content}</p>
                        {l.media_asset_id && <Video id={l.media_asset_id} />}
                      </div>
                    ))}
                  </div>
                ))}
              </section>

              <section className={card}>
                <div className="flex items-center justify-between pb-2 border-b">
                  <h2 className="font-bold text-lg">AI verification report</h2>
                  {job && (
                    <span
                      className={`rounded px-2.5 py-0.5 text-xs font-semibold uppercase ${
                        job.status === "COMPLETED"
                          ? "bg-success/15 text-success"
                          : job.status === "PARTIAL"
                          ? "bg-warning/20 text-warning"
                          : job.status === "FAILED"
                          ? "bg-destructive/15 text-destructive"
                          : "bg-primary/10 text-primary"
                      }`}
                    >
                      {job.status}
                    </span>
                  )}
                </div>

                <p className="mt-2 text-xs text-muted-foreground">
                  AI findings are advisory. Verify content manually, including any unprocessed video.
                </p>

                {!job ? (
                  <p className="mt-3 text-sm text-muted-foreground">No AI report available.</p>
                ) : (
                  <>
                    <p className="mt-2 font-semibold text-sm">Status: {job.status}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{job.summary}</p>
                    {job.error_message && (
                      <p className="mt-2 text-xs text-destructive font-semibold">{job.error_message}</p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Segments analyzed: {job.total_segments ?? 0} · Claims checked: {job.total_claims ?? 0}
                    </p>

                    <div className="mt-4 space-y-3">
                      <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                        Verification Findings ({job.findings?.length ?? 0})
                      </h3>
                      {job.findings?.map((f) => {
                        const isHigh = f.severity?.toLowerCase() === "high";
                        const isMed = f.severity?.toLowerCase() === "medium";
                        const badgeColor = isHigh
                          ? "bg-destructive/15 text-destructive border-destructive/30"
                          : isMed
                          ? "bg-warning/20 text-warning border-warning/30"
                          : "bg-muted text-muted-foreground border-border";

                        return (
                          <article key={f.id} className="rounded-lg border bg-card p-3 text-sm space-y-1.5 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${badgeColor}`}
                              >
                                {f.severity} · {f.finding_type?.replace(/_/g, " ")}
                              </span>
                              {f.source_location && (
                                <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                                  {f.source_location}
                                </span>
                              )}
                            </div>
                            <p className="font-medium text-foreground">
                              <span className="text-muted-foreground font-normal">Claim: </span>“{f.claim}”
                            </p>
                            <p className="text-xs text-muted-foreground leading-relaxed">{f.explanation}</p>
                            {f.suggested_correction && (
                              <div className="rounded bg-secondary/50 p-2 text-xs border border-border/50">
                                <span className="font-semibold text-primary">Suggested correction: </span>
                                <span>{f.suggested_correction}</span>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>

                    {job.transcripts_json && (
                      <TranscriptViewer transcriptsJson={job.transcripts_json} />
                    )}
                  </>
                )}
              </section>
            </div>

            <aside className={card + " self-start"}>
              <h2 className="font-bold">Publication decision</h2>
              <p className="text-sm mt-2">
                Approval publishes the course. Review all materials before deciding.
              </p>
              {course.review_remarks && (
                <p className="mt-2 text-sm">Previous feedback: {course.review_remarks}</p>
              )}
              <label className="mt-3 block text-sm font-semibold">
                Feedback
                <textarea
                  className={input}
                  rows={5}
                  maxLength={2000}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  disabled={!pending || busy}
                />
              </label>
              <div className="mt-3 grid gap-2">
                <button
                  className={btn}
                  disabled={!pending || busy || aiActive}
                  onClick={() => decide("APPROVE")}
                >
                  Approve & publish
                </button>
                <button
                  className={btnOutline}
                  disabled={!pending || busy || aiActive}
                  onClick={() => decide("REQUEST_REVISION")}
                >
                  Request changes
                </button>
                <button
                  className={btnOutline}
                  disabled={!pending || busy || aiActive}
                  onClick={() => decide("REJECT")}
                >
                  Reject
                </button>
                <button className={btnOutline} disabled={busy} onClick={() => setRetry((v) => v + 1)}>
                  Refresh status
                </button>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
