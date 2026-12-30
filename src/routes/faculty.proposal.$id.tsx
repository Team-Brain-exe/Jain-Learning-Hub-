import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  downloadCourseProposalDocument,
  fetchProposalForReview,
  submitProposalReviewDecision,
  type CourseProposalResponse,
} from "@/lib/api-client";
import {
  PageHeader,
  RequireRole,
  btn,
  btnOutline,
  fmtDateTime,
  input,
} from "@/components/studio/ui";
import { ArrowLeft, CheckCircle, Download, XCircle, RotateCcw } from "lucide-react";

export const Route = createFileRoute("/faculty/proposal/$id")({
  component: () => {
    const { id } = Route.useParams();
    return (
      <RequireRole roles={["reviewer", "admin"]}>
        <FacultyProposalDetail id={id} />
      </RequireRole>
    );
  },
});

function FacultyProposalDetail({ id }: { id: string }) {
  const [proposal, setProposal] = useState<CourseProposalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProposalForReview(id);
      setProposal(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load proposal.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleDecision = async (decision: "approve" | "reject" | "request_changes") => {
    if ((decision === "reject" || decision === "request_changes") && !feedback.trim()) {
      setError("Feedback is required when rejecting or requesting changes.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setActionMsg(null);
    try {
      const updated = await submitProposalReviewDecision(id, {
        decision,
        feedback: feedback.trim() || undefined,
      });
      setProposal(updated);
      setActionMsg(`Decision recorded: ${decision}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit decision.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading proposal…</div>;
  if (!proposal) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Link to="/faculty/proposals" className="inline-flex items-center gap-1.5 text-xs text-primary">
          <ArrowLeft className="h-4 w-4" /> Back to Proposal Queue
        </Link>
        <p className="text-sm text-destructive">{error || "Proposal not found."}</p>
      </div>
    );
  }

  const canDecide = proposal.status === "PENDING" || proposal.status === "UNDER_REVIEW";

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <Link to="/faculty/proposals" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to Proposal Queue
      </Link>

      <PageHeader
        eyebrow={`Proposal v${proposal.current_version} · ${proposal.status}`}
        title={proposal.title}
        subtitle={`Subject: ${proposal.subject} · Format: ${proposal.content_format} · Student: ${proposal.student_id}`}
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
          {actionMsg}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-border bg-card p-6">
        <div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Description</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">{proposal.description}</p>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Learning Objectives</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">{proposal.objectives}</p>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">Planned Modules & Content</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">{proposal.planned_content}</p>
        </div>
        {proposal.sample_asset_id && (
          <div>
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">Sample Material Asset ID</h3>
            <code className="text-xs">{proposal.sample_asset_id}</code>
          </div>
        )}
      </div>

      {/* Supporting Documents */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-3">
        <h3 className="text-sm font-bold">Supporting Documents ({proposal.documents.length})</h3>
        {proposal.documents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No supporting documents uploaded.</p>
        ) : (
          <ul className="space-y-2">
            {proposal.documents.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                <span>
                  {doc.file_name} (v{doc.version_number} · {(doc.file_size_bytes / 1024).toFixed(1)} KB)
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadCourseProposalDocument(proposal.id, doc.id, doc.file_name);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Failed to download document.");
                    }
                  }}
                  className={`${btnOutline} h-8 px-3 text-xs`}
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Review History */}
      {proposal.reviews.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-2">
          <h3 className="text-sm font-bold">Review History</h3>
          {proposal.reviews.map((rev) => (
            <div key={rev.id} className="rounded-lg bg-muted/40 p-3 text-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span>{rev.action.toUpperCase()} (v{rev.version_number})</span>
                <span className="text-muted-foreground">{fmtDateTime(rev.created_at)}</span>
              </div>
              {(rev.rejection_reason || rev.comment) && (
                <p>{rev.rejection_reason || rev.comment}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Decision Form */}
      {canDecide && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h3 className="text-sm font-bold">Faculty Decision</h3>
          <textarea
            className={input}
            rows={3}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Enter evaluation feedback (required for reject or request changes)..."
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDecision("approve")}
              className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}
            >
              <CheckCircle className="h-4 w-4" /> Approve & Grant Access
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDecision("request_changes")}
              className={btnOutline}
            >
              <RotateCcw className="h-4 w-4" /> Request Changes
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDecision("reject")}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-destructive px-5 text-sm font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" /> Reject
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
