import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  createCourseProposal,
  downloadCourseProposalDocument,
  fetchFacultyDirectory,
  fetchMyCourseProposals,
  formatApiError,
  isSessionExpiredError,
  resubmitCourseProposal,
  submitCourseProposal,
  updateCourseProposal,
  uploadCourseProposalDocuments,
  type CourseProposalResponse,
  type FacultyDirectoryItem,
  type ProposalStatus,
} from "@/lib/api-client";
import {
  Empty,
  Field,
  PageHeader,
  RequireRole,
  btn,
  btnGhost,
  btnOutline,
  card,
  fmtDateTime,
  input,
} from "@/components/studio/ui";

export const Route = createFileRoute("/proposals")({
  head: () => ({
    meta: [
      { title: "Course Proposals â€” JAIN FET Learning Hub" },
      {
        name: "description",
        content:
          "Submit course proposals with supporting documents, track faculty feedback, and unlock Creator Studio.",
      },
    ],
  }),
  component: () => (
    <RequireRole roles={["learner", "creator", "admin"]}>
      <StudentProposalsPage />
    </RequireRole>
  ),
});

const ALLOWED_EXTENSIONS = [".pdf", ".ppt", ".pptx", ".docx"];

const STATUS_BADGE: Record<ProposalStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-muted text-muted-foreground" },
  PENDING: { label: "Submitted Â· Pending Review", cls: "bg-secondary text-primary" },
  UNDER_REVIEW: { label: "Under Faculty Review", cls: "bg-warning/15 text-warning" },
  CHANGES_REQUESTED: { label: "Changes Requested", cls: "bg-warning/20 text-warning" },
  APPROVED: { label: "Approved", cls: "bg-success/15 text-success" },
  REJECTED: { label: "Rejected", cls: "bg-destructive/15 text-destructive" },
};

