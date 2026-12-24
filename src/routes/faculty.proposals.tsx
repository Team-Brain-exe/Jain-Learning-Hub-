import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchPendingProposalReviews, type CourseProposalResponse } from "@/lib/api-client";
import {
  Empty,
  PageHeader,
  RequireRole,
  btn,
  btnOutline,
  fmtDateTime,
} from "@/components/studio/ui";
import { ArrowRight, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/faculty/proposals")({
  component: () => (
    <RequireRole roles={["reviewer", "admin"]}>
      <FacultyProposalsQueue />
    </RequireRole>
  ),
});

function FacultyProposalsQueue() {
  const [proposals, setProposals] = useState<CourseProposalResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPendingProposalReviews();
      setProposals(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load course proposals.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <PageHeader
        eyebrow="Creator Eligibility Review"
        title="Course Proposal Review Queue"
        subtitle="Evaluate student course proposals and sample materials before granting Creator Studio upload permission."
        actions={
          <button onClick={loadData} disabled={loading} className={`${btnOutline} text-xs`}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading proposals…</p>
      ) : proposals.length === 0 ? (
        <Empty
          title="No pending course proposals"
          body="There are currently no student course proposals awaiting your review."
        />
      ) : (
        <div className="grid gap-3">
          {proposals.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{p.title}</h3>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
                    {p.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Subject: {p.subject} · Student: {p.student_id} · v{p.current_version} · Updated{" "}
                  {fmtDateTime(p.updated_at)}
                </p>
              </div>
              <Link
                to="/faculty/proposal/$id"
                params={{ id: p.id }}
                className={`${btn} inline-flex items-center gap-1.5 text-xs`}
              >
                <span>Review Proposal</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
