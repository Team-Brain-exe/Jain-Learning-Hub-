import { useCallback, useEffect, useRef, useState } from "react";

import { btnOutline, card, Empty, input } from "@/components/studio/ui";
import {
  ApiError,
  assignCourseReviewer,
  fetchAdminReviewQueue,
  fetchFacultyDirectory,
  type AdminReviewQueueItem,
  type AdminReviewStatus,
  type FacultyDirectoryItem,
} from "@/lib/api-client";

const STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  AI_PROCESSING: "AI processing",
  FACULTY_REVIEW: "Faculty review",
};

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Couldn’t reach the server. Check your connection and try again.";
  }
  if (error.status === 401) return "Your session has expired. Sign in again.";
  if (error.status === 403) return "You don’t have permission to manage course reviews.";
  if (error.status === 422) return "The server rejected the request as invalid.";
  return error.message;
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString() : "date unavailable";
}

export function CourseReviewPanel() {
  const [filter, setFilter] = useState<AdminReviewStatus | "">("");
  const [courses, setCourses] = useState<AdminReviewQueueItem[]>([]);
  const [faculty, setFaculty] = useState<FacultyDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [queueError, setQueueError] = useState("");
  const [directoryError, setDirectoryError] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const inFlight = useRef(new Set<string>());
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestLoad.current;
    setLoading(true);
    setQueueError("");
    setDirectoryError("");
    const [queue, directory] = await Promise.allSettled([
      fetchAdminReviewQueue(filter || undefined),
      fetchFacultyDirectory(),
    ]);
    if (request !== latestLoad.current) return; // a newer filter or refresh won

    setCourses(queue.status === "fulfilled" ? queue.value : []);
    if (queue.status === "rejected") setQueueError(errorMessage(queue.reason));
    setFaculty(directory.status === "fulfilled" ? directory.value : []);
    if (directory.status === "rejected") setDirectoryError(errorMessage(directory.reason));
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function assign(course: AdminReviewQueueItem) {
    const reviewerId = selected[course.id];
    // The ref blocks a second click before React has re-rendered.
    if (!reviewerId || inFlight.current.has(course.id)) return;
    inFlight.current.add(course.id);
    setSaving([...inFlight.current]);
    setNotice(null);
    try {
      const result = await assignCourseReviewer(course.id, reviewerId);
      setCourses((current) =>
        current.map((c) =>
          c.id === result.course_id
            ? {
                ...c,
                status: result.status,
                faculty_reviewer_id: result.reviewer_id,
                faculty_reviewer_name: result.reviewer_name,
                faculty_reviewer_email: result.reviewer_email,
              }
            : c,
        ),
      );
      setSelected((current) => ({ ...current, [course.id]: "" }));
      setNotice({
        ok: true,
        text: result.changed
          ? `${result.reviewer_name} is now reviewing “${course.title}”.`
          : `${result.reviewer_name} was already reviewing “${course.title}”.`,
      });
    } catch (e) {
      setNotice({ ok: false, text: `“${course.title}”: ${errorMessage(e)}` });
      // The course is gone or has moved on, so the list is out of date.
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) void load();
    } finally {
      inFlight.current.delete(course.id);
      setSaving([...inFlight.current]);
    }
  }

  const busy = loading || saving.length > 0;

  return (
    <section className={card} aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Course review queue</h2>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by status"
            className={input + " mt-0 w-44"}
            value={filter}
            disabled={saving.length > 0}
            onChange={(e) => setFilter(e.target.value as AdminReviewStatus | "")}
          >
            <option value="">All in review</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button className={btnOutline} disabled={busy} onClick={() => void load()}>
            {queueError || directoryError ? "Try again" : "Refresh"}
          </button>
        </div>
      </div>

      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`mt-3 text-sm ${notice.ok ? "" : "text-destructive"}`}
        >
          {notice.text}
        </p>
      )}
      {!loading && directoryError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Reviewers couldn’t be loaded. {directoryError}
        </p>
      )}
      {!loading && !directoryError && faculty.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">No active faculty in the directory.</p>
      )}

      {loading ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Loading review queue…
        </p>
      ) : queueError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {queueError}
        </p>
      ) : courses.length === 0 ? (
        <div className="mt-3">
          <Empty title="No courses waiting for review" />
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {courses.map((c) => {
            const pending = saving.includes(c.id);
            const choice = selected[c.id] ?? "";
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-4">
                <div className="min-w-56 flex-1">
                  <p className="font-semibold">{c.title}</p>
                  <p className="break-words text-xs text-muted-foreground">
                    {c.creator_name ?? c.creator_email ?? "Unknown creator"} · Submitted{" "}
                    {formatDate(c.created_at)}
                    {c.category ? ` · ${c.category}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Reviewer: {c.faculty_reviewer_name ?? "Unassigned"}
                  </p>
                  {c.review_remarks && <p className="mt-1 text-xs">{c.review_remarks}</p>}
                </div>
                <span className="text-xs font-medium">{STATUS_LABELS[c.status] ?? c.status}</span>
                <select
                  aria-label={`Reviewer for ${c.title}`}
                  className={input + " mt-0 w-52"}
                  value={choice}
                  disabled={pending || faculty.length === 0}
                  onChange={(e) =>
                    setSelected((current) => ({ ...current, [c.id]: e.target.value }))
                  }
                >
                  <option value="">Choose reviewer…</option>
                  {faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.department})
                    </option>
                  ))}
                </select>
                <button
                  className={btnOutline}
                  disabled={pending || !choice || choice === c.faculty_reviewer_id}
                  onClick={() => void assign(c)}
                >
                  {pending ? "Saving…" : c.faculty_reviewer_id ? "Reassign" : "Assign"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