function isAllowedDocument(file: File): boolean {
  const lower = file.name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StudentProposalsPage() {
  const [proposals, setProposals] = useState<CourseProposalResponse[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Form state
  const [editingProposal, setEditingProposal] = useState<CourseProposalResponse | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [plannedContent, setPlannedContent] = useState("");
  const [contentFormat, setContentFormat] = useState("mixed");
  const [facultyId, setFacultyId] = useState("");
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    setSessionExpired(false);
    try {
      const [propsData, facData] = await Promise.all([
        fetchMyCourseProposals(),
        fetchFacultyDirectory().catch(() => []),
      ]);
      setProposals(propsData || []);
      setFacultyList(facData || []);
    } catch (err) {
      if (isSessionExpiredError(err)) {
        setSessionExpired(true);
      }
      setError(formatApiError(err, "Unable to load course proposals."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const resetForm = () => {
    setEditingProposal(null);
    setTitle("");
    setSubject("");
    setDescription("");
    setObjectives("");
    setPlannedContent("");
    setContentFormat("mixed");
    setFacultyId("");
    setStagedFiles([]);
  };

  const startEdit = (p: CourseProposalResponse) => {
    setEditingProposal(p);
    setTitle(p.title);
    setSubject(p.subject);
    setDescription(p.description);
    setObjectives(p.objectives);
    setPlannedContent(p.planned_content);
    setContentFormat(p.content_format || "mixed");
    setFacultyId(p.faculty_id || "");
    setStagedFiles([]);
    setNotice(null);
    setError(null);
  };

  const handleFilePick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const valid: File[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (!isAllowedDocument(file)) {
        rejected.push(file.name);
      } else {
        valid.push(file);
      }
    }

    if (rejected.length > 0) {
      const msg = `Unsupported file format: ${rejected.join(", ")}. Allowed: PDF, PPT, PPTX, DOCX.`;
      setError(msg);
      toast.error(msg);
    }

    if (valid.length > 0) {
      setStagedFiles((prev) => {
        const existingNames = new Set(prev.map((f) => `${f.name}:${f.size}`));
        const deduped = valid.filter((f) => !existingNames.has(`${f.name}:${f.size}`));
        return [...prev, ...deduped];
      });
    }
  };

  const removeStagedFile = (index: number) => {
    setStagedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (submitAfterSave: boolean) => {
    if (title.trim().length < 3 || subject.trim().length < 2 || description.trim().length < 10) {
      const msg = "Please complete the title, subject/category, and description (at least 10 characters).";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (objectives.trim().length < 5 || plannedContent.trim().length < 5) {
      const msg = "Please provide learning objectives and planned content.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    setSessionExpired(false);

    try {
      const payload = {
        title: title.trim(),
        subject: subject.trim(),
        description: description.trim(),
        objectives: objectives.trim(),
        planned_content: plannedContent.trim(),
        content_format: contentFormat,
        ...(facultyId ? { faculty_id: facultyId } : {}),
      };

      const saved = editingProposal
        ? await updateCourseProposal(editingProposal.id, payload)
        : await createCourseProposal(payload);

      if (stagedFiles.length > 0) {
        await uploadCourseProposalDocuments(saved.id, stagedFiles);
      }

      if (submitAfterSave) {
        if (editingProposal?.status === "CHANGES_REQUESTED") {
          await resubmitCourseProposal(saved.id);
          setNotice("Proposal revised and resubmitted to faculty for review.");
          toast.success("Proposal resubmitted for review.");
        } else {
          await submitCourseProposal(saved.id);
          setNotice("Proposal submitted to faculty for review.");
          toast.success("Proposal submitted for review.");
        }
      } else {
        setNotice("Proposal draft saved.");
        toast.success("Proposal draft saved.");
      }

      resetForm();
      await loadAll();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        setSessionExpired(true);
      }
      const msg = formatApiError(err, "Failed to save course proposal.");
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResubmitDirect = async (proposal: CourseProposalResponse) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (proposal.status === "CHANGES_REQUESTED") {
        await resubmitCourseProposal(proposal.id);
      } else {
        await submitCourseProposal(proposal.id);
      }
      setNotice(`Proposal "${proposal.title}" submitted for faculty review.`);
      toast.success("Proposal submitted for faculty review.");
      await loadAll();
    } catch (err) {
      if (isSessionExpiredError(err)) setSessionExpired(true);
      const msg = formatApiError(err, "Failed to submit proposal.");
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadDoc = async (proposalId: string, docId: string, fileName: string) => {
    try {
      await downloadCourseProposalDocument(proposalId, docId, fileName);
    } catch (err) {
      if (isSessionExpiredError(err)) setSessionExpired(true);
      toast.error(formatApiError(err, "Unable to download document."));
    }
  };

  const isResubmitting = editingProposal?.status === "CHANGES_REQUESTED";

  return (
    <div>
      <PageHeader
        eyebrow="Course Proposals"
        title="Submit & Track Course Proposals"
        subtitle="Propose a new course, attach supporting syllabus or slides (PDF, PPT, PPTX, DOCX), and unlock Creator Studio once faculty approves."
        actions={
          <button type="button" onClick={() => void loadAll()} className={btnOutline} disabled={loading}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        {sessionExpired && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <p className="font-medium text-destructive">
              Your session has expired. Please sign in again to continue.
            </p>
            <Link to="/login" search={{ review: undefined }} className={btn}>
              Sign in
            </Link>
          </div>
        )}

        {error && !sessionExpired && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {notice && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-success/40 bg-success/10 p-4 text-sm text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{notice}</p>
          </div>
        )}

        {/* Proposal Submission / Revision Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave(false);
          }}
          className={`${card} space-y-5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-lg font-bold">
                {editingProposal
                  ? isResubmitting
                    ? `Revise Proposal: ${editingProposal.title}`
                    : `Edit Draft: ${editingProposal.title}`
                  : "New Course Proposal"}
              </h2>
              {editingProposal?.latest_feedback && (
                <p className="mt-1 text-xs text-warning">
                  <strong>Requested changes:</strong> {editingProposal.latest_feedback}
                </p>
              )}
            </div>
            {editingProposal && (
              <button type="button" onClick={resetForm} className={btnGhost}>
                Cancel editing
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Course Title">
              <input
                className={input}
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Applied Machine Learning Foundations"
              />
            </Field>

            <Field label="Subject / Category">
              <input
                className={input}
                required
                minLength={2}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Computer Science, Mathematics"
              />
            </Field>
          </div>

          <Field label="Course Description">
            <textarea
              className={input}
              required
              minLength={10}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize target audience, scope, and core outcomes..."
            />
          </Field>

          <Field label="Learning Objectives">
            <textarea
              className={input}
              required
              minLength={5}
              rows={3}
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              placeholder="List what learners will be able to build or explain..."
            />
          </Field>

          <Field label="Planned Content & Module Outline">
            <textarea
              className={input}
              required
              minLength={5}
              rows={4}
              value={plannedContent}
              onChange={(e) => setPlannedContent(e.target.value)}
              placeholder="Module 1: Introduction...&#10;Module 2: Core Concepts..."
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Primary Content Format">
              <select
                className={input}
                value={contentFormat}
                onChange={(e) => setContentFormat(e.target.value)}
              >
                <option value="mixed">Mixed (Video + Slides + Readings)</option>
                <option value="video">Video Lectures</option>
                <option value="slides">Presentation Slides</option>
                <option value="document">Documents & Notes</option>
              </select>
            </Field>

            <Field label="Preferred Faculty Reviewer (Optional)">
              <select
                className={input}
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
              >
                <option value="">Leave unassigned (admin assignment required)</option>
                {facultyList.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.department})
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {/* Supporting Documents Upload */}
          <div className="space-y-2 rounded-lg border border-dashed border-border bg-background/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">Supporting Documents</p>
                <p className="text-xs text-muted-foreground">
                  Upload syllabus, outline, or sample slides (PDF, PPT, PPTX, DOCX).
                </p>
              </div>
              <label className={`${btnOutline} h-9 cursor-pointer px-3 text-xs`}>
                <Upload className="h-3.5 w-3.5" />
                Select files
                <input
                  type="file"
                  multiple
                  accept=".pdf,.ppt,.pptx,.docx"
                  className="sr-only"
                  aria-label="Upload supporting documents"
                  onChange={(e) => {
                    handleFilePick(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {stagedFiles.length > 0 && (
              <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-card">
                {stagedFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${file.size}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-primary" />
                      <span className="truncate font-medium">{file.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        ({formatBytes(file.size)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeStagedFile(idx)}
                      aria-label={`Remove ${file.name}`}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {editingProposal && editingProposal.documents.length > 0 && (
              <div className="pt-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Already attached: </span>
                {editingProposal.documents.map((d) => d.file_name).join(", ")}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={saving} className={btnOutline}>
              {saving ? "Savingâ€¦" : "Save Draft"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className={btn}
            >
              <Send className="h-4 w-4" />
              {saving
                ? "Submittingâ€¦"
                : isResubmitting
                  ? "Resubmit Proposal"
                  : "Submit for Review"}
            </button>
          </div>
        </form>

        {/* Proposal Status & Feedback List */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold">My Proposals</h2>

          {loading ? (
            <p className="text-sm text-muted-foreground" role="status">
              Loading your course proposalsâ€¦
            </p>
          ) : proposals.length === 0 ? (
            <Empty
              title="No proposals submitted yet"
              body="Create a course proposal above and submit it for faculty review to unlock Creator Studio."
            />
          ) : (
            <div className="grid gap-4">
              {proposals.map((p) => {
                const badge = STATUS_BADGE[p.status] ?? {
                  label: p.status,
                  cls: "bg-muted text-muted-foreground",
                };
                const rejectionReview = p.reviews.find((r) => r.action === "reject");

                return (
                  <article key={p.id} className={`${card} space-y-3`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold">{p.title}</h3>
                        <p className="text-xs text-muted-foreground">
                          {p.subject} Â· Format: {p.content_format} Â· v{p.current_version} Â· Updated{" "}
                          {fmtDateTime(p.updated_at)}
                        </p>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    <p className="text-sm text-muted-foreground">{p.description}</p>

                    {/* Approval Confirmation */}
                    {p.status === "APPROVED" && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/10 p-3 text-xs">
                        <div className="flex items-start gap-2 text-success">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <p className="font-semibold">
                              Proposal Approved! Creator Studio is now unlocked for this course.
                            </p>
                            {p.latest_feedback && (
                              <p className="mt-0.5 text-foreground">
                                Faculty note: {p.latest_feedback}
                              </p>
                            )}
                          </div>
                        </div>
                        {p.unlocked_course_id ? (
                          <Link
                            to="/creator/$id"
                            params={{ id: p.unlocked_course_id }}
                            className={btn}
                          >
                            Open Creator Studio
                          </Link>
                        ) : (
                          <Link to="/creator" className={btn}>
                            Open Creator Studio
                          </Link>
                        )}
                      </div>
                    )}

                    {/* Rejection Reason */}
                    {p.status === "REJECTED" && (
                      <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <p className="font-semibold">Proposal Rejected</p>
                          <p className="mt-0.5">
                            {rejectionReview?.rejection_reason ||
                              p.latest_feedback ||
                              "No detailed rejection reason provided."}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Faculty Comments / Requested Changes */}
                    {p.status === "CHANGES_REQUESTED" && p.latest_feedback && (
                      <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs">
                        <p className="font-semibold text-warning">Faculty Requested Changes</p>
                        <p className="mt-0.5 text-foreground">{p.latest_feedback}</p>
                      </div>
                    )}

                    {p.status !== "APPROVED" &&
                      p.status !== "REJECTED" &&
                      p.status !== "CHANGES_REQUESTED" &&
                      p.latest_feedback && (
                        <div className="rounded-lg bg-muted/60 p-3 text-xs">
                          <span className="font-semibold">Faculty Comment: </span>
                          {p.latest_feedback}
                        </div>
                      )}

                    {/* Attached Documents */}
                    {p.documents.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-foreground">Documents:</span>
                        {p.documents.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => void handleDownloadDoc(p.id, doc.id, doc.file_name)}
                            className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 hover:bg-accent"
                          >
                            <FileText className="h-3 w-3 text-primary" />
                            {doc.file_name} (v{doc.version_number})
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Review History */}
                    {p.reviews.length > 0 && (
                      <details className="rounded-lg bg-muted/40 p-3 text-xs">
                        <summary className="cursor-pointer font-semibold">
                          Faculty Review History ({p.reviews.length})
                        </summary>
                        <div className="mt-2 space-y-2">
                          {p.reviews.map((rev) => (
                            <div key={rev.id} className="border-t border-border/60 pt-2">
                              <span className="font-semibold uppercase">{rev.action.replace("_", " ")}</span>{" "}
                              (v{rev.version_number}) Â· {fmtDateTime(rev.created_at)}
                              {(rev.rejection_reason || rev.comment) && (
                                <p className="mt-0.5 text-muted-foreground">
                                  {rev.rejection_reason || rev.comment}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {(p.status === "DRAFT" ||
                        p.status === "PENDING" ||
                        p.status === "CHANGES_REQUESTED") && (
                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            className={btnOutline}
                          >
                            {p.status === "CHANGES_REQUESTED" ? "Edit & Revise" : "Edit Proposal"}
                          </button>
                        )}

                      {(p.status === "DRAFT" || p.status === "CHANGES_REQUESTED") && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleResubmitDirect(p)}
                          className={btn}
                        >
                          <Send className="h-3.5 w-3.5" />
                          {p.status === "CHANGES_REQUESTED" ? "Resubmit" : "Submit"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
