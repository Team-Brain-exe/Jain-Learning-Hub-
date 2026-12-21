
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

import { ConsentForm } from "@/components/consent/ConsentForm";
import { UploadPermissionBadge } from "@/components/consent/UploadPermissionBadge";
import {
  useMyUploadPermissions,
  type MyPermissionView,
} from "@/hooks/use-my-upload-permissions";
import { initializeAuth, useAuth } from "@/hooks/use-auth";
import {
  createUploadPermission,
  uploadProposalDocuments,
  fetchProposalDocuments,
  downloadProposalDocument,
  type ProposalDocumentResponse,
  fetchFacultyDirectory,
  type FacultyDirectoryItem,
} from "@/lib/api-client";
import type { ConsentFormValues } from "@/lib/consent-schema";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

const buttonClass =
  "mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted";

export function StudentPermissionStatus() {
  const { role, token, isSignedIn } = useAuth();

  const [authChecking, setAuthChecking] = useState(true);
  const [faculty, setFaculty] = useState<FacultyDirectoryItem[]>([]);
  const [facultyLoading, setFacultyLoading] = useState(false);
  const [facultyError, setFacultyError] = useState<string | null>(null);
  const [facultyAttempt, setFacultyAttempt] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingDocumentUpload, setPendingDocumentUpload] = useState<{
    permissionId: string;
    files: File[];
  } | null>(null);

  const canRequestPermission =
    !authChecking &&
    Boolean(token) &&
    isSignedIn &&
    (role === "learner" || role === "creator");

  const { items, loading, error, retry } =
    useMyUploadPermissions(canRequestPermission);

  useEffect(() => {
    let cancelled = false;

    initializeAuth().finally(() => {
      if (!cancelled) {
        setAuthChecking(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!canRequestPermission) return;

    let cancelled = false;

    setFacultyLoading(true);
    setFacultyError(null);

    fetchFacultyDirectory()
      .then((result) => {
        if (!cancelled) {
          // The backend already returns only active faculty members.
          // Its response does not include an is_active property.
          setFaculty(result);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFacultyError(
            err instanceof Error ? err.message : "Unable to load faculty.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFacultyLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [canRequestPermission, facultyAttempt]);

  const retryFaculty = () => {
    setFacultyError(null);
    setFacultyAttempt((attempt) => attempt + 1);
  };

  const handleSubmit = async (values: ConsentFormValues, files: File[]) => {
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const permission = await createUploadPermission({
        faculty_id: values.facultyId,
        title: values.title,
        content_type: values.category.toLowerCase(),
        format: values.format,
        description: values.description,
        consent_declared: values.consent,
      });

      if (files.length > 0) {
        try {
          await uploadProposalDocuments(permission.id, files);
        } catch (uploadErr: unknown) {
          setPendingDocumentUpload({ permissionId: permission.id, files });
          retry();
          setSubmitError(
            `Request created, but documents could not be uploaded. Request ID: ${permission.id}. ${uploadErr instanceof Error ? uploadErr.message : "Please try again."}`
          );
          return;
        }
      }

      setSuccessMessage(
        files.length > 0
          ? "Permission request and proposal documents submitted successfully."
          : "Your consent request has been submitted successfully. You can track its status below.",
      );
      retry();
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : "Unable to submit your request. Please try again.",
      );
    }
  };


  const retryDocumentUpload = async () => {
    if (!pendingDocumentUpload) return;

    setSubmitError(null);
    try {
      await uploadProposalDocuments(
        pendingDocumentUpload.permissionId,
        pendingDocumentUpload.files,
      );
      setPendingDocumentUpload(null);
      setSuccessMessage("Proposal documents uploaded successfully.");
      retry();
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : "Document upload failed. Please try again.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold">My upload permissions</h1>

      <p className="mt-1 text-sm text-muted-foreground">
        Submit a content consent request and track the status of your requests.
      </p>

      <section className="mt-8 space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Request upload permission</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Submit your content details and choose a faculty reviewer. This is
            the initial consent request, not the actual file upload or
            publication approval.
          </p>
        </div>

        {authChecking && (
          <p role="status" className="text-sm text-muted-foreground">
            Checking your sign-in session...
          </p>
        )}

        {!authChecking && (!isSignedIn || !token) && (
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-medium">Backend student sign-in required</p>

            <p className="mt-1 text-sm text-muted-foreground">
              Please sign in with your backend student account to submit a
              consent request. Demo sign-in does not support API submissions.
            </p>

            <Link
              to="/login"
              search={{ review: undefined }}
              className="mt-3 inline-block text-sm font-medium text-primary underline"
            >
              Go to sign in
            </Link>
          </div>
        )}

        {!authChecking &&
          token &&
          isSignedIn &&
          role !== "learner" &&
          role !== "creator" && (
            <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
              Only student accounts can submit upload permission requests.
            </p>
          )}

        {canRequestPermission && (
          <>
            {facultyLoading && (
              <p role="status" className="text-sm text-muted-foreground">
                Loading available faculty reviewers...
              </p>
            )}

            {facultyError && (
              <div
                role="alert"
                className="rounded-xl border border-border bg-card p-5"
              >
                <p className="font-medium">
                  We couldn't load the faculty directory.
                </p>

                <p className="mt-1 text-sm text-muted-foreground">
                  {facultyError}
                </p>

                <button
                  type="button"
                  onClick={retryFaculty}
                  className={buttonClass}
                >
                  Try again
                </button>
              </div>
            )}

            {!facultyLoading && !facultyError && faculty.length === 0 && (
              <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                No active faculty reviewers are currently available.
              </p>
            )}

            {!facultyLoading && !facultyError && faculty.length > 0 && (
              <ConsentForm
                onSubmit={handleSubmit}
                faculty={faculty}
                facultyLoading={facultyLoading}
              />
            )}
          </>
        )}

        {pendingDocumentUpload && (
          <button
            type="button"
            onClick={retryDocumentUpload}
            className="mt-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Retry document upload
          </button>
        )}

        {submitError && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 p-3 text-sm"
          >
            {submitError}
          </p>
        )}

        {successMessage && (
          <p
            role="status"
            className="rounded-lg border border-border bg-card p-3 text-sm"
          >
            {successMessage}
          </p>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Your permission requests</h2>

        <div className="mt-4">
          {authChecking && (
            <p role="status" className="text-sm text-muted-foreground">
              Checking your sign-in session before loading requests...
            </p>
          )}

          {!authChecking && !canRequestPermission && (
            <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
              {!isSignedIn || !token
                ? "Please sign in with your backend student account to view your permission requests."
                : "Permission requests are available only to student accounts."}
            </p>
          )}

          {canRequestPermission && loading && (
            <p role="status" className="text-sm text-muted-foreground">
              Loading your requests...
            </p>
          )}

          {canRequestPermission && !loading && error && (
            <div
              role="alert"
              className="rounded-xl border border-border bg-card p-5"
            >
              <p className="font-medium">We couldn't load your requests.</p>

              <p className="mt-1 text-sm text-muted-foreground">{error}</p>

              <button type="button" onClick={retry} className={buttonClass}>
                Try again
              </button>
            </div>
          )}

          {canRequestPermission &&
            !loading &&
            !error &&
            items.length === 0 && (
              <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                You have no permission requests yet.
              </p>
            )}

          {canRequestPermission &&
            !loading &&
            !error &&
            items.length > 0 && (
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {items.map((permission) => (
                  <PermissionItem
                    key={permission.id}
                    permission={permission}
                  />
                ))}
              </ul>
            )}
        </div>
      </section>
    </div>
  );
}

function PermissionItem({
  permission: p,
}: {
  permission: MyPermissionView;
}) {
  return (
    <li className="space-y-1.5 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{p.title}</p>
        <UploadPermissionBadge status={p.status} />
      </div>

      <p className="text-sm text-muted-foreground">
        Faculty: {p.facultyName ?? p.facultyId}
      </p>

      <p className="text-sm text-muted-foreground">
        Submitted: {formatDate(p.createdAt)}
      </p>

      {p.decidedAt && (
        <p className="text-sm text-muted-foreground">
          Decided: {formatDate(p.decidedAt)}
        </p>
      )}

      {p.remarks && (
        <p className="text-sm">
          <span className="font-medium">Faculty remarks:</span> {p.remarks}
        </p>
      )}
      <StudentProposalDocuments permissionId={p.id} />
    </li>
  );
}


function StudentProposalDocuments({ permissionId }: { permissionId: string }) {
  const [documents, setDocuments] = useState<ProposalDocumentResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadDocuments = async () => {
    setLoading(true);
    setError(null);
    try {
      setDocuments(await fetchProposalDocuments(permissionId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load documents.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, [permissionId]);

  const handleDownload = async (item: ProposalDocumentResponse) => {
    setDownloadingId(item.id);
    setError(null);
    try {
      const blob = await downloadProposalDocument(permissionId, item.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = item.file_name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to download document.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-border p-3">
      <p className="text-sm font-medium">My proposal documents</p>
      {loading && <p className="mt-2 text-xs text-muted-foreground">Loading documents...</p>}
      {error && (
        <div className="mt-2">
          <p role="alert" className="text-xs text-destructive">{error}</p>
          <button type="button" onClick={loadDocuments} className="mt-2 text-xs underline">Retry</button>
        </div>
      )}
      {!loading && !error && documents.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">No proposal documents uploaded.</p>
      )}
      {!loading && documents.length > 0 && (
        <ul className="mt-2 space-y-2">
          {documents.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="break-all text-xs">{item.file_name}</span>
              <button
                type="button"
                onClick={() => handleDownload(item)}
                disabled={downloadingId === item.id}
                className="text-xs font-medium text-primary underline disabled:opacity-50"
              >
                {downloadingId === item.id ? "Downloading..." : "Download"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}