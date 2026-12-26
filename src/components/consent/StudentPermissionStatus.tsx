
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";

import { ConsentForm } from "@/components/consent/ConsentForm";
import { UploadPermissionBadge } from "@/components/consent/UploadPermissionBadge";
import {
  useMyUploadPermissions,
  type MyPermissionView,
} from "@/hooks/use-my-upload-permissions";
import { initializeAuth, useAuth } from "@/hooks/use-auth";
import {
  createFacultyVerificationRequest,
  fetchMyFacultyVerificationRequests,
  fetchFacultyDirectory,
  createUploadPermission,
  uploadProposalDocuments,
  sendFacultyInvitation,
  fetchProposalDocuments,
  downloadProposalDocument,
  type FacultyDirectoryItem,
  type FacultyVerificationRequestResponse,
  type ProposalDocumentResponse,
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
  const [verificationRequests, setVerificationRequests] = useState<
    FacultyVerificationRequestResponse[]
  >([]);
  const [faculty, setFaculty] = useState<FacultyDirectoryItem[]>([]);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [verificationAttempt, setVerificationAttempt] = useState(0);

  const [facultyName, setFacultyName] = useState("");
  const [facultyEmail, setFacultyEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [verificationSubmitting, setVerificationSubmitting] = useState(false);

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
      if (!cancelled) setAuthChecking(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!canRequestPermission) return;

    let cancelled = false;

    const loadVerification = async () => {
      setVerificationLoading(true);
      setVerificationError(null);

      try {
        const requests = await fetchMyFacultyVerificationRequests();

        if (cancelled) return;

        setVerificationRequests(requests);

        if (requests.some((request) => request.status === "APPROVED")) {
          const directory = await fetchFacultyDirectory();

          if (!cancelled) setFaculty(directory);
        } else {
          setFaculty([]);
        }
      } catch (err) {
        if (!cancelled) {
          setVerificationError(
            err instanceof Error
              ? err.message
              : "Unable to load faculty verification details.",
          );
        }
      } finally {
        if (!cancelled) setVerificationLoading(false);
      }
    };

    void loadVerification();

    return () => {
      cancelled = true;
    };
  }, [canRequestPermission, verificationAttempt]);

  const retryVerification = () => {
    setVerificationAttempt((attempt) => attempt + 1);
  };

  const handleVerificationSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setVerificationError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    if (!facultyName.trim() || !facultyEmail.trim()) {
      setVerificationError("Faculty name and college email are required.");
      return;
    }

    setVerificationSubmitting(true);

    try {
      await createFacultyVerificationRequest({
        faculty_name: facultyName.trim(),
        faculty_email: facultyEmail.trim(),
        ...(department.trim()
          ? { department: department.trim() }
          : {}),
      });

      setFacultyName("");
      setFacultyEmail("");
      setDepartment("");

      setSuccessMessage(
        "Faculty verification request submitted. You can continue once an administrator approves it.",
      );

      retryVerification();
    } catch (err) {
      setVerificationError(
        err instanceof Error
          ? err.message
          : "Unable to submit faculty verification request.",
      );
    } finally {
      setVerificationSubmitting(false);
    }
  };

  const approvedRequest = [...verificationRequests]
    .reverse()
    .find((request) => request.status === "APPROVED");

  const verifiedFaculty = approvedRequest
    ? faculty.find(
      (member) =>
        member.email.toLowerCase() ===
        approvedRequest.faculty_email.toLowerCase(),
    )
    : undefined;

  const hasPendingVerification = verificationRequests.some(
    (request) => request.status === "PENDING",
  );

  const handleSubmit = async (values: ConsentFormValues, files: File[]) => {
    setSubmitError(null);
    setSuccessMessage(null);

    if (!approvedRequest || !verifiedFaculty) {
      setSubmitError(
        "An approved and verified faculty member is required before submitting your consent request.",
      );
      return;
    }

    if (files.length === 0) {
      setSubmitError("Please upload at least one proposal document.");
      return;
    }

    try {
      const permission = await createUploadPermission({
        faculty_id: verifiedFaculty.id,
        title: values.title,
        content_type: values.category.toLowerCase(),
        format: values.format,
        description: values.description,
        consent_declared: values.consent,
      });

      try {
        await uploadProposalDocuments(permission.id, files);
      } catch (uploadErr) {
        setPendingDocumentUpload({
          permissionId: permission.id,
          files,
        });
        retry();

        setSubmitError(
          `Your request was created, but document upload failed. Request ID: ${permission.id}. ${uploadErr instanceof Error
            ? uploadErr.message
            : "Please retry the upload."
          }`,
        );
        return;
      }

      await sendFacultyInvitation(permission.id);

      setSuccessMessage(
        "Your consent request and proposal documents have been submitted. The faculty reviewer has been invited by email.",
      );

      retry();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to complete your request. Please try again.",
      );
      retry();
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

      try {
        await sendFacultyInvitation(pendingDocumentUpload.permissionId);

        setSuccessMessage(
          "Documents uploaded and faculty invitation sent successfully.",
        );
      } catch (err) {
        setSubmitError(
          `Documents uploaded, but the invitation could not be confirmed: ${err instanceof Error ? err.message : "Please contact support."
          }`,
        );
      }

      retry();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Document upload failed. Please try again.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold">My upload permissions</h1>

      <p className="mt-1 text-sm text-muted-foreground">
        Verify your faculty reviewer, submit your content proposal and track
        your permission requests.
      </p>

      <section className="mt-8 space-y-4">
        <div>
          <h2 className="text-xl font-semibold">
            Request upload permission
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            First submit your faculty details for administrator verification.
            Once approved, you can submit your proposal for faculty review.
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
              Please sign in with your backend student account to submit
              requests. Demo sign-in does not support API submissions.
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
            {verificationLoading && (
              <p role="status" className="text-sm text-muted-foreground">
                Loading your faculty verification status...
              </p>
            )}

            {verificationError && (
              <div
                role="alert"
                className="rounded-xl border border-border bg-card p-5"
              >
                <p className="text-sm">{verificationError}</p>
                <button
                  type="button"
                  onClick={retryVerification}
                  className={buttonClass}
                >
                  Try again
                </button>
              </div>
            )}

            {!verificationLoading && !verificationError && (
              <>
                {verificationRequests.map((request) => (
                  <div
                    key={request.id}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{request.faculty_name}</p>
                      <span className="rounded-full border px-3 py-1 text-xs font-medium">
                        {request.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {request.faculty_email}
                    </p>
                    {request.department && (
                      <p className="text-sm text-muted-foreground">
                        {request.department}
                      </p>
                    )}
                    {request.admin_remarks && (
                      <p className="mt-2 text-sm">
                        Administrator remarks: {request.admin_remarks}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Submitted: {formatDate(request.created_at)}
                    </p>
                  </div>
                ))}

                {!approvedRequest && (
                  <form
                    onSubmit={handleVerificationSubmit}
                    className="space-y-4 rounded-xl border border-border bg-card p-5"
                  >
                    <h3 className="font-semibold">
                      Faculty verification details
                    </h3>

                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        Faculty name
                      </label>
                      <input
                        required
                        value={facultyName}
                        onChange={(event) => setFacultyName(event.target.value)}
                        className="w-full rounded-lg border border-border bg-background p-3 text-sm"
                        placeholder="Enter faculty full name"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        College email
                      </label>
                      <input
                        required
                        type="email"
                        value={facultyEmail}
                        onChange={(event) => setFacultyEmail(event.target.value)}
                        className="w-full rounded-lg border border-border bg-background p-3 text-sm"
                        placeholder="faculty@college.edu"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        Department (optional)
                      </label>
                      <input
                        value={department}
                        onChange={(event) => setDepartment(event.target.value)}
                        className="w-full rounded-lg border border-border bg-background p-3 text-sm"
                        placeholder="Enter department"
                      />
                    </div>

                    {hasPendingVerification && (
                      <p className="text-sm text-muted-foreground">
                        You already have a pending verification request.
                        Please wait for the administrator's decision.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={verificationSubmitting || hasPendingVerification}
                      className={`${buttonClass} disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      {verificationSubmitting
                        ? "Submitting..."
                        : "Submit faculty verification"}
                    </button>
                  </form>
                )}

                {approvedRequest && !verifiedFaculty && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <p className="font-medium">
                      Faculty verification approved
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      The approved faculty member is not currently available
                      in the active faculty directory. Please contact the
                      administrator.
                    </p>
                    <button
                      type="button"
                      onClick={retryVerification}
                      className={buttonClass}
                    >
                      Refresh faculty status
                    </button>
                  </div>
                )}

                {approvedRequest && verifiedFaculty && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-card p-4">
                      <p className="font-medium">
                        Faculty verification approved
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Your reviewer is {verifiedFaculty.name}.
                      </p>
                    </div>

                    <ConsentForm onSubmit={handleSubmit} />
                  </div>
                )}
              </>
            )}
          </>
        )}

        {pendingDocumentUpload && (
          <button
            type="button"
            onClick={retryDocumentUpload}
            className={buttonClass}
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
                  <PermissionItem key={permission.id} permission={permission} />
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

function StudentProposalDocuments({
  permissionId,
}: {
  permissionId: string;
}) {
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
      setError(
        err instanceof Error ? err.message : "Unable to load documents.",
      );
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
      setError(
        err instanceof Error ? err.message : "Unable to download document.",
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-border p-3">
      <p className="text-sm font-medium">My proposal documents</p>

      {loading && (
        <p className="mt-2 text-xs text-muted-foreground">
          Loading documents...
        </p>
      )}

      {error && (
        <div className="mt-2">
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
          <button
            type="button"
            onClick={loadDocuments}
            className="mt-2 text-xs underline"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && documents.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          No proposal documents uploaded.
        </p>
      )}

      {!loading && documents.length > 0 && (
        <ul className="mt-2 space-y-2">
          {documents.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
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
