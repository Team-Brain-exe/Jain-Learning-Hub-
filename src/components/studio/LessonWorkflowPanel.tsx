import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  History,
  Lock,
  Plus,
  Rocket,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  cancelLessonSchedule,
  createCourseModule,
  createModuleLesson,
  deleteCourseLesson,
  deleteCourseModule,
  fetchLessonVersions,
  formatApiError,
  isSessionExpiredError,
  publishLessonVersion,
  submitLessonForReview,
  updateCourseModule,
  updateLessonDraft,
  type BackendCourse,
  type BackendLesson,
  type LessonVersionResponse,
  type LessonVersionStatus,
} from "@/lib/api-client";
import { btn, btnGhost, btnOutline, card, Field, fmtDateTime, input } from "./ui";

export type DisplayLessonStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "PUBLISHED"
  | "REJECTED";

export function normalizeLessonStatus(
  version?: LessonVersionResponse | null,
): DisplayLessonStatus {
  if (!version) return "DRAFT";
  if (version.is_live || version.status === "PUBLISHED") return "PUBLISHED";
  if (version.status === "IN_REVIEW" || version.status === "UNDER_REVIEW") {
    return "UNDER_REVIEW";
  }
  if (version.status === "SUBMITTED") return "SUBMITTED";
  if (version.status === "CHANGES_REQUESTED") return "CHANGES_REQUESTED";
  if (version.status === "APPROVED") return "APPROVED";
  if (version.status === "REJECTED") return "REJECTED";
  return "DRAFT";
}

const STATUS_META: Record<
  DisplayLessonStatus,
  { label: string; badgeClass: string }
> = {
  DRAFT: {
    label: "DRAFT",
    badgeClass: "bg-muted text-muted-foreground",
  },
  SUBMITTED: {
    label: "SUBMITTED",
    badgeClass: "bg-secondary text-primary",
  },
  UNDER_REVIEW: {
    label: "UNDER_REVIEW",
    badgeClass: "bg-warning/15 text-warning",
  },
  CHANGES_REQUESTED: {
    label: "CHANGES_REQUESTED",
    badgeClass: "bg-warning/20 text-warning",
  },
  APPROVED: {
    label: "APPROVED (Unpublished)",
    badgeClass: "bg-success/15 text-success border border-success/30",
  },
  PUBLISHED: {
    label: "PUBLISHED (Live)",
    badgeClass: "bg-primary/15 text-primary border border-primary/30",
  },
  REJECTED: {
    label: "REJECTED",
    badgeClass: "bg-destructive/15 text-destructive",
  },
};

import { LessonVideoField } from "@/components/studio/LessonVideoField";

interface Props {
  course: BackendCourse;
  onCourseReload: () => Promise<void>;
}

