
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import {
  createDraft,
  deleteDraft,
  usePlatform,
  type Status,
} from "@/data/platform";

import { useAuth } from "@/hooks/use-auth";
import { useMyUploadPermissions } from "@/hooks/use-my-upload-permissions";

import {
  createBackendCourse,
  fetchMyCreatedCourses,
  publishBackendCourse,
  type BackendCourse,
} from "@/lib/api-client";

import {
  btn,
  btnGhost,
  btnOutline,
  Empty,
  fmtDate,
  PageHeader,
  RequireCreatorAccess,
  StatusBadge,
  input,
  Field,
} from "@/components/studio/ui";

export const Route = createFileRoute("/creator/")({
  head: () => ({
    meta: [
      { title: "Creator Studio — JAIN FET Learning Hub" },
      {
        name: "description",
        content: "Create, submit and track your courses.",
      },
    ],
  }),
  component: () => (
    <RequireCreatorAccess>
      <Studio />
    </RequireCreatorAccess>
  ),
});

const groups: { title: string; statuses: Status[] }[] = [
  { title: "Drafts", statuses: ["draft"] },
  {
    title: "Needs your attention",
    statuses: ["changes_requested", "rejected"],
  },
  {
    title: "In review",
    statuses: ["submitted", "under_review", "approved"],
  },
  { title: "Live", statuses: ["published", "archived"] },
];

function Studio() {
  const { role, token } = useAuth();

  if (token) {
    return <BackendStudio />;
  }

  return <DemoStudio />;
}

/* ---------------------------------------------------------
   EXISTING DEMO CREATOR WORKFLOW
   Kept separate so it continues using the local demo store.
--------------------------------------------------------- */

