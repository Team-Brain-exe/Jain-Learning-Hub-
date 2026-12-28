import { useCallback, useEffect, useRef, useState } from "react";

import { btnOutline, card, Empty, input } from "@/components/studio/ui";
import {
  assignCourseProposalReviewer,
  fetchAdminCourseProposalQueue,
  fetchFacultyDirectory,
  type CourseProposalResponse,
  type FacultyDirectoryItem,
} from "@/lib/api-client";

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Unable to complete the request. Check your connection and try again.";
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString() : "Date unavailable";
}

export function ProposalAssignmentPanel() {
  const [proposals, setProposals] = useState<CourseProposalResponse[]>([]);
  const [faculty, setFaculty] = useState<FacultyDirectoryItem[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [queueError, setQueueError] = useState("");
  const [facultyError, setFacultyError] = useState("");
  const [saving, setSaving] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const inFlight = useRef(new Set<string>());
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestLoad.current;
    setLoading(true);
    setQueueError("");
    setFacultyError("");

    const [queueResult, facultyResult] = await Promise.allSettled([
      fetchAdminCourseProposalQueue(),
      fetchFacultyDirectory(),
    ]);

    if (request !== latestLoad.current) return;

    if (queueResult.status === "fulfilled") {
      setProposals(queueResult.value);
    } else {
      setProposals([]);
      setQueueError(errorMessage(queueResult.reason));
    }

    if (facultyResult.status === "fulfilled") {
      setFaculty(facultyResult.value);
    } else {
      setFaculty([]);
      setFacultyError(errorMessage(facultyResult.reason));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function assign(proposal: CourseProposalResponse) {
    const facultyId = selected[proposal.id];

    if (!facultyId || inFlight.current.has(proposal.id)) return;

    inFlight.current.add(proposal.id);
    setSaving([...inFlight.current]);
    setNotice(null);

    try {
      const updated = await assignCourseProposalReviewer(proposal.id, facultyId);

      setProposals((current) =>
        current.map((item) => item.id === updated.id ? updated : item),
      );

      setSelected((current) => ({ ...current, [proposal.id]: "" }));

      const reviewer = faculty.find((item) => item.id === updated.faculty_id);

      setNotice({
        ok: true,
        text: `${reviewer?.name ?? "Faculty reviewer"} assigned to "${proposal.title}".`,
      });
    } catch (error) {
      setNotice({ ok: false, text: errorMessage(error) });
    } finally {
      inFlight.current.delete(proposal.id);
      setSaving([...inFlight.current]);
    }
  }

  const busy = loading || saving.length > 0;

  return (
    <section className={`${card} mt-6 space-y-4`} aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Course proposal assignments</h2>
          <p className="text-sm text-muted-foreground">
            Assign verified faculty reviewers to submitted proposals.
          </p>
        </div>

        <button
          type="button"
          className={btnOutline}
          disabled={busy}
          onClick={() => void load()}
        >
          Refresh
        </button>
      </div>

      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`text-sm ${notice.ok ? "" : "text-destructive"}`}
        >
          {notice.text}
        </p>
      )}

      {facultyError && (
        <p role="alert" className="text-sm text-destructive">
          Faculty directory could not be loaded: {facultyError}
        </p>
      )}

      {!loading && !facultyError && faculty.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No active verified faculty are available.
        </p>
      )}

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading proposal assignments...
        </p>
      ) : queueError ? (
        <p role="alert" className="text-sm text-destructive">
          {queueError}
        </p>
      ) : proposals.length === 0 ? (
        <Empty title="No proposals waiting for review" />
      ) : (
        <ul className="divide-y divide-border">
          {proposals.map((proposal) => {
            const pending = saving.includes(proposal.id);
            const choice = selected[proposal.id] ?? "";
            const assignedFaculty = faculty.find(
              (item) => item.id === proposal.faculty_id,
            );

            return (
              <li
                key={proposal.id}
                className="flex flex-wrap items-center gap-3 py-4"
              >
                <div className="min-w-56 flex-1">
                  <p className="font-semibold">{proposal.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Student ID: {proposal.student_id}
                    {" · "}
                    {proposal.subject}
                    {" · "}
                    Submitted {formatDate(proposal.submitted_at)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Status: {proposal.status.replaceAll("_", " ")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Assigned reviewer: {assignedFaculty?.name ?? (
                      proposal.faculty_id ? "Assigned faculty" : "Unassigned"
                    )}
                  </p>
                </div>

                <select
                  aria-label={`Reviewer for ${proposal.title}`}
                  className={`${input} mt-0 w-56`}
                  value={choice}
                  disabled={pending || faculty.length === 0}
                  onChange={(event) =>
                    setSelected((current) => ({
                      ...current,
                      [proposal.id]: event.target.value,
                    }))
                  }
                >
                  <option value="">Choose faculty reviewer...</option>
                  {faculty.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.department})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className={btnOutline}
                  disabled={
                    pending ||
                    !choice ||
                    choice === proposal.faculty_id ||
                    faculty.length === 0
                  }
                  onClick={() => void assign(proposal)}
                >
                  {pending
                    ? "Saving..."
                    : proposal.faculty_id
                      ? "Reassign"
                      : "Assign"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
