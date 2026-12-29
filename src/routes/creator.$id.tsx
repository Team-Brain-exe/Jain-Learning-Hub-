
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Plus,
  Trash2,
  Send,
  Mail,
  UserRound,
  RefreshCw,
  Save,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

import {
  canEdit,
  setAiReport,
  statusLabel,
  toCourse,
  usePlatform,
  validateForSubmit,
} from "@/data/platform";

import { runAiCheck } from "@/lib/ai-check";
import { useAuth } from "@/hooks/use-auth";
import { AiReportView } from "@/components/studio/AiReportView";
import { LessonVideoField } from "@/components/studio/LessonVideoField";
import { LessonWorkflowPanel } from "@/components/studio/LessonWorkflowPanel";

import {
  CurriculumTab,
  DetailsTab,
  QuizTab,
} from "@/components/studio/Builder";

import {
  btn,
  btnOutline,
  btnGhost,
  card,
  input,
  Empty,
  fmtDateTime,
  RequireCreatorAccess,
  StatusBadge,
} from "@/components/studio/ui";

import {
  fetchCourseById,
  fetchCourseQuiz,
  updateBackendCourse,
  submitCourseForReview,
  resubmitBackendCourse,
  saveBackendCourseQuiz,
  type BackendCourse,
  type BackendModuleUpdate,
  type BackendQuizManageRequest,
} from "@/lib/api-client";

