
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  archiveSubmission,
  assignReviewer,
  decideCertificate,
  publishSubmission,
  resetDemoData,
  setUserRole,
  updatePolicy,
  usePlatform,
  type Policy,
  type Role,
} from "@/data/platform";

import { useAuth } from "@/hooks/use-auth";
import { ProctoredAttemptsTable } from "@/components/proctor/ProctoredAttemptsTable";

import {
  btn,
  btnGhost,
  btnOutline,
  card,
  Empty,
  fmtDateTime,
  input,
  PageHeader,
  RequireRole,
  StatusBadge,
} from "@/components/studio/ui";

import {
  decideFacultyVerificationRequest,
  fetchAdminFacultyVerificationRequests,
  fetchAdminStudents,
  fetchCourses,
  issueCertificate,
  type AdminFacultyVerificationRequest,
  type AdminStudent,
  type BackendCourse,
  type BackendCertificate,
  type CertificateIssuePayload,
} from "@/lib/api-client";

function CertificateIssuancePanel() {
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [courses, setCourses] = useState<BackendCourse[]>([]);
  const [studentId, setStudentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [certificateType, setCertificateType] =
    useState<CertificateIssuePayload["certificate_type"]>(
      "COURSE_COMPLETION",
    );
  const [isSample, setIsSample] = useState(true);
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState<BackendCertificate | null>(null);

  useEffect(() => {
    let active = true;

    Promise.all([fetchAdminStudents(), fetchCourses()])
      .then(([studentData, courseData]) => {
        if (!active) return;
        setStudents(studentData);
        setCourses(courseData);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load students and courses.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleIssue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!studentId || !courseId) return;

    setIssuing(true);
    setError("");
    setIssued(null);

    try {
      const result = await issueCertificate({
        recipient_id: studentId,
        course_id: courseId,
        certificate_type: certificateType,
        is_sample: isSample,
      });

      setIssued(result);
      toast.success("Certificate issued successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Certificate issuance failed.",
      );
    } finally {
      setIssuing(false);
    }
  }

  return (
    <section className={`${card} mt-6 space-y-4`}>
      <div>
        <h2 className="text-lg font-bold">Issue real certificate</h2>
        <p className="text-sm text-muted-foreground">
          Issue a certificate through the backend for an eligible student.
          Eligibility is checked by the server.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">
          Loading students and courses...
        </p>
      ) : (
        <form onSubmit={handleIssue} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">
              Student
            </label>
            <select
              className={`${input} w-full`}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              required
            >
              <option value="">Select a student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} ({student.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Course
            </label>
            <select
              className={`${input} w-full`}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              required
            >
              <option value="">Select a course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Certificate type
            </label>
            <select
              className={`${input} w-full`}
              value={certificateType}
              onChange={(e) =>
                setCertificateType(
                  e.target.value as CertificateIssuePayload["certificate_type"],
                )
              }
            >
              <option value="COURSE_COMPLETION">
                Course completion
              </option>
              <option value="PEER_EDUCATOR">
                Peer educator
              </option>
            </select>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={isSample}
              onChange={(e) => setIsSample(e.target.checked)}
            />
            <span>
              Sample / prototype certificate
              <span className="block text-xs text-muted-foreground">
                Keep selected unless official university issuance is approved.
              </span>
            </span>
          </label>

          <button
            type="submit"
            className={btn}
            disabled={issuing || loading || !students.length || !courses.length}
          >
            {issuing ? "Issuing..." : "Issue certificate"}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {issued && (
        <div className="rounded-lg border border-border p-4 text-sm">
          <p className="font-semibold">Certificate issued</p>
          <p>Recipient: {issued.recipient_name}</p>
          <p>Certificate code: {issued.certificate_code}</p>
          <p>Type: {issued.certificate_type}</p>
          <p>Sample: {issued.is_sample ? "Yes" : "No"}</p>
          <a
            href={issued.verification_url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block underline"
          >
            Open verification page
          </a>
        </div>
      )}
    </section>
  );
}

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — JAIN FET Learning Hub" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireRole roles={["admin"]}>
      <Admin />
    </RequireRole>
  ),
});

const tabs = [
  "Overview",
  "Submissions",
  "Faculty Verification",
  "Users & roles",
  "Certificates",
  "Policy",
  "Audit log",
] as const;

function Admin() {
  const { user } = useAuth();
  const s = usePlatform();

  const [tab, setTab] =
    useState<(typeof tabs)[number]>("Overview");

  const reviewers = s.users.filter(
    (u) => u.role === "reviewer",
  );

  const pendingCerts = s.certificates.filter(
    (c) => c.status === "requested",
  );

  const [policy, setPolicy] = useState<Policy>(s.policy);

  const stat = (label: string, n: number) => (
    <div className={card}>
      <p className="text-3xl font-extrabold text-navy">{n}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Admin dashboard"
        subtitle="Assign reviewers, publish approved courses, authorise certificates and audit activity."
      />

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div
          role="tablist"
          className="flex gap-1 overflow-x-auto border-b border-border"
        >
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === t
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
            >
              {t}
              {t === "Certificates" && pendingCerts.length
                ? ` (${pendingCerts.length})`
                : ""}
            </button>
          ))}
        </div>

        {tab === "Overview" && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {stat("Users", s.users.length)}
              {stat(
                "Awaiting reviewer",
                s.submissions.filter(
                  (x) => x.status === "submitted",
                ).length,
              )}
              {stat(
                "Under review",
                s.submissions.filter(
                  (x) => x.status === "under_review",
                ).length,
              )}
              {stat(
                "Ready to publish",
                s.submissions.filter(
                  (x) => x.status === "approved",
                ).length,
              )}
              {stat(
                "Published (creator)",
                s.submissions.filter(
                  (x) => x.status === "published",
                ).length,
              )}
              {stat(
                "Certificates issued",
                s.certificates.filter(
                  (c) => c.status === "issued",
                ).length,
              )}
              {stat("Pending certificates", pendingCerts.length)}
              {stat("Quiz attempts", s.attempts.length)}
            </div>

            <button
              className={btnOutline}
              onClick={() => {
                if (confirm("Reset ALL demo data in this browser?")) {
                  resetDemoData();
                  toast.success("Demo data reset");
                }
              }}
            >
              Reset demo data
            </button>

            <ProctoredAttemptsTable
              attempts={s.attempts}
              users={s.users}
            />
          </div>
        )}

        {tab === "Submissions" && (
          <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
            {s.submissions
              .filter((x) => x.status !== "draft")
              .map((x) => (
                <li
                  key={x.id}
                  className="flex flex-wrap items-center gap-3 px-5 py-4"
                >
                  <div className="min-w-56 flex-1">
                    <p className="font-semibold">{x.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {x.ownerName} · reviewer:{" "}
                      {x.reviewerName ?? "unassigned"}
                    </p>
                  </div>

                  <StatusBadge status={x.status} />

                  {(x.status === "submitted" ||
                    x.status === "under_review") && (
                      <select
                        aria-label="Assign reviewer"
                        className={input + " mt-0 w-52"}
                        value={x.reviewerId ?? ""}
                        onChange={(e) => {
                          const err = assignReviewer(
                            x.id,
                            e.target.value,
                            user!,
                          );

                          err
                            ? toast.error(err)
                            : toast.success("Reviewer assigned");
                        }}
                      >
                        <option value="" disabled>
                          Assign reviewer…
                        </option>
                        {reviewers.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    )}

                  {(x.status === "approved" ||
                    x.status === "archived") && (
                      <button
                        className={btn}
                        onClick={() => {
                          const e = publishSubmission(x.id, user!);
                          e
                            ? toast.error(e)
                            : toast.success("Published to catalogue");
                        }}
                      >
                        Publish
                      </button>
                    )}

                  {x.status === "published" && (
                    <button
                      className={btnOutline}
                      onClick={() => {
                        archiveSubmission(x.id, user!);
                        toast.success("Unpublished");
                      }}
                    >
                      Unpublish
                    </button>
                  )}

                  <Link
                    to="/faculty/review/$id"
                    params={{ id: x.id }}
                    className={btnGhost}
                  >
                    Inspect
                  </Link>
                </li>
              ))}

            {!s.submissions.some((x) => x.status !== "draft") && (
              <li className="p-6">
                <Empty title="No submissions yet" />
              </li>
            )}
          </ul>
        )}

        {tab === "Faculty Verification" && (
          <FacultyVerificationPanel />
        )}

        {tab === "Users & roles" && (
          <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-left">
                <tr>
                  <th className="p-3">Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                </tr>
              </thead>

              <tbody>
                {s.users.map((u) => (
                  <tr key={u.id} className="border-t border-border">
                    <td className="p-3 font-medium">{u.name}</td>
                    <td className="p-3 text-muted-foreground">
                      {u.email}
                    </td>
                    <td className="p-3">
                      <select
                        aria-label={`Role for ${u.name}`}
                        disabled={u.id === user!.id}
                        className={input + " mt-0 w-36"}
                        value={u.role}
                        onChange={(e) => {
                          setUserRole(
                            u.id,
                            e.target.value as Role,
                            user!,
                          );
                          toast.success("Role updated");
                        }}
                      >
                        {(
                          [
                            "learner",
                            "creator",
                            "reviewer",
                            "admin",
                          ] as Role[]
                        ).map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "Certificates" && (
          <>
            <CertificateIssuancePanel />

            <h2 className="mt-8 text-lg font-bold">
              Demo certificate requests
            </h2>
            <p className="text-sm text-muted-foreground">
              These requests use the local demo store and are separate from real backend certificates.
            </p>
            <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
              {s.certificates.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center gap-3 px-5 py-4"
                >
                  <div className="min-w-56 flex-1">
                    <p className="font-semibold">{c.courseTitle}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.learnerName} · {c.id} · quiz{" "}
                      {c.quizScore ?? "n/a"}
                      {c.quizScore !== undefined ? "%" : ""}
                    </p>
                  </div>

                  <span className="text-xs font-semibold capitalize">
                    {c.status}
                  </span>

                  {c.status === "requested" && (
                    <>
                      <button
                        className={btn}
                        onClick={() => {
                          decideCertificate(c.id, true, user!);
                          toast.success("Certificate issued");
                        }}
                      >
                        Authorise
                      </button>

                      <button
                        className={btnOutline}
                        onClick={() =>
                          decideCertificate(c.id, false, user!)
                        }
                      >
                        Decline
                      </button>
                    </>
                  )}
                </li>
              ))}

              {!s.certificates.length && (
                <li className="p-6">
                  <Empty title="No certificate requests yet" />
                </li>
              )}
            </ul>
          </>
        )}

            {tab === "Policy" && (
              <form
                className={`${card} mt-6 max-w-xl space-y-4`}
                onSubmit={(e) => {
                  e.preventDefault();
                  updatePolicy(policy, user!);
                  toast.success("Policy saved");
                }}
              >
                <p className="text-sm text-muted-foreground">
                  Rules applied when creators submit courses.
                </p>

                {(
                  [
                    ["minDescriptionChars", "Minimum description length"],
                    ["minOutcomes", "Minimum learning outcomes"],
                    ["minLessons", "Minimum lessons"],
                    ["defaultPassMark", "Default quiz pass mark (%)"],
                  ] as const
                ).map(([k, l]) => (
                  <label
                    key={k}
                    className="block text-sm font-semibold"
                  >
                    {l}
                    <input
                      type="number"
                      min={0}
                      className={input}
                      value={policy[k]}
                      onChange={(e) =>
                        setPolicy({
                          ...policy,
                          [k]: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                ))}

                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={policy.requireQuiz}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        requireQuiz: e.target.checked,
                      })
                    }
                  />
                  Require an assessment before submission
                </label>

                <button className={btn}>Save policy</button>
              </form>
            )}

            {tab === "Audit log" && (
              <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full text-sm">
                  <thead className="bg-secondary text-left">
                    <tr>
                      <th className="p-3">When</th>
                      <th className="p-3">Actor</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">Target</th>
                    </tr>
                  </thead>

                  <tbody>
                    {s.audit.map((a) => (
                      <tr key={a.id} className="border-t border-border">
                        <td className="whitespace-nowrap p-3 text-muted-foreground">
                          {fmtDateTime(a.at)}
                        </td>
                        <td className="p-3">{a.actor}</td>
                        <td className="p-3 font-medium">{a.action}</td>
                        <td className="p-3 text-muted-foreground">
                          {a.target}
                        </td>
                      </tr>
                    ))}

                    {!s.audit.length && (
                      <tr>
                        <td
                          colSpan={4}
                          className="p-6 text-center text-muted-foreground"
                        >
                          No events yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
      </div>
      );
}

      // ------------------------------------------------------------------
      // ADMIN FACULTY VERIFICATION
      // ------------------------------------------------------------------

      type VerificationFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";

      function FacultyVerificationPanel() {
  const [requests, setRequests] = useState<

        AdminFacultyVerificationRequest[]
  >([]);

      const [filter, setFilter] =
      useState<VerificationFilter>("PENDING");

        const [loading, setLoading] = useState(true);
        const [error, setError] = useState<string | null>(null);
        const [busyId, setBusyId] = useState<string | null>(null);
        const [reloadKey, setReloadKey] = useState(0);
        const [remarks, setRemarks] = useState<Record<string, string>>({ });

  useEffect(() => {
            let cancelled = false;

          async function loadRequests() {
            setLoading(true);
          setError(null);

          try {
        const data = await fetchAdminFacultyVerificationRequests(
          filter === "ALL" ? undefined : filter,
          );

          if (!cancelled) {
            setRequests(data);
        }
      } catch (err) {
        if (!cancelled) {
            setError(
              err instanceof Error
                ? err.message
                : "Unable to load faculty verification requests.",
            );
        }
      } finally {
        if (!cancelled) {
            setLoading(false);
        }
      }
    }

          void loadRequests();

    return () => {
            cancelled = true;
    };
  }, [filter, reloadKey]);

          async function handleDecision(
          request: AdminFacultyVerificationRequest,
          decision: "APPROVED" | "REJECTED",
          ) {
    const remark = remarks[request.id]?.trim() ?? "";

          if (decision === "REJECTED" && !remark) {
            toast.error("Please provide a reason before rejecting.");
          return;
    }

          const action = decision === "APPROVED" ? "approve" : "reject";

          if (
          !confirm(
          `Are you sure you want to ${action} ${request.faculty_name}'s verification request?`,
          )
          ) {
      return;
    }

          setBusyId(request.id);

          try {
            await decideFacultyVerificationRequest(request.id, {
              decision,
              ...(remark ? { remarks: remark } : {}),
            });

          toast.success(
          decision === "APPROVED"
          ? "Faculty verification approved."
          : "Faculty verification rejected.",
          );

          const updatedRequests =
          await fetchAdminFacultyVerificationRequests(
          filter === "ALL" ? undefined : filter,
          );

          setRequests(updatedRequests);
    } catch (err) {
            toast.error(
              err instanceof Error
                ? err.message
                : "Unable to process the verification request.",
            );
    } finally {
            setBusyId(null);
    }
  }

          return (
          <section className="mt-6 space-y-5">
            <div>
              <h2 className="text-xl font-bold">Faculty verification requests</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Review faculty identity requests and approve or reject
                access to the faculty directory.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-sm font-semibold">
                Filter requests
                <select
                  className={input + " mt-1 w-48"}
                  value={filter}
                  onChange={(e) =>
                    setFilter(e.target.value as VerificationFilter)
                  }
                >
                  <option value="PENDING">Pending</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="ALL">All requests</option>
                </select>
              </label>

              <button
                type="button"
                className={btnOutline}
                disabled={loading}
                onClick={() => setReloadKey((current) => current + 1)}
              >
                {loading ? "Loading..." : "Refresh"}
              </button>
            </div>

            {loading && (
              <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
                Loading faculty verification requests...
              </div>
            )}

            {!loading && error && (
              <div className="rounded-xl border border-destructive/30 bg-card p-5">
                <p className="font-semibold text-destructive">
                  Could not load requests
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {error}
                </p>
                <button
                  type="button"
                  className={btnOutline + " mt-3"}
                  onClick={() => setReloadKey((current) => current + 1)}
                >
                  Retry
                </button>
              </div>
            )}

            {!loading && !error && requests.length === 0 && (
              <div className="rounded-xl border border-border bg-card p-6">
                <Empty title="No faculty verification requests found" />
              </div>
            )}

            {!loading && !error && requests.length > 0 && (
              <div className="space-y-4">
                {requests.map((request) => (
                  <article
                    key={request.id}
                    className="rounded-xl border border-border bg-card p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">
                          {request.faculty_name}
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {request.faculty_email}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Department: {request.department || "Not provided"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Requested: {fmtDateTime(request.created_at)}
                        </p>
                      </div>

                      <span className="rounded-full border px-3 py-1 text-xs font-semibold">
                        {request.status}
                      </span>
                    </div>

                    {request.admin_remarks && (
                      <div className="mt-4 rounded-lg bg-secondary p-3">
                        <p className="text-xs font-semibold">
                          Previous admin remarks
                        </p>
                        <p className="mt-1 text-sm">
                          {request.admin_remarks}
                        </p>
                      </div>
                    )}

                    {request.status === "PENDING" && (
                      <div className="mt-4 space-y-3">
                        <label className="block text-sm font-semibold">
                          Admin remarks
                          <textarea
                            className={input + " mt-1 min-h-20 w-full"}
                            placeholder="Add remarks or a reason for rejection..."
                            value={remarks[request.id] ?? ""}
                            onChange={(e) =>
                              setRemarks((current) => ({
                                ...current,
                                [request.id]: e.target.value,
                              }))
                            }
                            disabled={busyId === request.id}
                          />
                        </label>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={btn}
                            disabled={busyId === request.id}
                            onClick={() =>
                              void handleDecision(request, "APPROVED")
                            }
                          >
                            {busyId === request.id
                              ? "Processing..."
                              : "Approve"}
                          </button>

                          <button
                            type="button"
                            className={btnOutline}
                            disabled={busyId === request.id}
                            onClick={() =>
                              void handleDecision(request, "REJECTED")
                            }
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
          );
}