export function LessonWorkflowPanel({ course, onCourseReload }: Props) {
  const [versionsByLesson, setVersionsByLesson] = useState<
    Record<string, LessonVersionResponse[]>
  >({});
  const [historyOpenFor, setHistoryOpenFor] = useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Module creation form
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [newModuleDesc, setNewModuleDesc] = useState("");

  // Per-module new lesson form state
  const [newLessonTitle, setNewLessonTitle] = useState<Record<string, string>>({});
  const [newLessonContent, setNewLessonContent] = useState<Record<string, string>>({});
  const [newLessonMinutes, setNewLessonMinutes] = useState<Record<string, number>>({});

  // Per-lesson draft edit state
  const [draftEdits, setDraftEdits] = useState<
    Record<string, { title: string; content: string; duration_minutes: number }>
  >({});

  // Schedule date/time state per versionId
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});
  const [showScheduleFor, setShowScheduleFor] = useState<Record<string, boolean>>({});

  function handleError(err: unknown, fallback: string) {
    if (isSessionExpiredError(err)) {
      setSessionExpired(true);
    }
    const msg = formatApiError(err, fallback);
    setError(msg);
    toast.error(msg);
  }

  async function refreshLessonVersions(lessonId: string) {
    setBusyKey(`versions:${lessonId}`);
    setError(null);
    try {
      const list = await fetchLessonVersions(lessonId);
      setVersionsByLesson((prev) => ({ ...prev, [lessonId]: list }));
      return list;
    } catch (err) {
      handleError(err, "Unable to load lesson version history.");
      return [];
    } finally {
      setBusyKey(null);
    }
  }

  // Statuses and draft text live on the versions, so load them up front.
  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id)).join(",");
  useEffect(() => {
    let active = true;
    for (const lessonId of lessonIds.split(",").filter(Boolean)) {
      fetchLessonVersions(lessonId)
        .then((list) => {
          if (active) setVersionsByLesson((prev) => ({ ...prev, [lessonId]: list }));
        })
        .catch((err) => {
          if (active) handleError(err, "Unable to load lesson versions.");
        });
    }
    return () => {
      active = false;
    };
  }, [lessonIds]);

  // A live version stays live while a newer draft is being written.
  function isLive(lessonId: string) {
    const versions = versionsByLesson[lessonId];
    if (!versions) return false;
    if (versions.length === 0) return course.status === "PUBLISHED";
    return versions.some((v) => v.is_live);
  }

  const [uploading, setUploading] = useState<Record<string, boolean>>({});

  // Called only with a finalized asset id, or null to remove the video.
  async function handleLessonVideo(lessonId: string, assetId: string | null) {
    const updated = await updateLessonDraft(lessonId, { media_asset_id: assetId });
    setVersionsByLesson((prev) => ({
      ...prev,
      [lessonId]: [...(prev[lessonId] ?? []).filter((v) => v.id !== updated.id), updated],
    }));
    toast.success(assetId ? "Video saved to this lesson." : "Video removed from this draft.");
    await onCourseReload();
  }

  async function handleAddModule(e: React.FormEvent) {
    e.preventDefault();
    if (!newModuleTitle.trim()) {
      toast.error("Enter a module title.");
      return;
    }
    setBusyKey("add-module");
    setError(null);
    try {
      await createCourseModule(course.id, {
        title: newModuleTitle.trim(),
        description: newModuleDesc.trim() || null,
      });
      setNewModuleTitle("");
      setNewModuleDesc("");
      toast.success("Module added.");
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to add module.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRenameModule(moduleId: string, title: string) {
    if (!title.trim()) return;
    setBusyKey(`mod:${moduleId}`);
    setError(null);
    try {
      await updateCourseModule(moduleId, { title: title.trim() });
      toast.success("Module updated.");
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to update module.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteModule(moduleId: string, title: string) {
    if (!window.confirm(`Delete module "${title}" and its unpublished lessons?`)) {
      return;
    }
    setBusyKey(`del-mod:${moduleId}`);
    setError(null);
    try {
      await deleteCourseModule(moduleId);
      toast.success("Module deleted.");
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to delete module.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateLesson(moduleId: string) {
    const title = (newLessonTitle[moduleId] || "").trim();
    if (!title) {
      toast.error("Enter a lesson title.");
      return;
    }
    setBusyKey(`add-lesson:${moduleId}`);
    setError(null);
    try {
      const createdVersion = await createModuleLesson(moduleId, {
        title,
        content: (newLessonContent[moduleId] || "").trim() || null,
        duration_minutes: Math.max(1, newLessonMinutes[moduleId] || 10),
      });
      setVersionsByLesson((prev) => ({
        ...prev,
        [createdVersion.lesson_id]: [createdVersion],
      }));
      setNewLessonTitle((prev) => ({ ...prev, [moduleId]: "" }));
      setNewLessonContent((prev) => ({ ...prev, [moduleId]: "" }));
      toast.success("Lesson saved as draft.");
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to create lesson.");
    } finally {
      setBusyKey(null);
    }
  }

  function getLessonEdit(lesson: BackendLesson, latest?: LessonVersionResponse) {
    return (
      draftEdits[lesson.id] ?? {
        title: latest?.title ?? lesson.title,
        content: latest?.content ?? lesson.content ?? "",
        duration_minutes: latest?.duration_minutes ?? lesson.duration_minutes ?? 10,
      }
    );
  }

  async function handleSaveLessonDraft(lesson: BackendLesson) {
    const latest = versionsByLesson[lesson.id]?.at(-1);
    const edit = getLessonEdit(lesson, latest);
    if (!edit.title.trim()) {
      toast.error("Lesson title is required.");
      return;
    }
    setBusyKey(`save-lesson:${lesson.id}`);
    setError(null);
    try {
      const updated = await updateLessonDraft(lesson.id, {
        title: edit.title.trim(),
        content: edit.content,
        duration_minutes: Math.max(1, edit.duration_minutes),
      });
      setVersionsByLesson((prev) => {
        const existing = prev[lesson.id] ?? [];
        const withoutSame = existing.filter((v) => v.id !== updated.id);
        return { ...prev, [lesson.id]: [...withoutSame, updated] };
      });
      toast.success(`Lesson draft saved (v${updated.version_number}).`);
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to save lesson draft.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteLesson(lessonId: string, title: string) {
    if (!window.confirm(`Delete lesson "${title}"?`)) return;
    setBusyKey(`del-lesson:${lessonId}`);
    setError(null);
    try {
      await deleteCourseLesson(lessonId);
      toast.success("Lesson deleted.");
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to delete lesson.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSubmitLesson(lessonId: string) {
    setBusyKey(`submit-lesson:${lessonId}`);
    setError(null);
    try {
      // Send what is on screen, not the last saved copy.
      const edit = draftEdits[lessonId];
      if (edit) await updateLessonDraft(lessonId, edit);
      const submitted = await submitLessonForReview(lessonId);
      setVersionsByLesson((prev) => {
        const existing = prev[lessonId] ?? [];
        const withoutSame = existing.filter((v) => v.id !== submitted.id);
        return { ...prev, [lessonId]: [...withoutSame, submitted] };
      });
      toast.success(`Lesson v${submitted.version_number} submitted for faculty review.`);
    } catch (err) {
      handleError(err, "Unable to submit lesson for review.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePublishNow(lessonId: string, versionId: string) {
    setBusyKey(`pub:${versionId}`);
    setError(null);
    try {
      const published = await publishLessonVersion(versionId);
      setVersionsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] ?? []).map((v) =>
          v.id === versionId ? published : { ...v, is_live: false },
        ),
      }));
      toast.success("Lesson published! Learners can now view it.");
      await onCourseReload();
    } catch (err) {
      handleError(err, "Unable to publish lesson.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSchedulePublish(lessonId: string, versionId: string) {
    const raw = scheduleInputs[versionId];
    if (!raw) {
      toast.error("Select a future date and time to schedule publication.");
      return;
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      toast.error("Scheduled publication date and time must be in the future.");
      return;
    }
    setBusyKey(`sched:${versionId}`);
    setError(null);
    try {
      const scheduled = await publishLessonVersion(versionId, parsed.toISOString());
      setVersionsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] ?? []).map((v) =>
          v.id === versionId ? scheduled : v,
        ),
      }));
      setShowScheduleFor((prev) => ({ ...prev, [versionId]: false }));
      toast.success(`Publication scheduled for ${fmtDateTime(scheduled.publish_at ?? undefined)}.`);
    } catch (err) {
      handleError(err, "Unable to schedule lesson publication.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCancelSchedule(lessonId: string, versionId: string) {
    setBusyKey(`cancel-sched:${versionId}`);
    setError(null);
    try {
      const updated = await cancelLessonSchedule(versionId);
      setVersionsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] ?? []).map((v) =>
          v.id === versionId ? updated : v,
        ),
      }));
      toast.success("Scheduled publication cancelled.");
    } catch (err) {
      handleError(err, "Unable to cancel schedule.");
    } finally {
      setBusyKey(null);
    }
  }

  // Group lessons across all modules into Published vs Unpublished for clear separation
  const allLessons = course.modules.flatMap((m) =>
    m.lessons.map((l) => ({ moduleTitle: m.title, lesson: l })),
  );
  const publishedLessons = allLessons.filter(({ lesson }) => isLive(lesson.id));
  const unpublishedLessons = allLessons.filter(
    ({ lesson }) => !publishedLessons.some((p) => p.lesson.id === lesson.id),
  );

  return (
    <div className="space-y-8">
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

      {/* Published vs Unpublished Overview */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-primary">
              Published Lessons ({publishedLessons.length})
            </h3>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              Live to Learners
            </span>
          </div>
          {publishedLessons.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              No lessons published yet. Approved lessons stay unpublished until you publish or schedule them.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-xs">
              {publishedLessons.map(({ moduleTitle, lesson }) => (
                <li key={lesson.id} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{lesson.title}</span>
                  <span className="shrink-0 text-muted-foreground">{moduleTitle}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={card}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">
              Unpublished Lessons ({unpublishedLessons.length})
            </h3>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
              Draft / In Review / Approved
            </span>
          </div>
          {unpublishedLessons.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              All current lessons are published. Add new lessons anytime.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-xs">
              {unpublishedLessons.map(({ moduleTitle, lesson }) => {
                const status = normalizeLessonStatus(versionsByLesson[lesson.id]?.at(-1));
                return (
                  <li key={lesson.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{lesson.title}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {moduleTitle} · {status}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Incremental Module & Lesson Builder */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Incremental Modules & Lessons</h2>
            <p className="text-xs text-muted-foreground">
              Develop lessons over multiple days or weeks, save drafts individually, submit lessons independently for faculty review, and publish or schedule approved lessons.
            </p>
          </div>
        </div>

        {course.modules.map((mod, mIndex) => (
          <div key={mod.id} className={`${card} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="text-xs font-semibold text-primary">Module {mIndex + 1}</p>
                <h3 className="text-base font-bold">{mod.title}</h3>
                {mod.description && (
                  <p className="text-xs text-muted-foreground">{mod.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={btnGhost}
                  disabled={busyKey === `mod:${mod.id}`}
                  onClick={() => {
                    const next = window.prompt("Rename module:", mod.title);
                    if (next && next.trim() !== mod.title) {
                      void handleRenameModule(mod.id, next);
                    }
                  }}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className={btnGhost}
                  disabled={busyKey === `del-mod:${mod.id}`}
                  onClick={() => void handleDeleteModule(mod.id, mod.title)}
                  aria-label={`Delete module ${mod.title}`}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </button>
              </div>
            </div>

            {/* Lessons inside module */}
            <div className="space-y-4">
              {mod.lessons.map((lesson) => {
                const versions = versionsByLesson[lesson.id];
                const latest = versions?.at(-1);
                const status = normalizeLessonStatus(latest);
                const meta = STATUS_META[status];
                const edit = getLessonEdit(lesson, latest);
                const isApproved = status === "APPROVED";
                const isPublished = status === "PUBLISHED";
                const canSubmit = status === "DRAFT" || status === "CHANGES_REQUESTED";
                const isUnderReview = status === "UNDER_REVIEW" || status === "SUBMITTED";
                const isLocked = !versions || isUnderReview;

                return (
                  <div
                    key={lesson.id}
                    className="rounded-lg border border-border bg-background p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm">{lesson.title}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {latest && (
                          <span className="text-xs text-muted-foreground">
                            v{latest.version_number}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={() => {
                            const nextOpen = !historyOpenFor[lesson.id];
                            setHistoryOpenFor((prev) => ({ ...prev, [lesson.id]: nextOpen }));
                            if (nextOpen && !versions) {
                              void refreshLessonVersions(lesson.id);
                            }
                          }}
                        >
                          <History className="h-3.5 w-3.5" />
                          {historyOpenFor[lesson.id] ? "Hide Versions" : "Version History"}
                        </button>
                        {versions && !isLive(lesson.id) && (
                          <button
                            type="button"
                            className={btnGhost}
                            disabled={busyKey === `del-lesson:${lesson.id}`}
                            onClick={() => void handleDeleteLesson(lesson.id, lesson.title)}
                            aria-label={`Delete lesson ${lesson.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Faculty feedback callout */}
                    {latest?.feedback && (
                      <div
                        className={`rounded-md border p-2.5 text-xs ${status === "CHANGES_REQUESTED" || status === "REJECTED"
                          ? "border-warning/40 bg-warning/10 text-foreground"
                          : "border-border bg-muted/50 text-foreground"
                          }`}
                      >
                        <strong>Faculty Feedback:</strong> {latest.feedback}
                      </div>
                    )}

                    {/* Draft / Revision Editor */}
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <Field label="Lesson Title">
                          <input
                            className={input}
                            disabled={isLocked}
                            value={edit.title}
                            onChange={(e) =>
                              setDraftEdits((prev) => ({
                                ...prev,
                                [lesson.id]: { ...edit, title: e.target.value },
                              }))
                            }
                          />
                        </Field>
                      </div>
                      <Field label="Minutes">
                        <input
                          type="number"
                          min={1}
                          className={input}
                          disabled={isLocked}
                          value={edit.duration_minutes}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [lesson.id]: {
                                ...edit,
                                duration_minutes: Math.max(1, Number(e.target.value) || 1),
                              },
                            }))
                          }
                        />
                      </Field>
                    </div>

                    <Field label="Lesson Content / Notes">
                      <textarea
                        rows={3}
                        className={input}
                        disabled={isLocked}
                        value={edit.content}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [lesson.id]: { ...edit, content: e.target.value },
                          }))
                        }
                      />
                    </Field>

                    <LessonVideoField
                      assetId={
                        latest ? (latest.media_asset_id ?? null) : (lesson.media_asset_id ?? null)
                      }
                      permissionId={course.permission_id}
                      courseId={course.id}
                      disabled={isLocked}
                      onChange={(assetId) => handleLessonVideo(lesson.id, assetId)}
                      onBusyChange={(busy) =>
                        setUploading((prev) => ({ ...prev, [lesson.id]: busy }))
                      }
                    />

                    {/* Lesson Action Bar */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isLocked || busyKey === `save-lesson:${lesson.id}`}
                        onClick={() => void handleSaveLessonDraft(lesson)}
                        className={btnOutline}
                      >
                        {busyKey === `save-lesson:${lesson.id}` ? "Saving…" : "Save Draft"}
                      </button>

                      <button
                        type="button"
                        disabled={!versions || !canSubmit || uploading[lesson.id] || busyKey === `submit-lesson:${lesson.id}`}
                        onClick={() => void handleSubmitLesson(lesson.id)}
                        className={btn}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {status === "CHANGES_REQUESTED"
                          ? "Revise & Resubmit"
                          : "Submit for Review"}
                      </button>

                      {/* Publishing Controls */}
                      {latest && (
                        <>
                          <button
                            type="button"
                            disabled={!isApproved || isPublished || busyKey === `pub:${latest.id}`}
                            onClick={() => void handlePublishNow(lesson.id, latest.id)}
                            className={btnOutline}
                            title={
                              !isApproved
                                ? "Only faculty-approved lessons can be published"
                                : "Publish this approved lesson immediately"
                            }
                          >
                            {isApproved ? (
                              <Rocket className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            Publish Now
                          </button>

                          <button
                            type="button"
                            disabled={!isApproved || isPublished}
                            onClick={() =>
                              setShowScheduleFor((prev) => ({
                                ...prev,
                                [latest.id]: !prev[latest.id],
                              }))
                            }
                            className={btnOutline}
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            Schedule Publication
                          </button>
                        </>
                      )}
                    </div>

                    {/* Unapproved publish guard explanation */}
                    {!isApproved && !isPublished && (
                      <p className="text-[11px] text-muted-foreground">
                        Publishing is locked until faculty approves this lesson.
                      </p>
                    )}

                    {/* Scheduled publication banner */}
                    {latest?.publish_at && !isPublished && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 p-2.5 text-xs">
                        <div className="flex items-center gap-1.5 text-primary">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            Scheduled to publish on{" "}
                            <strong>{fmtDateTime(latest.publish_at)}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === `cancel-sched:${latest.id}`}
                          onClick={() => void handleCancelSchedule(lesson.id, latest.id)}
                          className="inline-flex items-center gap-1 font-semibold text-destructive hover:underline"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel Schedule
                        </button>
                      </div>
                    )}

                    {/* Schedule Date/Time Picker */}
                    {latest && showScheduleFor[latest.id] && isApproved && !isPublished && (
                      <div className="flex flex-wrap items-end gap-3 rounded-md border border-border bg-card p-3">
                        <Field label="Publish Date & Time">
                          <input
                            type="datetime-local"
                            className={input}
                            value={scheduleInputs[latest.id] ?? ""}
                            onChange={(e) =>
                              setScheduleInputs((prev) => ({
                                ...prev,
                                [latest.id]: e.target.value,
                              }))
                            }
                          />
                        </Field>
                        <button
                          type="button"
                          disabled={busyKey === `sched:${latest.id}`}
                          onClick={() => void handleSchedulePublish(lesson.id, latest.id)}
                          className={btn}
                        >
                          Confirm Schedule
                        </button>
                      </div>
                    )}

                    {/* Version History */}
                    {historyOpenFor[lesson.id] && (
                      <div className="rounded-md border border-border bg-card p-3 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">Lesson Version History</span>
                          <button
                            type="button"
                            onClick={() => void refreshLessonVersions(lesson.id)}
                            className="text-primary hover:underline"
                          >
                            Refresh
                          </button>
                        </div>
                        {!versions || versions.length === 0 ? (
                          <p className="text-muted-foreground">No saved versions found yet.</p>
                        ) : (
                          <ul className="divide-y divide-border">
                            {versions.map((ver) => {
                              const vStatus = normalizeLessonStatus(ver);
                              return (
                                <li
                                  key={ver.id}
                                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                                >
                                  <div>
                                    <span className="font-semibold">v{ver.version_number}</span> ·{" "}
                                    <span>{ver.title}</span>
                                    {ver.feedback && (
                                      <p className="text-muted-foreground">
                                        Feedback: {ver.feedback}
                                      </p>
                                    )}
                                    {ver.publish_at && !ver.is_live && (
                                      <p className="text-primary">
                                        Scheduled: {fmtDateTime(ver.publish_at)}
                                      </p>
                                    )}
                                    {ver.published_at && ver.is_live && (
                                      <p className="text-success">
                                        Published: {fmtDateTime(ver.published_at)}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_META[vStatus].badgeClass}`}
                                  >
                                    {STATUS_META[vStatus].label}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add Lesson inside Module */}
            <div className="rounded-lg border border-dashed border-border bg-background/50 p-4 space-y-3">
              <p className="text-xs font-semibold text-foreground">
                Add New Lesson to "{mod.title}"
              </p>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-3">
                  <input
                    className={input}
                    placeholder="New lesson title"
                    value={newLessonTitle[mod.id] ?? ""}
                    onChange={(e) =>
                      setNewLessonTitle((prev) => ({ ...prev, [mod.id]: e.target.value }))
                    }
                  />
                </div>
                <input
                  type="number"
                  min={1}
                  className={input}
                  placeholder="Minutes"
                  value={newLessonMinutes[mod.id] ?? 10}
                  onChange={(e) =>
                    setNewLessonMinutes((prev) => ({
                      ...prev,
                      [mod.id]: Math.max(1, Number(e.target.value) || 10),
                    }))
                  }
                />
              </div>
              <textarea
                rows={2}
                className={input}
                placeholder="Initial lesson content or notes (optional for draft)"
                value={newLessonContent[mod.id] ?? ""}
                onChange={(e) =>
                  setNewLessonContent((prev) => ({ ...prev, [mod.id]: e.target.value }))
                }
              />
              <button
                type="button"
                disabled={busyKey === `add-lesson:${mod.id}`}
                onClick={() => void handleCreateLesson(mod.id)}
                className={btnOutline}
              >
                <Plus className="h-4 w-4" />
                {busyKey === `add-lesson:${mod.id}` ? "Saving…" : "Add Lesson Draft"}
              </button>
            </div>
          </div>
        ))}

        {/* Add New Module */}
        <form onSubmit={(e) => void handleAddModule(e)} className={`${card} space-y-3`}>
          <h3 className="text-sm font-bold">Add New Module</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Module Title">
              <input
                className={input}
                placeholder="e.g., Module 1: Foundations"
                value={newModuleTitle}
                onChange={(e) => setNewModuleTitle(e.target.value)}
              />
            </Field>
            <Field label="Module Description (Optional)">
              <input
                className={input}
                placeholder="Short summary of this module"
                value={newModuleDesc}
                onChange={(e) => setNewModuleDesc(e.target.value)}
              />
            </Field>
          </div>
          <button type="submit" disabled={busyKey === "add-module"} className={btnOutline}>
            <Plus className="h-4 w-4" />
            {busyKey === "add-module" ? "Adding…" : "Add Module"}
          </button>
        </form>
      </section>
    </div>
  );
}