export const Route = createFileRoute("/creator/$id")({
  head: () => ({
    meta: [
      { title: "Course builder — JAIN FET Learning Hub" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireCreatorAccess>
      <Builder />
    </RequireCreatorAccess>
  ),
});

const tabs = [
  "Details",
  "Curriculum",
  "Assessment",
  "Preview",
  "AI check & review",
] as const;

type Tab = (typeof tabs)[number];

const backendTabs = [
  "Details",
  "Curriculum",
  "Lessons & Publishing",
  "Assessment",
  "Preview",
  "AI check & review",
] as const;

type BackendTab = (typeof backendTabs)[number];

function Builder() {
  const { id } = Route.useParams();
  const { user, role, token } = useAuth();

  if (role === "learner" && token) {
    return <BackendCourseBuilder courseId={id} />;
  }

  return <DemoCourseBuilder courseId={id} />;
}

/* -------------------------------------------------------------------------- */
/*                         EXISTING DEMO COURSE EDITOR                        */
/* -------------------------------------------------------------------------- */

function DemoCourseBuilder({ courseId }: { courseId: string }) {
  const { user } = useAuth();
  const state = usePlatform();

  const sub = state.submissions.find(
    (s) => s.id === courseId && s.ownerId === user?.id,
  );

  const [tab, setTab] = useState<Tab>("Details");
  const [errors, setErrors] = useState<string[]>([]);
  const [facultyName, setFacultyName] = useState("");
  const [facultyEmail, setFacultyEmail] = useState("");
  const [facultyMessage, setFacultyMessage] = useState("");

  if (!sub) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty title="Course not found">
          <Link to="/creator" className={btn}>
            Back to Studio
          </Link>
        </Empty>
      </div>
    );
  }

  const editable = canEdit(sub);
  const issues = validateForSubmit(sub, state.policy);
  const course = toCourse(sub);
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const facultyDetailsValid =
    facultyName.trim().length > 0 &&
    emailPattern.test(facultyEmail.trim());

  const submit = () => {
    if (!editable) return;

    const validationErrors = validateForSubmit(
      sub,
      state.policy,
    );

    const name = facultyName.trim();
    const email = facultyEmail.trim().toLowerCase();

    if (!name) {
      validationErrors.push(
        "Enter the faculty reviewer's name.",
      );
    }

    if (!email) {
      validationErrors.push(
        "Enter the faculty reviewer's email address.",
      );
    } else if (!emailPattern.test(email)) {
      validationErrors.push(
        "Enter a valid faculty email address.",
      );
    }

    if (
      user?.email &&
      email === user.email.trim().toLowerCase()
    ) {
      validationErrors.push(
        "You cannot select yourself as the reviewer.",
      );
    }

    setErrors(validationErrors);

    if (validationErrors.length > 0) {
      toast.error("Please complete the required fields.");
      return;
    }

    toast.info("Faculty details validated", {
      description:
        "The demo course uses the local submission workflow.",
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to="/creator"
        className="inline-flex min-h-10 items-center text-sm font-semibold text-primary"
      >
        ← Creator Studio
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">
          {sub.title || "Untitled course"}
        </h1>

        <StatusBadge status={sub.status} />

        <span className="text-xs text-muted-foreground">
          {editable
            ? `Autosaved ${fmtDateTime(sub.updatedAt)}`
            : "Read-only while in review"}
        </span>
      </div>

      {sub.status === "changes_requested" && (
        <div className="mt-4 rounded-lg border border-warning bg-warning/10 p-4 text-sm">
          <p className="font-semibold">
            Reviewer asked for changes
          </p>
          <p className="mt-1">
            {
              [...sub.feedback]
                .reverse()
                .find((f) => f.kind === "changes")?.text
            }
          </p>
        </div>
      )}

      {sub.status === "rejected" && (
        <div className="mt-4 rounded-lg border border-destructive bg-destructive/10 p-4 text-sm">
          <p className="font-semibold">Course rejected</p>
          <p className="mt-1">
            {
              [...sub.feedback]
                .reverse()
                .find((f) => f.kind === "reject")?.text
            }
          </p>
        </div>
      )}

      <div
        role="tablist"
        className="mt-6 flex gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === t
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <fieldset
        disabled={!editable}
        className="mt-6 min-w-0"
      >
        {tab === "Details" && <DetailsTab sub={sub} />}

        {tab === "Curriculum" && (
          <CurriculumTab sub={sub} />
        )}

        {tab === "Assessment" && (
          <QuizTab
            sub={sub}
            defaultPass={state.policy.defaultPassMark}
          />
        )}
      </fieldset>

      {tab === "Preview" && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            This is how learners will see your course once it is approved and published.
          </p>

          <div className={card}>
            <h2 className="text-2xl font-bold">
              {course.title}
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              {course.category} · {course.level} ·{" "}
              {course.weeks} weeks · by {course.instructor.name}
            </p>

            <p className="mt-4">
              {course.overview || "No description yet."}
            </p>

            <h3 className="mt-6 font-semibold">
              What you'll learn
            </h3>

            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {course.outcomes.map((o) => (
                <li key={o} className="flex gap-2 text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  {o}
                </li>
              ))}
            </ul>

            <h3 className="mt-6 font-semibold">
              Curriculum
            </h3>

            {course.modules.map((m, i) => (
              <div
                key={i}
                className="mt-3 rounded-lg border border-border"
              >
                <p className="bg-secondary px-4 py-2 text-sm font-semibold">
                  {m.title}
                </p>

                <ul className="divide-y divide-border text-sm">
                  {m.lessons.map((l, j) => (
                    <li
                      key={j}
                      className="flex justify-between px-4 py-2"
                    >
                      <span>{l.title}</span>
                      <span className="text-muted-foreground">
                        {l.minutes} min
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "AI check & review" && (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">
                AI-assisted check
              </h2>

              <button
                type="button"
                className={btnOutline}
                disabled={!editable}
                onClick={() => {
                  setAiReport(sub.id, runAiCheck(sub));
                  toast.success("Check complete");
                }}
              >
                <Bot className="h-4 w-4" />
                {sub.aiReport ? "Re-run check" : "Run check"}
              </button>
            </div>

            <AiReportView sub={sub} />
          </div>

          <aside className="space-y-4">
            <div className={card}>
              <div className="flex items-center gap-2">
                <UserRound className="h-5 w-5 text-primary" />
                <h3 className="font-bold">
                  Select Faculty Reviewer
                </h3>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Choose the faculty member you would like to review and approve your course.
              </p>

              <fieldset
                disabled={!editable}
                className="mt-4 space-y-4"
              >
                <div>
                  <label
                    htmlFor="demo-faculty-name"
                    className="mb-1.5 block text-sm font-semibold"
                  >
                    Faculty Name *
                  </label>

                  <input
                    id="demo-faculty-name"
                    type="text"
                    value={facultyName}
                    onChange={(e) => setFacultyName(e.target.value)}
                    placeholder="Enter faculty name"
                    className={input}
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="demo-faculty-email"
                    className="mb-1.5 block text-sm font-semibold"
                  >
                    Faculty Email Address *
                  </label>

                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />

                    <input
                      id="demo-faculty-email"
                      type="email"
                      value={facultyEmail}
                      onChange={(e) => setFacultyEmail(e.target.value)}
                      placeholder="Enter official faculty email"
                      className={`${input} pl-9`}
                      required
                    />
                  </div>

                  {facultyEmail.trim() &&
                    !emailPattern.test(facultyEmail.trim()) && (
                      <p className="mt-1 text-xs text-destructive">
                        Please enter a valid email address.
                      </p>
                    )}
                </div>

                <div>
                  <label
                    htmlFor="demo-faculty-message"
                    className="mb-1.5 block text-sm font-semibold"
                  >
                    Message to Faculty (Optional)
                  </label>

                  <textarea
                    id="demo-faculty-message"
                    value={facultyMessage}
                    onChange={(e) => setFacultyMessage(e.target.value)}
                    rows={4}
                    className={input}
                    placeholder="Add a message for your reviewer..."
                  />
                </div>
              </fieldset>

              {facultyDetailsValid && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-success/20 bg-success/5 p-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <div>
                    <p className="text-sm font-semibold text-success">
                      Reviewer details entered
                    </p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      {facultyName.trim()}
                      <br />
                      {facultyEmail.trim()}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className={card}>
              <h3 className="font-bold">
                Submission checklist
              </h3>

              {issues.length > 0 ? (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 flex items-center gap-2 text-sm text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  Required course details are complete.
                </p>
              )}

              {errors.length > 0 && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 p-3"
                >
                  <p className="text-xs font-semibold text-destructive">
                    Please fix the following:
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-destructive">
                    {errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                className={`${btn} mt-4 w-full`}
                disabled={!editable}
                onClick={submit}
              >
                <Send className="h-4 w-4" />
                {sub.status === "changes_requested"
                  ? "Resubmit for Faculty Review"
                  : "Submit for Faculty Review"}
              </button>

              {!editable && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Status: {statusLabel[sub.status]}.
                </p>
              )}
            </div>

            <div className={card}>
              <h3 className="font-bold">History</h3>

              <ol className="mt-3 space-y-3 text-sm">
                {[...sub.feedback].reverse().map((f) => (
                  <li key={f.id}>
                    <p className="text-xs text-muted-foreground">
                      {fmtDateTime(f.at)} · {f.by}
                    </p>
                    <p>{f.text}</p>
                  </li>
                ))}

                {!sub.feedback.length && (
                  <li className="text-muted-foreground">
                    No activity yet.
                  </li>
                )}
              </ol>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                        BACKEND COURSE EDITOR TYPES                         */
/* -------------------------------------------------------------------------- */

interface EditableLesson {
  title: string;
  content: string;
  duration_minutes: number;
  order_index: number;
  media_asset_id: string;
  /** Stays with the lesson when others are added or removed. */
  key: string;
}

interface EditableModule {
  title: string;
  description: string;
  order_index: number;
  lessons: EditableLesson[];
}

interface QuizQuestionDraft {
  question_text: string;
  options: string[];
  correct_option_index: number;
}

const editableBackendStatuses = [
  "DRAFT",
  "REVISION_REQUESTED",
  "REJECTED",
];

function backendStatusLabel(status: string) {
  const labels: Record<string, string> = {
    DRAFT: "Draft",
    SUBMITTED: "Submitted",
    AI_PROCESSING: "AI processing",
    FACULTY_REVIEW: "Faculty review",
    REVISION_REQUESTED: "Revision requested",
    REJECTED: "Rejected",
    PUBLISHED: "Published",
  };

  return labels[status] ?? status.replaceAll("_", " ");
}

function backendStatusColor(status: string) {
  if (status === "PUBLISHED") {
    return "bg-success/10 text-success";
  }

  if (status === "REJECTED") {
    return "bg-destructive/10 text-destructive";
  }

  if (status === "REVISION_REQUESTED") {
    return "bg-warning/10 text-warning";
  }

  return "bg-secondary text-secondary-foreground";
}

function mapBackendModules(
  course: BackendCourse,
): EditableModule[] {
  return [...course.modules]
    .sort((a, b) => a.order_index - b.order_index)
    .map((module) => ({
      title: module.title,
      description: module.description ?? "",
      order_index: module.order_index,
      lessons: [...module.lessons]
        .sort((a, b) => a.order_index - b.order_index)
        .map((lesson) => ({
          title: lesson.title,
          content: lesson.content ?? "",
          duration_minutes: lesson.duration_minutes,
          order_index: lesson.order_index,
          media_asset_id: lesson.media_asset_id ?? "",
        key: lesson.id,
        })),
    }));
}

/* -------------------------------------------------------------------------- */
/*                           BACKEND COURSE EDITOR                            */
/* -------------------------------------------------------------------------- */

function BackendCourseBuilder({
  courseId,
}: {
  courseId: string;
}) {
  const [course, setCourse] = useState<BackendCourse | null>(null);
  const [tab, setTab] = useState<BackendTab>("Details");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("academic");
  const [level, setLevel] = useState("beginner");
  const [modules, setModules] = useState<EditableModule[]>([]);

  const [facultyName, setFacultyName] = useState("");
  const [facultyEmail, setFacultyEmail] = useState("");
  const [studentMessage, setStudentMessage] = useState("");

  const [quizTitle, setQuizTitle] = useState("Course Assessment");
  const [passingScore, setPassingScore] = useState(70);
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([
    {
      question_text: "",
      options: ["", ""],
      correct_option_index: 0,
    },
  ]);

  const [existingQuiz, setExistingQuiz] = useState<{
    title: string;
    questionCount: number;
  } | null>(null);

  const [quizSaving, setQuizSaving] = useState(false);

  const editable =
    course !== null &&
    editableBackendStatuses.includes(course.status);

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function loadCourse() {
    setLoading(true);
    setError(null);

    try {
      const loadedCourse = await fetchCourseById(courseId);

      setCourse(loadedCourse);
      setTitle(loadedCourse.title);
      setDescription(loadedCourse.description ?? "");
      setCategory(loadedCourse.category);
      setLevel(loadedCourse.level);
      setModules(mapBackendModules(loadedCourse));

      try {
        const quiz = await fetchCourseQuiz(courseId);

        setExistingQuiz({
          title: quiz.title,
          questionCount: quiz.questions.length,
        });
        setQuizTitle(quiz.title);
        setPassingScore(quiz.passing_score_percentage);
      } catch {
        setExistingQuiz(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load this course.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Refresh after lesson changes without unmounting the panel or losing edits.
  async function reloadLessons() {
    try {
      const fresh = await fetchCourseById(courseId);
      setCourse(fresh);
      setModules(mapBackendModules(fresh));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to refresh lessons.");
    }
  }

  useEffect(() => {
    void loadCourse();
    // Load only when the selected course changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  function updateModule(
    moduleIndex: number,
    changes: Partial<EditableModule>,
  ) {
    setModules((current) =>
      current.map((module, index) =>
        index === moduleIndex
          ? { ...module, ...changes }
          : module,
      ),
    );
  }

  function updateLesson(
    moduleIndex: number,
    lessonIndex: number,
    changes: Partial<EditableLesson>,
  ) {
    setModules((current) =>
      current.map((module, index) => {
        if (index !== moduleIndex) return module;

        return {
          ...module,
          lessons: module.lessons.map((lesson, lessonPosition) =>
            lessonPosition === lessonIndex
              ? { ...lesson, ...changes }
              : lesson,
          ),
        };
      }),
    );
  }

  function addModule() {
    setModules((current) => [
      ...current,
      {
        title: "",
        description: "",
        order_index: current.length,
        lessons: [],
      },
    ]);
  }

  function removeModule(moduleIndex: number) {
    setModules((current) =>
      current
        .filter((_, index) => index !== moduleIndex)
        .map((module, index) => ({
          ...module,
          order_index: index,
        })),
    );
  }

  function addLesson(moduleIndex: number) {
    setModules((current) =>
      current.map((module, index) =>
        index === moduleIndex
          ? {
            ...module,
            lessons: [
              ...module.lessons,
              {
                title: "",
                content: "",
                duration_minutes: 10,
                order_index: module.lessons.length,
                media_asset_id: "",
                key: crypto.randomUUID(),
              },
            ],
          }
          : module,
      ),
    );
  }

  function removeLesson(
    moduleIndex: number,
    lessonIndex: number,
  ) {
    setModules((current) =>
      current.map((module, index) => {
        if (index !== moduleIndex) return module;

        return {
          ...module,
          lessons: module.lessons
            .filter((_, lessonPosition) => lessonPosition !== lessonIndex)
            .map((lesson, lessonPosition) => ({
              ...lesson,
              order_index: lessonPosition,
            })),
        };
      }),
    );
  }

  function setLessonVideo(key: string, assetId: string) {
    setModules((current) =>
      current.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) =>
          lesson.key === key ? { ...lesson, media_asset_id: assetId } : lesson,
        ),
      })),
    );
  }

  function validateCourse() {
    const problems: string[] = [];

    if (!title.trim()) {
      problems.push("Enter a course title.");
    }

    if (!category.trim()) {
      problems.push("Enter a course category.");
    }

    if (!level.trim()) {
      problems.push("Enter a course level.");
    }

    // Versioned lessons are edited in the Lessons & Publishing tab.
    (course?.has_versioned_lessons ? [] : modules).forEach((module, moduleIndex) => {
      if (!module.title.trim()) {
        problems.push(`Enter a title for module ${moduleIndex + 1}.`);
      }

      module.lessons.forEach((lesson, lessonIndex) => {
        if (!lesson.title.trim()) {
          problems.push(
            `Enter a title for lesson ${lessonIndex + 1} in module ${moduleIndex + 1}.`,
          );
        }

        if (
          !Number.isFinite(lesson.duration_minutes) ||
          lesson.duration_minutes < 1
        ) {
          problems.push(
            `Enter a valid duration for lesson ${lessonIndex + 1} in module ${moduleIndex + 1}.`,
          );
        }
      });
    });

    return problems;
  }

  async function saveCourse(): Promise<boolean> {
    if (!course || !editable) return false;

    if (uploads > 0) {
      toast.error("Wait for the video upload to finish.");
      return false;
    }

    const problems = validateCourse();

    if (problems.length > 0) {
      toast.error(problems[0]);
      return false;
    }

    const payloadModules: BackendModuleUpdate[] = modules.map(
      (module, moduleIndex) => ({
        title: module.title.trim(),
        description: module.description.trim() || null,
        order_index: moduleIndex,
        lessons: module.lessons.map((lesson, lessonIndex) => ({
          title: lesson.title.trim(),
          content: lesson.content,
          duration_minutes: Math.max(
            1,
            Math.round(lesson.duration_minutes),
          ),
          order_index: lessonIndex,
          media_asset_id: lesson.media_asset_id.trim() || null,
        })),
      }),
    );

    setSaving(true);

    try {
      const updated = await updateBackendCourse(course.id, {
        title: title.trim(),
        description,
        category,
        level,
        ...(course.has_versioned_lessons ? {} : { modules: payloadModules }),
      });

      setCourse(updated);
      setModules(mapBackendModules(updated));
      toast.success("Course changes saved.");
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Unable to save course changes.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function submitForReview() {
    if (!course || !editable) return;

    const problems = validateCourse();
    const email = facultyEmail.trim().toLowerCase();

    if (!facultyName.trim()) {
      problems.push("Enter the faculty reviewer's name.");
    }

    if (!email) {
      problems.push("Enter the faculty reviewer's email.");
    } else if (!emailPattern.test(email)) {
      problems.push("Enter a valid faculty email address.");
    }

    if (problems.length > 0) {
      toast.error(problems[0]);
      return;
    }

    setSubmitting(true);

    try {
      const saved = await saveCourse();

      if (!saved) return;

      if (
        course.status === "REVISION_REQUESTED" ||
        course.status === "REJECTED"
      ) {
        await resubmitBackendCourse(course.id, {
          faculty_email: email,
          ...(studentMessage.trim()
            ? { student_message: studentMessage.trim() }
            : {}),
        });
      } else {
        await submitCourseForReview(course.id, {
          faculty_name: facultyName.trim(),
          faculty_email: email,
          ...(studentMessage.trim()
            ? { student_message: studentMessage.trim() }
            : {}),
        });
      }

      toast.success("Course submitted for faculty review.");
      await loadCourse();
      setTab("AI check & review");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Unable to submit the course.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function addQuestion() {
    setQuestions((current) => [
      ...current,
      {
        question_text: "",
        options: ["", ""],
        correct_option_index: 0,
      },
    ]);
  }

  function updateQuestion(
    questionIndex: number,
    changes: Partial<QuizQuestionDraft>,
  ) {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex
          ? { ...question, ...changes }
          : question,
      ),
    );
  }

  function updateOption(
    questionIndex: number,
    optionIndex: number,
    value: string,
  ) {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex
          ? {
            ...question,
            options: question.options.map((option, position) =>
              position === optionIndex ? value : option,
            ),
          }
          : question,
      ),
    );
  }

  function addOption(questionIndex: number) {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex
          ? {
            ...question,
            options: [...question.options, ""],
          }
          : question,
      ),
    );
  }

  function removeOption(
    questionIndex: number,
    optionIndex: number,
  ) {
    setQuestions((current) =>
      current.map((question, index) => {
        if (index !== questionIndex) return question;

        const options = question.options.filter(
          (_, position) => position !== optionIndex,
        );

        return {
          ...question,
          options,
          correct_option_index: Math.min(
            question.correct_option_index,
            Math.max(0, options.length - 1),
          ),
        };
      }),
    );
  }

  async function saveQuiz() {
    if (!course || !editable) return;

    if (!quizTitle.trim()) {
      toast.error("Enter an assessment title.");
      return;
    }

    if (
      !Number.isFinite(passingScore) ||
      passingScore < 0 ||
      passingScore > 100
    ) {
      toast.error("Passing score must be between 0 and 100.");
      return;
    }

    if (questions.length === 0) {
      toast.error("Add at least one question.");
      return;
    }

    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index];

      if (!question) continue;

      if (!question.question_text.trim()) {
        toast.error(`Enter question ${index + 1}.`);
        return;
      }

      if (
        question.options.length < 2 ||
        question.options.some((option) => !option.trim())
      ) {
        toast.error(
          `Question ${index + 1} needs at least two completed options.`,
        );
        return;
      }

      if (
        question.correct_option_index < 0 ||
        question.correct_option_index >= question.options.length
      ) {
        toast.error(
          `Select the correct answer for question ${index + 1}.`,
        );
        return;
      }
    }

    if (
      existingQuiz &&
      !window.confirm(
        "Saving this assessment will replace the existing quiz. Continue?",
      )
    ) {
      return;
    }

    const payload: BackendQuizManageRequest = {
      title: quizTitle.trim(),
      passing_score_percentage: passingScore,
      questions: questions.map((question, index) => ({
        question_text: question.question_text.trim(),
        options: question.options.map((option) => option.trim()),
        correct_option_index: question.correct_option_index,
        order_index: index,
      })),
    };

    setQuizSaving(true);

    try {
      await saveBackendCourseQuiz(course.id, payload);

      setExistingQuiz({
        title: payload.title,
        questionCount: payload.questions.length,
      });

      setQuestions([
        {
          question_text: "",
          options: ["", ""],
          correct_option_index: 0,
        },
      ]);

      toast.success("Assessment saved successfully.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Unable to save assessment.",
      );
    } finally {
      setQuizSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16">
        <div className="flex items-center gap-3 text-muted-foreground">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Loading your course...
        </div>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty
          title="Unable to load course"
          body={error ?? "The requested course could not be found."}
        >
          <div className="flex flex-wrap gap-2">
            <button className={btn} onClick={() => void loadCourse()}>
              <RefreshCw className="h-4 w-4" />
              Try again
            </button>

            <Link to="/creator" className={btnOutline}>
              Back to Studio
            </Link>
          </div>
        </Empty>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to="/creator"
        className="inline-flex min-h-10 items-center text-sm font-semibold text-primary"
      >
        ← Creator Studio
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">
          {title || "Untitled course"}
        </h1>

        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${backendStatusColor(course.status)}`}
        >
          {backendStatusLabel(course.status)}
        </span>

        <span className="text-xs text-muted-foreground">
          Updated {fmtDateTime(course.updated_at)}
        </span>
      </div>

      {!editable && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-secondary/50 p-4 text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            This course is read-only while its current status is{" "}
            <strong>{backendStatusLabel(course.status)}</strong>.
            Editing is available for drafts, revision requests and rejected courses.
          </p>
        </div>
      )}

      {(course.status === "REVISION_REQUESTED" ||
        course.status === "REJECTED") && (
          <div className="mt-4 rounded-lg border border-warning bg-warning/10 p-4 text-sm">
            <p className="font-semibold">
              {course.status === "REJECTED"
                ? "Course rejected"
                : "Faculty requested revisions"}
            </p>

            <p className="mt-2 whitespace-pre-wrap">
              {course.review_remarks ||
                "No faculty remarks were provided."}
            </p>

            <p className="mt-2 text-xs text-muted-foreground">
              Latest feedback · {fmtDateTime(course.updated_at)}
            </p>
          </div>
        )}

      {course.review_remarks &&
        course.status !== "REVISION_REQUESTED" &&
        course.status !== "REJECTED" && (
          <div className="mt-4 rounded-lg border border-border bg-card p-4 text-sm">
            <p className="font-semibold">Latest faculty feedback</p>
            <p className="mt-2 whitespace-pre-wrap">
              {course.review_remarks}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Updated {fmtDateTime(course.updated_at)}
            </p>
          </div>
        )}

      <div
        role="tablist"
        className="mt-6 flex gap-1 overflow-x-auto border-b border-border"
      >
        {backendTabs.map((t) => (<button
          key={t}
          type="button"
          role="tab"
          aria-selected={tab === t}
          onClick={() => setTab(t)}
          className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === t
            ? "border-primary text-primary"
            : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
        >
          {t}
        </button>
        ))}
      </div>

      {tab === "Details" && (
        <div className={`${card} mt-6 space-y-5`}>
          <h2 className="text-lg font-bold">Course details</h2>

          <fieldset disabled={!editable} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold">
                Course title *
              </label>
              <input
                className={input}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Enter course title"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold">
                Description
              </label>
              <textarea
                className={input}
                rows={5}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe what this course covers..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold">
                  Category
                </label>
                <input
                  className={input}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  placeholder="e.g. academic"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold">
                  Level
                </label>
                <select
                  className={input}
                  value={level}
                  onChange={(event) => setLevel(event.target.value)}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
            </div>
          </fieldset>

          {editable && (
            <button
              type="button"
              className={btn}
              disabled={saving || uploads > 0}
              onClick={() => void saveCourse()}
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save course details"}
            </button>
          )}
        </div>
      )}

      {tab === "Curriculum" && course.has_versioned_lessons && (
        <p className={`${card} mt-6 text-sm`}>
          This course saves each lesson separately. Edit modules and lessons in
          the Lessons &amp; Publishing tab.
        </p>
      )}

      {tab === "Curriculum" && !course.has_versioned_lessons && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Course curriculum</h2>
              <p className="text-sm text-muted-foreground">
                Add modules and lessons to your course.
              </p>
            </div>

            {editable && (
              <button
                type="button"
                className={btnOutline}
                onClick={addModule}
              >
                <Plus className="h-4 w-4" />
                Add module
              </button>
            )}
          </div>

          {modules.length === 0 && (
            <div className={card}>
              <p className="text-sm text-muted-foreground">
                No modules have been added yet.
              </p>
            </div>
          )}

          {modules.map((module, moduleIndex) => (
            <div key={moduleIndex} className={`${card} space-y-4`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold">
                  Module {moduleIndex + 1}
                </h3>

                {editable && (
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => removeModule(moduleIndex)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove module
                  </button>
                )}
              </div>

              <fieldset disabled={!editable} className="space-y-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold">
                    Module title *
                  </label>
                  <input
                    className={input}
                    value={module.title}
                    onChange={(event) =>
                      updateModule(moduleIndex, {
                        title: event.target.value,
                      })
                    }
                    placeholder="Module title"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold">
                    Module description
                  </label>
                  <textarea
                    className={input}
                    rows={2}
                    value={module.description}
                    onChange={(event) =>
                      updateModule(moduleIndex, {
                        description: event.target.value,
                      })
                    }
                    placeholder="Optional module description"
                  />
                </div>
              </fieldset>

              <div className="space-y-4 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-semibold">Lessons</h4>

                  {editable && (
                    <button
                      type="button"
                      className={btnOutline}
                      onClick={() => addLesson(moduleIndex)}
                    >
                      <Plus className="h-4 w-4" />
                      Add lesson
                    </button>
                  )}
                </div>

                {module.lessons.map((lesson, lessonIndex) => (
                  <div
                    key={lesson.key}
                    className="rounded-lg border border-border p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold">
                        Lesson {lessonIndex + 1}
                      </p>

                      {editable && (
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={() =>
                            removeLesson(moduleIndex, lessonIndex)
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove
                        </button>
                      )}
                    </div>

                    <fieldset
                      disabled={!editable}
                      className="mt-3 grid gap-3"
                    >
                      <div>
                        <label className="mb-1 block text-sm font-semibold">
                          Lesson title *
                        </label>
                        <input
                          className={input}
                          value={lesson.title}
                          onChange={(event) =>
                            updateLesson(moduleIndex, lessonIndex, {
                              title: event.target.value,
                            })
                          }
                          placeholder="Lesson title"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-sm font-semibold">
                          Lesson content
                        </label>
                        <textarea
                          className={input}
                          rows={4}
                          value={lesson.content}
                          onChange={(event) =>
                            updateLesson(moduleIndex, lessonIndex, {
                              content: event.target.value,
                            })
                          }
                          placeholder="Enter lesson content..."
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-sm font-semibold">
                          Duration in minutes
                        </label>
                        <input
                          className={input}
                          type="number"
                          min={1}
                          value={lesson.duration_minutes}
                          onChange={(event) =>
                            updateLesson(moduleIndex, lessonIndex, {
                              duration_minutes: Number(event.target.value),
                            })
                          }
                        />
                      </div>

                      <LessonVideoField
                        assetId={lesson.media_asset_id || null}
                        permissionId={course.permission_id}
                        courseId={course.id}
                        disabled={!editable}
                        unsavedHint="Save the curriculum to keep this change."
                        onChange={(assetId) => setLessonVideo(lesson.key, assetId ?? "")}
                        onBusyChange={(busy) => setUploads((n) => n + (busy ? 1 : -1))}
                      />
                    </fieldset>
                  </div>
                ))}

                {module.lessons.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No lessons in this module yet.
                  </p>
                )}
              </div>
            </div>
          ))}

          {editable && (
            <button
              type="button"
              className={btn}
              disabled={saving || uploads > 0}
              onClick={() => void saveCourse()}
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save curriculum"}
            </button>
          )}
        </div>
      )}

      {tab === "Lessons & Publishing" && (
        <div className="mt-6">
          <LessonWorkflowPanel course={course} onCourseReload={reloadLessons} />
        </div>
      )}

      {tab === "Assessment" && (
        <div className="mt-6 space-y-5">
          <div className={card}>
            <h2 className="text-lg font-bold">
              Backend assessment
            </h2>

            {existingQuiz && (
              <div className="mt-4 rounded-lg border border-border bg-secondary/40 p-3 text-sm">
                <p className="font-semibold">
                  Existing quiz: {existingQuiz.title}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {existingQuiz.questionCount} question(s) saved.
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  The quiz retrieval API does not expose correct answers. To edit it here, create a replacement quiz below. Saving will replace the existing quiz.
                </p>
              </div>
            )}

            <fieldset
              disabled={!editable}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  Assessment title
                </label>
                <input
                  className={input}
                  value={quizTitle}
                  onChange={(event) => setQuizTitle(event.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold">
                  Passing score percentage
                </label>
                <input
                  className={input}
                  type="number"
                  min={0}
                  max={100}
                  value={passingScore}
                  onChange={(event) =>
                    setPassingScore(Number(event.target.value))
                  }
                />
              </div>
            </fieldset>
          </div>

          {questions.map((question, questionIndex) => (
            <div key={questionIndex} className={`${card} space-y-4`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold">
                  Question {questionIndex + 1}
                </h3>

                {editable && questions.length > 1 && (
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() =>
                      setQuestions((current) =>
                        current.filter(
                          (_, index) => index !== questionIndex,
                        ),
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove question
                  </button>
                )}
              </div>

              <fieldset disabled={!editable} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-semibold">
                    Question text
                  </label>
                  <textarea
                    className={input}
                    rows={3}
                    value={question.question_text}
                    onChange={(event) =>
                      updateQuestion(questionIndex, {
                        question_text: event.target.value,
                      })
                    }
                    placeholder="Enter your question..."
                  />
                </div>

                <div className="space-y-3">
                  <p className="text-sm font-semibold">
                    Answer options
                  </p>

                  {question.options.map((option, optionIndex) => (
                    <div
                      key={optionIndex}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="radio"
                        name={`correct-answer-${questionIndex}`}
                        checked={
                          question.correct_option_index === optionIndex
                        }
                        onChange={() =>
                          updateQuestion(questionIndex, {
                            correct_option_index: optionIndex,
                          })
                        }
                        aria-label={`Mark option ${optionIndex + 1} as correct`}
                      />

                      <input
                        className={input}
                        value={option}
                        onChange={(event) =>
                          updateOption(
                            questionIndex,
                            optionIndex,
                            event.target.value,
                          )
                        }
                        placeholder={`Option ${optionIndex + 1}`}
                      />

                      {editable && question.options.length > 2 && (
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={() =>
                            removeOption(questionIndex, optionIndex)
                          }
                          aria-label={`Remove option ${optionIndex + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}

                  {editable && (
                    <button
                      type="button"
                      className={btnOutline}
                      onClick={() => addOption(questionIndex)}
                    >
                      <Plus className="h-4 w-4" />
                      Add option
                    </button>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  Select the radio button beside the correct answer.
                </p>
              </fieldset>
            </div>
          ))}

          {editable && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className={btnOutline}
                onClick={addQuestion}
              >
                <Plus className="h-4 w-4" />
                Add question
              </button>

              <button
                type="button"
                className={btn}
                disabled={quizSaving}
                onClick={() => void saveQuiz()}
              >
                <Save className="h-4 w-4" />
                {quizSaving ? "Saving assessment..." : "Save assessment"}
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "Preview" && (
        <div className={`${card} mt-6`}>
          <h2 className="text-2xl font-bold">
            {title || "Untitled course"}
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            {category} · {level}
          </p>

          <p className="mt-4 whitespace-pre-wrap">
            {description || "No description yet."}
          </p>

          <h3 className="mt-6 font-semibold">Curriculum</h3>

          {modules.length === 0 && (
            <p className="mt-2 text-sm text-muted-foreground">
              No modules have been added yet.
            </p>
          )}

          {modules.map((module, index) => (
            <div
              key={index}
              className="mt-3 rounded-lg border border-border"
            >
              <p className="bg-secondary px-4 py-3 font-semibold">
                {index + 1}. {module.title}
              </p>

              {module.description && (
                <p className="px-4 pt-3 text-sm text-muted-foreground">
                  {module.description}
                </p>
              )}

              <ul className="divide-y divide-border">
                {module.lessons.map((lesson, lessonIndex) => (
                  <li
                    key={lessonIndex}
                    className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <span>{lesson.title}</span>
                    <span className="text-muted-foreground">
                      {lesson.duration_minutes} min
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {tab === "AI check & review" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className={card}>
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold">
                AI and faculty review status
              </h2>
            </div>

            <p className="mt-3 text-sm text-muted-foreground">
              Current course status:{" "}
              <strong>{backendStatusLabel(course.status)}</strong>
            </p>

            <p className="mt-3 text-sm text-muted-foreground">
              The latest faculty feedback is shown above when available. The backend currently provides the latest remarks, not a multi-round review history.
            </p>

            {course.review_remarks && (
              <div className="mt-4 rounded-lg border border-border p-4">
                <p className="font-semibold">
                  Latest faculty remarks
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm">
                  {course.review_remarks}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {fmtDateTime(course.updated_at)}
                </p>
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className={card}>
              <div className="flex items-center gap-2">
                <UserRound className="h-5 w-5 text-primary" />
                <h3 className="font-bold">
                  Faculty reviewer
                </h3>
              </div>

              <fieldset
                disabled={!editable}
                className="mt-4 space-y-4"
              >
                <div>
                  <label className="mb-1 block text-sm font-semibold">
                    Faculty name
                  </label>
                  <input
                    className={input}
                    value={facultyName}
                    onChange={(event) =>
                      setFacultyName(event.target.value)
                    }
                    placeholder="Faculty name"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold">
                    Faculty email *
                  </label>
                  <input
                    className={input}
                    type="email"
                    value={facultyEmail}
                    onChange={(event) =>
                      setFacultyEmail(event.target.value)
                    }
                    placeholder="Official faculty email"
                  />

                  {facultyEmail.trim() &&
                    !emailPattern.test(facultyEmail.trim()) && (
                      <p className="mt-1 text-xs text-destructive">
                        Enter a valid email address.
                      </p>
                    )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold">
                    Message to faculty
                  </label>
                  <textarea
                    className={input}
                    rows={4}
                    value={studentMessage}
                    onChange={(event) =>
                      setStudentMessage(event.target.value)
                    }
                    placeholder="Optional message for the reviewer..."
                  />
                </div>
              </fieldset>

              {editable && (
                <button
                  type="button"
                  className={`${btn} mt-4 w-full`}
                  disabled={submitting || saving || uploads > 0}
                  onClick={() => void submitForReview()}
                >
                  <Send className="h-4 w-4" />
                  {submitting
                    ? "Submitting..."
                    : course.status === "REVISION_REQUESTED" ||
                      course.status === "REJECTED"
                      ? "Resubmit for faculty review"
                      : "Submit for faculty review"}
                </button>
              )}

              {!editable && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Submission is unavailable while this course is in its current status.
                </p>
              )}
            </div>
          </aside>
        </div>
      )}

      {editable && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">
            Remember to save your changes before leaving this page.
          </p>

          <button
            type="button"
            className={btnOutline}
            disabled={saving || uploads > 0}
            onClick={() => void saveCourse()}
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save course"}
          </button>
        </div>
      )}
    </div>
  );
}
