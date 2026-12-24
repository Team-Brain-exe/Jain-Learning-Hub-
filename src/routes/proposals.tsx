import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  createCourseProposal,
  fetchFacultyDirectory,
  fetchMyCourseProposals,
  submitCourseProposal,
  updateCourseProposal,
  uploadCourseProposalDocuments,
  type CourseProposalResponse,
  type FacultyDirectoryItem,
} from "@/lib/api-client";
import {
  Empty,
  Field,
  PageHeader,
  RequireRole,
  btn,
  btnOutline,
  fmtDateTime,
  input,
} from "@/components/studio/ui";
import { CheckCircle2, FileText, Send, Upload } from "lucide-react";

export const Route = createFileRoute("/proposals")({
  component: () => (
    <RequireRole roles={["learner", "creator", "admin"]}>
      <StudentProposalsPage />
    </RequireRole>
  ),
});

function StudentProposalsPage() {
  const [proposals, setProposals] = useState<CourseProposalResponse[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [plannedContent, setPlannedContent] = useState("");
  const [contentFormat, setContentFormat] = useState("mixed");
  const [sampleAssetId, setSampleAssetId] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [propsData, facData] = await Promise.all([
        fetchMyCourseProposals(),
        fetchFacultyDirectory().catch(() => []),
      ]);
      setProposals(propsData || []);
      setFacultyList(facData || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load course proposals.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setSubject("");
    setDescription("");
    setObjectives("");
    setPlannedContent("");
    setContentFormat("mixed");
    setSampleAssetId("");
    setFacultyId("");
    setFiles(null);
  };

  const startEdit = (p: CourseProposalResponse) => {
    setEditingId(p.id);
    setTitle(p.title);
    setSubject(p.subject);
    setDescription(p.description);
    setObjectives(p.objectives);
    setPlannedContent(p.planned_content);
    setContentFormat(p.content_format || "mixed");
    setSampleAssetId(p.sample_asset_id || "");
    setFacultyId(p.faculty_id || "");
    setNotice(null);
    setError(null);
  };

  const handleSave = async (submitAfterSave: boolean) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        title,
        subject,
        description,
        objectives,
        planned_content: plannedContent,
        content_format: contentFormat,
        sample_asset_id: sampleAssetId.trim() || undefined,
        faculty_id: facultyId || undefined,
      };
      const saved = editingId
        ? await updateCourseProposal(editingId, payload)
        : await createCourseProposal(payload);

      if (files && files.length > 0) {
        await uploadCourseProposalDocuments(saved.id, Array.from(files));
      }

      if (submitAfterSave) {
        await submitCourseProposal(saved.id);
        setNotice("Proposal submitted for faculty review.");
      } else {
        setNotice("Proposal draft saved.");
      }
      resetForm();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save proposal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <PageHeader
        eyebrow="Creator Eligibility"
        title="Course Proposal Application"
        subtitle="Submit your course proposal and sample teaching materials for faculty approval before accessing Creator Studio."
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" />
          {notice}
        </div>
      )}

      {/* Proposal Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave(false);
        }}
        className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm"
      >
        <h2 className="text-lg font-bold">
          {editingId ? "Edit Course Proposal" : "New Course Proposal"}
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Course Title">
            <input
              className={input}
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Applied Machine Learning"
            />
          </Field>
          <Field label="Subject / Domain">
            <input
              className={input}
              required
              minLength={2}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Artificial Intelligence"
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Intended Content Format">
            <select
              className={input}
              value={contentFormat}
              onChange={(e) => setContentFormat(e.target.value)}
            >
              <option value="mixed">Mixed (Video + Documents)</option>
              <option value="video">Video</option>
              <option value="document">Document (PDF / Slides)</option>
              <option value="audio">Audio</option>
            </select>
          </Field>
          <Field label="Preferred Faculty Reviewer (Optional)">
            <select
              className={input}
              value={facultyId}
              onChange={(e) => setFacultyId(e.target.value)}
            >
              <option value="">Assign later</option>
              {facultyList.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.department})
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Course Description">
          <textarea
            className={input}
            required
            minLength={10}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what learners will gain from this course..."
          />
        </Field>

        <Field label="Learning Objectives">
          <textarea
            className={input}
            required
            minLength={5}
            rows={2}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder="Key outcomes learners will achieve..."
          />
        </Field>

        <Field label="Planned Modules & Topics">
          <textarea
            className={input}
            required
            minLength={5}
            rows={3}
            value={plannedContent}
            onChange={(e) => setPlannedContent(e.target.value)}
            placeholder="Module 1: ..., Module 2: ..."
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sample Teaching Material Asset ID (Optional)">
            <input
              className={input}
              value={sampleAssetId}
              onChange={(e) => setSampleAssetId(e.target.value)}
              placeholder="Optional finalized upload asset ID"
            />
          </Field>
          <Field label="Supporting Documents (PDF, PPT, PPTX, DOCX)">
            <div className="mt-1.5 flex items-center gap-2">
              <Upload className="h-4 w-4 text-muted-foreground" />
              <input
                type="file"
                multiple
                accept=".pdf,.ppt,.pptx,.docx"
                onChange={(e) => setFiles(e.target.files)}
                className="text-xs"
              />
            </div>
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="submit" disabled={saving} className={btnOutline}>
            {saving ? "Saving..." : "Save Draft"}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className={btn}
          >
            <Send className="h-4 w-4" />
            {saving ? "Submitting..." : "Submit for Review"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className={btnOutline}>
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      {/* Existing Proposals */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">My Proposals</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading proposals...</p>
        ) : proposals.length === 0 ? (
          <Empty
            title="No proposals submitted yet"
            body="Create a course proposal draft above and submit it for faculty evaluation."
          />
        ) : (
          <div className="grid gap-3">
            {proposals.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-border bg-card p-5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{p.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {p.subject} · Format: {p.content_format} · v{p.current_version} · Updated{" "}
                      {fmtDateTime(p.updated_at)}
                    </p>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
                    {p.status}
                  </span>
                </div>

                {p.latest_feedback && (
                  <p className="rounded bg-muted/50 p-2.5 text-xs text-foreground">
                    <strong>Latest Faculty Feedback:</strong> {p.latest_feedback}
                  </p>
                )}

                {p.documents.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Documents:</span>{" "}
                    {p.documents.map((d) => `${d.file_name} (v${d.version_number})`).join(", ")}
                  </div>
                )}

                {p.reviews.length > 0 && (
                  <details className="rounded bg-muted/30 p-2.5 text-xs">
                    <summary className="cursor-pointer font-semibold">
                      Review History ({p.reviews.length})
                    </summary>
                    <div className="mt-2 space-y-1.5">
                      {p.reviews.map((rev) => (
                        <div key={rev.id} className="border-t border-border/50 pt-1.5">
                          <span className="font-semibold">
                            {rev.action.toUpperCase()} (v{rev.version_number})
                          </span>{" "}
                          · {fmtDateTime(rev.created_at)}
                          {(rev.rejection_reason || rev.comment) && (
                            <p className="text-muted-foreground">
                              {rev.rejection_reason || rev.comment}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(p.status === "DRAFT" || p.status === "PENDING" || p.status === "CHANGES_REQUESTED") && (
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className={`${btnOutline} h-8 px-3 text-xs`}
                    >
                      Edit / Revise
                    </button>
                  )}
                  {p.status === "APPROVED" && (
                    <Link to="/creator" className={`${btn} h-8 px-3 text-xs`}>
                      <FileText className="h-3.5 w-3.5" />
                      Open Creator Studio
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