function DemoStudio() {
  const { user } = useAuth();
  const subs = usePlatform().submissions.filter(
    (s) => s.ownerId === user?.id,
  );

  const navigate = useNavigate();

  const create = () => {
    if (!user) return;

    const id = createDraft(user);

    navigate({
      to: "/creator/$id",
      params: { id },
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Creator Studio"
        title={`Hello, ${user?.name.split(" ")[0] ?? "Creator"}`}
        subtitle="Build a course, run the automated check, submit it for faculty review and track the decision."
        actions={
          <button className={btn} onClick={create}>
            <Plus className="h-4 w-4" />
            New course
          </button>
        }
      />

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        {!subs.length && (
          <Empty
            title="No courses yet"
            body="Start with a draft — it autosaves as you type."
          >
            <button className={btn} onClick={create}>
              Create your first course
            </button>
          </Empty>
        )}

        {groups.map((group) => {
          const rows = subs.filter((submission) =>
            group.statuses.includes(submission.status),
          );

          if (!rows.length) return null;

          return (
            <section key={group.title}>
              <h2 className="text-lg font-bold">{group.title}</h2>

              <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
                {rows.map((submission) => (
                  <li
                    key={submission.id}
                    className="flex flex-wrap items-center gap-3 px-5 py-4"
                  >
                    <div className="min-w-56 flex-1">
                      <p className="font-semibold">{submission.title}</p>

                      <p className="text-xs text-muted-foreground">
                        {submission.category} · {submission.modules.length}{" "}
                        modules · updated {fmtDate(submission.updatedAt)}
                        {submission.version
                          ? ` · v${submission.version}`
                          : ""}
                      </p>
                    </div>

                    <StatusBadge status={submission.status} />

                    <Link
                      to="/creator/$id"
                      params={{ id: submission.id }}
                      className={btnOutline}
                    >
                      {submission.status === "draft" ||
                      submission.status === "changes_requested"
                        ? "Edit"
                        : "Open"}
                    </Link>

                    {submission.status === "published" &&
                      submission.slug && (
                        <Link
                          to="/courses/$slug"
                          params={{ slug: submission.slug }}
                          className={btnGhost}
                        >
                          View live
                        </Link>
                      )}

                    {submission.status === "draft" && (
                      <button
                        className={btnGhost}
                        onClick={() => {
                          if (
                            user &&
                            confirm("Delete this draft?")
                          ) {
                            deleteDraft(submission.id, user);
                            toast.success("Draft deleted");
                          }
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   REGISTERED STUDENT WORKFLOW
   Uses the backend courses and approved upload permissions.
--------------------------------------------------------- */

function BackendStudio() {
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const {
    items: permissions,
    loading: permissionsLoading,
    error: permissionsError,
    retry: retryPermissions,
  } = useMyUploadPermissions(Boolean(token));

  const [courses, setCourses] = useState<BackendCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [permissionId, setPermissionId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("academic");
  const [level, setLevel] = useState("beginner");

  const approvedPermissions = permissions.filter(
    (permission) => permission.status === "approved",
  );

  useEffect(() => {
    if (
      !permissionId &&
      approvedPermissions.length > 0
    ) {
      setPermissionId(approvedPermissions[0]!.id);
    }
  }, [permissionId, approvedPermissions]);

  async function loadCourses() {
    setLoading(true);
    setError(null);

    try {
      const result = await fetchMyCreatedCourses();
      setCourses(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your courses.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCourses();
  }, []);

  async function createCourse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!permissionId) {
      toast.error("Select an approved upload permission.");
      return;
    }

    if (!title.trim()) {
      toast.error("Enter a course title.");
      return;
    }

    setCreating(true);

    try {
      const created = await createBackendCourse({
        permission_id: permissionId,
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        level,
        modules: [],
      });

      toast.success("Course draft created successfully.");

      setShowCreateForm(false);
      setTitle("");
      setDescription("");

      navigate({
        to: "/creator/$id",
        params: { id: created.id },
      });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Unable to create the course.",
      );
    } finally {
      setCreating(false);
    }
  }

  function statusText(status: string) {
    const labels: Record<string, string> = {
      DRAFT: "Draft",
      SUBMITTED: "Submitted",
      AI_PROCESSING: "AI processing",
      FACULTY_REVIEW: "Faculty review",
      APPROVED: "Approved — ready to publish",
      REVISION_REQUESTED: "Revision requested",
      REJECTED: "Rejected",
      PUBLISHED: "Published",
    };

    return labels[status] ?? status.replaceAll("_", " ");
  }

  function statusClass(status: string) {
    if (status === "PUBLISHED" || status === "APPROVED") {
      return "border-success/30 bg-success/10 text-success";
    }

    if (
      status === "REVISION_REQUESTED" ||
      status === "REJECTED"
    ) {
      return "border-destructive/30 bg-destructive/10 text-destructive";
    }

    if (
      status === "FACULTY_REVIEW" ||
      status === "AI_PROCESSING" ||
      status === "SUBMITTED"
    ) {
      return "border-primary/30 bg-primary/10 text-primary";
    }

    return "border-border bg-secondary text-secondary-foreground";
  }

  async function publishCourse(courseId: string) {
    if (publishingId) return;

    const confirmed = window.confirm(
      "Publish this faculty-approved course? It will become visible in the course catalog.",
    );
    if (!confirmed) return;

    setPublishingId(courseId);

    try {
      const published = await publishBackendCourse(courseId);
      setCourses((current) =>
        current.map((course) =>
          course.id === courseId ? published : course,
        ),
      );
      toast.success("Course published successfully.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to publish the course.",
      );
    } finally {
      setPublishingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Creator Studio"
        title={`Hello, ${user?.name.split(" ")[0] ?? "Creator"}`}
        subtitle="Create courses, review faculty feedback and track your submissions."
        actions={
          <button
            className={btn}
            onClick={() => setShowCreateForm((current) => !current)}
            disabled={approvedPermissions.length === 0}
          >
            <Plus className="h-4 w-4" />
            New course
          </button>
        }
      />

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        {permissionsLoading && (
          <p className="text-sm text-muted-foreground">
            Checking your upload permissions...
          </p>
        )}

        {permissionsError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-4"
          >
            <p className="text-sm text-destructive">
              Could not load upload permissions: {permissionsError}
            </p>

            <button
              className={`${btnOutline} mt-3`}
              onClick={retryPermissions}
            >
              Retry permissions
            </button>
          </div>
        )}

        {!permissionsLoading &&
          !permissionsError &&
          approvedPermissions.length === 0 && (
            <div className="rounded-lg border border-warning/30 bg-warning/5 p-4">
              <h2 className="font-semibold">
                Approved upload permission required
              </h2>

              <p className="mt-1 text-sm text-muted-foreground">
                You need an approved faculty upload permission before
                creating a course.
              </p>

              <Link
                to="/my-permissions"
                className={`${btnOutline} mt-3`}
              >
                View my permissions
              </Link>
            </div>
          )}

        {showCreateForm && (
          <form
            onSubmit={createCourse}
            className="space-y-5 rounded-xl border border-border bg-card p-5"
          >
            <div>
              <h2 className="text-lg font-bold">
                Create a course draft
              </h2>

              <p className="mt-1 text-sm text-muted-foreground">
                Your draft will be saved to your account.
              </p>
            </div>

            <Field label="Course title">
              <input
                className={input}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={90}
                required
                placeholder="Enter your course title"
              />
            </Field>

            <Field label="Description">
              <textarea
                className={input}
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe what learners will study."
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <input
                  className={input}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  required
                />
              </Field>

              <Field label="Level">
                <select
                  className={input}
                  value={level}
                  onChange={(event) => setLevel(event.target.value)}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </Field>
            </div>

            <Field label="Approved upload permission">
              <select
                className={input}
                value={permissionId}
                onChange={(event) => setPermissionId(event.target.value)}
                required
              >
                {approvedPermissions.map((permission) => (
                  <option key={permission.id} value={permission.id}>
                    {permission.title}
                    {permission.facultyName
                      ? ` — ${permission.facultyName}`
                      : ""}
                  </option>
                ))}
              </select>
            </Field>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                className={btn}
                disabled={creating || !permissionId}
              >
                {creating ? "Creating..." : "Create draft"}
              </button>

              <button
                type="button"
                className={btnOutline}
                onClick={() => setShowCreateForm(false)}
                disabled={creating}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">My courses</h2>

          <button
            type="button"
            className={btnOutline}
            onClick={() => void loadCourses()}
            disabled={loading}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>

        {loading && (
          <p className="text-sm text-muted-foreground">
            Loading your courses...
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-4"
          >
            <p className="text-sm text-destructive">{error}</p>

            <button
              className={`${btnOutline} mt-3`}
              onClick={() => void loadCourses()}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && courses.length === 0 && (
          <Empty
            title="No courses yet"
            body="Create your first course draft using an approved upload permission."
          >
            {approvedPermissions.length > 0 && (
              <button
                className={btn}
                onClick={() => setShowCreateForm(true)}
              >
                <Plus className="h-4 w-4" />
                Create your first course
              </button>
            )}
          </Empty>
        )}

        {!loading && !error && courses.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {courses.map((course) => (
              <li
                key={course.id}
                className="flex flex-wrap items-center gap-3 px-5 py-4"
              >
                <div className="min-w-56 flex-1">
                  <p className="font-semibold">
                    {course.title || "Untitled course"}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {course.category} · {course.modules.length} modules ·
                    updated {fmtDate(course.updated_at)}
                  </p>

                  {course.review_remarks && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Faculty feedback: {course.review_remarks}
                    </p>
                  )}
                </div>

                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusClass(course.status)}`}
                >
                  {statusText(course.status)}
                </span>

                {course.status === "APPROVED" && (
                  <button
                    type="button"
                    className={btn}
                    onClick={() => void publishCourse(course.id)}
                    disabled={publishingId !== null}
                  >
                    {publishingId === course.id ? "Publishing..." : "Publish course"}
                  </button>
                )}

                <Link
                  to="/creator/$id"
                  params={{ id: course.id }}
                  className={btnOutline}
                >
                  {course.status === "DRAFT" ||
                  course.status === "REVISION_REQUESTED" ||
                  course.status === "REJECTED"
                    ? "Edit"
                    : "Open"}
                </Link>

                {course.status === "PUBLISHED" && course.slug && (
                  <Link
                    to="/courses/$slug"
                    params={{ slug: course.slug }}
                    className={btnGhost}
                  >
                    View live
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
