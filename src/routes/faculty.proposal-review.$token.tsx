import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  ApiError,
  downloadPublicProposalDocument,
  fetchPublicFacultyProposal,
  fetchPublicProposalDocuments,
  submitPublicFacultyDecision,
  type PublicFacultyProposal,
  type PublicProposalDocument,
} from "@/lib/api-client";
import { btn, btnOutline, card, Field, fmtDateTime, input, PageHeader } from "@/components/studio/ui";

export const Route = createFileRoute("/faculty/proposal-review/$token")({
  head: () => ({
    meta: [
      { title: "Faculty Proposal Review — JAIN FET Learning Hub" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicFacultyProposalReviewRoute,
});

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PublicFacultyProposalReviewPage({ token }: { token: string }) {
  const [proposal, setProposal] = useState<PublicFacultyProposal | null>(null);
  const [documents, setDocuments] = useState<PublicProposalDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [decisionResult, setDecisionResult] = useState<{
    status: "approved" | "rejected";
    remarks?: string | null;
  } | null>(null);

  const inFlightRef = useRef(false);

  useEffect(() => {
    let active = true;
    const trimmed = token.trim();
    if (!trimmed) {
      setProposal(null);
      setDocuments([]);
      setUnavailableReason(
        "This invitation link is invalid or incomplete. Please check the link from your email.",
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setUnavailableReason(null);
    setProposal(null);
    setDocuments([]);
    setActionError(null);
    setDecisionResult(null);

    Promise.all([
      fetchPublicFacultyProposal(trimmed),
      fetchPublicProposalDocuments(trimmed),
    ])
      .then(([propData, docsData]) => {
        if (!active) return;
        const normalizedStatus = propData.status?.toLowerCase();
        if (normalizedStatus && normalizedStatus !== "pending") {
          setUnavailableReason(
            `This invitation has already been used (current status: ${propData.status}).`,
          );
          return;
        }
        setProposal(propData);
        setDocuments(docsData ?? []);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
          setUnavailableReason(
            "This invitation link is invalid, expired, or has already been used.",
          );
        } else if (err instanceof ApiError && err.status === 409) {
          setUnavailableReason(
            err.message || "This invitation has already been used.",
          );
        } else {
          setUnavailableReason(
            err instanceof Error
              ? err.message
              : "Unable to load this faculty invitation right now.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleDownload(doc: PublicProposalDocument) {
    if (downloadingId) return;
    setDownloadingId(doc.id);
    setActionError(null);
    try {
      await downloadPublicProposalDocument(token, doc.id, doc.file_name);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to download proposal document.";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDecision(decision: "approved" | "rejected") {
    if (inFlightRef.current || submitting || decisionResult) return;

    const trimmedRemarks = remarks.trim();
    if (decision === "rejected" && !trimmedRemarks) {
      const msg = "Remarks are required when rejecting a proposal.";
      setActionError(msg);
      toast.error(msg);
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setActionError(null);

    try {
      const res = await submitPublicFacultyDecision(token, {
        decision,
        ...(trimmedRemarks && { remarks: trimmedRemarks }),
      });
      const finalStatus =
        res.status?.toLowerCase() === "rejected" ? "rejected" : "approved";
      setDecisionResult({
        status: finalStatus,
        remarks: res.remarks ?? (trimmedRemarks || null),
      });
      toast.success(
        finalStatus === "approved"
          ? "Proposal approved successfully."
          : "Proposal rejected with feedback.",
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 409 || err.status === 410)) {
        setUnavailableReason(
          "This invitation link is invalid, expired, or has already been used.",
        );
        setProposal(null);
        setDocuments([]);
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to record your decision. Please try again.";
        setActionError(msg);
        toast.error(msg);
      }
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Faculty Invitation Review"
        title="Course Upload Permission Review"
        subtitle="Review the student's proposal details and supporting documents, then approve or reject the request."
      />

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {loading && (
          <div className={card} role="status">
            <p className="text-sm text-muted-foreground">
              Verifying invitation and loading proposal details…
            </p>
          </div>
        )}

        {!loading && unavailableReason && (
          <section
            role="alert"
            className={`${card} border-destructive/30 bg-destructive/5 space-y-3`}
          >
            <div className="flex items-start gap-3 text-destructive">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <h2 className="text-base font-bold">Invitation Unavailable</h2>
                <p className="mt-1 text-sm text-foreground">{unavailableReason}</p>
              </div>
            </div>
            <div className="pt-1">
              <Link to="/" className={btnOutline}>
                Return to Home
              </Link>
            </div>
          </section>
        )}

        {!loading && !unavailableReason && decisionResult && (
          <section
            role="status"
            className={`${card} space-y-3 ${
              decisionResult.status === "approved"
                ? "border-success/40 bg-success/10"
                : "border-destructive/40 bg-destructive/10"
            }`}
          >
            <div className="flex items-start gap-3">
              {decisionResult.status === "approved" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              )}
              <div>
                <h2 className="text-base font-bold">
                  {decisionResult.status === "approved"
                    ? "Upload Permission Approved"
                    : "Upload Permission Rejected"}
                </h2>
                <p className="mt-1 text-sm text-foreground">
                  {decisionResult.status === "approved"
                    ? `Your approval for "${proposal?.title}" has been recorded. The student can now access Creator Studio.`
                    : `Your rejection for "${proposal?.title}" has been recorded and shared with the student.`}
                </p>
                {decisionResult.remarks && (
                  <p className="mt-2 rounded bg-background/70 p-2.5 text-xs text-foreground">
                    <strong>Recorded Remarks:</strong> {decisionResult.remarks}
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {!loading && !unavailableReason && proposal && !decisionResult && (
          <>
            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{actionError}</p>
              </div>
            )}

            {/* Proposal Overview */}
            <section className={`${card} space-y-4`}>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-xl font-bold">{proposal.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Submitted by <strong>{proposal.student_name}</strong> · Assigned to{" "}
                    <strong>{proposal.faculty_name}</strong> · {fmtDateTime(proposal.created_at)}
                  </p>
                </div>
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
                  Pending Decision
                </span>
              </div>

              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-muted/40 p-3">
                  <p className="text-xs font-semibold text-muted-foreground">Content Type</p>
                  <p className="mt-0.5 font-medium capitalize">{proposal.content_type}</p>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <p className="text-xs font-semibold text-muted-foreground">Planned Format</p>
                  <p className="mt-0.5 font-medium capitalize">{proposal.format}</p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold">Proposal Description</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                  {proposal.description || "No description provided."}
                </p>
              </div>
            </section>

            {/* Attached Proposal Documents */}
            <section className={`${card} space-y-3`}>
              <h3 className="text-base font-bold">
                Submitted Proposal Documents ({documents.length})
              </h3>
              {documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No supporting documents were attached to this request.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border bg-background">
                  {documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{doc.file_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(doc.file_size_bytes)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingId === doc.id}
                        onClick={() => void handleDownload(doc)}
                        className={btnOutline}
                      >
                        <Download className="h-4 w-4" />
                        {downloadingId === doc.id ? "Downloading…" : "Download"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Faculty Decision Controls */}
            <section className={`${card} space-y-4`}>
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-primary" />
                <h3 className="text-base font-bold">Faculty Decision</h3>
              </div>

              <Field
                label="Faculty Remarks"
                hint="Optional when approving. Required when rejecting this proposal."
              >
                <textarea
                  rows={4}
                  maxLength={2000}
                  className={input}
                  disabled={submitting}
                  value={remarks}
                  onChange={(e) => {
                    setRemarks(e.target.value);
                    if (actionError) setActionError(null);
                  }}
                  placeholder="Provide feedback or reason for rejection..."
                />
              </Field>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDecision("approved")}
                  className={btn}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? "Submitting…" : "Approve Request"}
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDecision("rejected")}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-destructive px-5 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  {submitting ? "Submitting…" : "Reject Request"}
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function PublicFacultyProposalReviewRoute() {
  const { token } = Route.useParams();
  return <PublicFacultyProposalReviewPage token={token} />;
}
