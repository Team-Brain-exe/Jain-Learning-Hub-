import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  findCourse,
  getQuiz,
  scoreQuiz,
  submitAttempt,
  usePlatform,
} from "@/data/platform";
import { useAuth } from "@/hooks/use-auth";
import { useEnrollments } from "@/hooks/use-enrollment";
import {
  btn,
  btnOutline,
  card,
  Empty,
  fmtDateTime,
  RequireRole,
} from "@/components/studio/ui";
import { ExamEntryCard } from "@/components/proctor/ExamEntryCard";
import type { Quiz, QuizAttempt } from "@/data/platform";
import {
  effectiveMinutes,
  examSessions,
  finalizeExpired,
  sessionKey,
} from "@/data/proctoring";
import {
  fetchCourses,
  fetchCourseQuiz,
  fetchQuizAttempts,
  getStoredToken,
  submitQuizAttempt,
} from "@/lib/api-client";
import type {
  BackendCourse,
  BackendQuiz,
  BackendQuizAttempt,
} from "@/lib/api-client";

export const Route = createFileRoute("/learn/$slug/quiz")({
  head: () => ({
    meta: [
      { title: "Course assessment — JAIN FET Learning Hub" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireRole roles={["learner", "creator", "reviewer", "admin"]}>
      <QuizPage />
    </RequireRole>
  ),
});

type BackendQuizState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "no-quiz"; course: BackendCourse }
  | {
      status: "ready";
      course: BackendCourse;
      quiz: BackendQuiz;
      attempts: BackendQuizAttempt[];
    }
  | { status: "error"; message: string };

function getErrorStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }

  return undefined;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong while loading the assessment.";
}

function QuizPage() {
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const state = usePlatform();
  const enrolled = useEnrollments().includes(slug);
  const course = findCourse(slug);
  const quiz = getQuiz(slug, state);

  const isBackendLearner = Boolean(
    user?.role === "learner" && getStoredToken(),
  );

  const [backendState, setBackendState] = useState<BackendQuizState>(
    isBackendLearner ? { status: "loading" } : { status: "not-found" },
  );

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<ReturnType<typeof scoreQuiz> | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;

    if (!isBackendLearner) {
      setBackendState({ status: "not-found" });
      return () => {
        cancelled = true;
      };
    }

    setBackendState({ status: "loading" });

    async function loadBackendQuiz() {
      try {
        const courses = await fetchCourses();
        const backendCourse = courses.find(
          (item) => item.slug === slug && item.status === "PUBLISHED",
        );

        if (!backendCourse) {
          if (!cancelled) {
            setBackendState({ status: "not-found" });
          }
          return;
        }

        let backendQuiz: BackendQuiz;

        try {
          backendQuiz = await fetchCourseQuiz(backendCourse.id);
        } catch (error) {
          if (getErrorStatus(error) === 404) {
            if (!cancelled) {
              setBackendState({
                status: "no-quiz",
                course: backendCourse,
              });
            }
            return;
          }

          throw error;
        }

        const attempts = await fetchQuizAttempts(backendQuiz.id);

        if (!cancelled) {
          setBackendState({
            status: "ready",
            course: backendCourse,
            quiz: backendQuiz,
            attempts,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setBackendState({
            status: "error",
            message: getErrorMessage(error),
          });
        }
      }
    }

    void loadBackendQuiz();

    return () => {
      cancelled = true;
    };
  }, [slug, isBackendLearner]);

  if (isBackendLearner && backendState.status === "loading") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-sm text-muted-foreground">
          Loading your assessment...
        </p>
      </div>
    );
  }

  if (isBackendLearner && backendState.status === "error") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty
          title="Unable to load assessment"
          body={backendState.message}
        >
          <button
            className={btn}
            onClick={() => {
              setBackendState({ status: "loading" });
              window.location.reload();
            }}
          >
            Retry
          </button>
        </Empty>
      </div>
    );
  }

  if (isBackendLearner && backendState.status === "no-quiz") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty
          title="No assessment yet"
          body="This course doesn't have an assessment published."
        >
          <Link
            to="/learn/$slug/$lessonId"
            params={{ slug, lessonId: "1-1" }}
            className={btn}
          >
            Back to lessons
          </Link>
        </Empty>
      </div>
    );
  }

  if (isBackendLearner && backendState.status === "ready") {
    return (
      <BackendQuizPage
        course={backendState.course}
        quiz={backendState.quiz}
        initialAttempts={backendState.attempts}
      />
    );
  }

  if (!course) {
    return (
      <Empty title="Course not found">
        <Link to="/courses" className={btn}>
          Browse courses
        </Link>
      </Empty>
    );
  }

  if (!quiz) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty
          title="No assessment yet"
          body="This course doesn't have an assessment published."
        >
          <Link
            to="/learn/$slug/$lessonId"
            params={{ slug, lessonId: "1-1" }}
            className={btn}
          >
            Back to lessons
          </Link>
        </Empty>
      </div>
    );
  }

  if (!enrolled) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Empty title="Enroll to take the assessment">
          <Link
            to="/courses/$slug"
            params={{ slug }}
            className={btn}
          >
            View course
          </Link>
        </Empty>
      </div>
    );
  }

  const mine = state.attempts.filter(
    (attempt) => attempt.userId === user!.id && attempt.slug === slug,
  );
  const left = quiz.maxAttempts - mine.length;

  if (quiz.proctor) {
    return (
      <ProctoredQuiz
        slug={slug}
        title={course.title}
        quiz={quiz}
        mine={mine}
        left={left}
      />
    );
  }

  const complete = quiz.questions.every(
    (question) => answers[question.id] !== undefined,
  );

  const submit = () => {
    const attempt = submitAttempt(user!, slug, answers);

    if (typeof attempt === "string") {
      toast.error(attempt);
      return;
    }

    setResult(scoreQuiz(quiz, answers));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        to="/my-learning"
        className="text-sm font-semibold text-primary"
      >
        → My Learning
      </Link>

      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
        {course.title}: Final assessment
      </h1>

      <p className="mt-2 text-sm text-muted-foreground">
        {quiz.questions.length} questions · pass mark {quiz.passMark}% ·{" "}
        {left > 0
          ? `${left} of ${quiz.maxAttempts} attempts left`
          : "no attempts left"}
      </p>

      {result && (
        <div
          className={`${card} mt-6 ${
            result.passed ? "border-success" : "border-destructive"
          }`}
          role="status"
        >
          <p className="text-2xl font-bold">
            {result.score}% · {result.passed ? "Passed 🎉" : "Not passed yet"}
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {result.right} of {result.total} correct.
            {result.passed && " You can now request your certificate."}
          </p>

          <div className="mt-4 flex gap-3">
            {result.passed && (
              <Link to="/certificates" className={btn}>
                Go to certificates
              </Link>
            )}

            {!result.passed && left > 0 && (
              <button
                className={btnOutline}
                onClick={() => {
                  setResult(null);
                  setAnswers({});
                }}
              >
                Try again
              </button>
            )}
          </div>
        </div>
      )}

      <ol className="mt-8 space-y-6">
        {quiz.questions.map((question, index) => (
          <li key={question.id} className={card}>
            <p className="font-semibold">
              {index + 1}. {question.prompt}
            </p>

            <div
              className="mt-3 space-y-2"
              role="radiogroup"
              aria-label={question.prompt}
            >
              {question.options
                .filter((option) => option.trim())
                .map((option, optionIndex) => {
                  const picked = answers[question.id] === optionIndex;
                  const show = Boolean(result);

                  return (
                    <label
                      key={optionIndex}
                      className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                        picked ? "border-primary bg-secondary" : "border-border"
                      } ${
                        show && optionIndex === question.correct
                          ? "border-success bg-success/10"
                          : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name={question.id}
                        disabled={show || left <= 0}
                        checked={picked}
                        onChange={() =>
                          setAnswers((current) => ({
                            ...current,
                            [question.id]: optionIndex,
                          }))
                        }
                      />

                      <span className="flex-1">{option}</span>

                      {show && optionIndex === question.correct && (
                        <CheckCircle2 className="h-4 w-4 text-success" />
                      )}

                      {show &&
                        picked &&
                        optionIndex !== question.correct && (
                          <XCircle className="h-4 w-4 text-destructive" />
                        )}
                    </label>
                  );
                })}
            </div>

            {result && (
              <p className="mt-3 text-sm text-muted-foreground">
                {question.explanation}
              </p>
            )}
          </li>
        ))}
      </ol>

      {!result && (
        <button
          className={`${btn} mt-6`}
          disabled={!complete || left <= 0}
          onClick={submit}
        >
          Submit answers
        </button>
      )}

      {!result && !complete && (
        <p className="mt-2 text-xs text-muted-foreground">
          Answer every question to submit.
        </p>
      )}

      {mine.length > 0 && (
        <section className="mt-10">
          <h2 className="font-bold">Attempt history</h2>

          <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card text-sm">
            {mine.map((attempt) => (
              <li
                key={attempt.id}
                className="flex justify-between px-4 py-2"
              >
                <span>{fmtDateTime(attempt.at)}</span>
                <span
                  className={
                    attempt.passed
                      ? "font-semibold text-success"
                      : "text-muted-foreground"
                  }
                >
                  {attempt.score}% {attempt.passed ? "· passed" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BackendQuizPage({
  course,
  quiz,
  initialAttempts,
}: {
  course: BackendCourse;
  quiz: BackendQuiz;
  initialAttempts: BackendQuizAttempt[];
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [attempts, setAttempts] = useState(initialAttempts);
  const [result, setResult] = useState<BackendQuizAttempt | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const complete = quiz.questions.every(
    (question) => answers[question.id] !== undefined,
  );

  async function submit() {
    if (!complete || submitting) return;

    setSubmitting(true);

    try {
      const submittedAnswers = quiz.questions.map((question) => ({
        question_id: question.id,
        selected_option_index: answers[question.id]!,
      }));

      const attempt = await submitQuizAttempt(quiz.id, submittedAnswers);

      setAttempts((current) => [attempt, ...current]);
      setResult(attempt);

      toast.success("Your assessment has been submitted and saved.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        to="/my-learning"
        className="text-sm font-semibold text-primary"
      >
        → My Learning
      </Link>

      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
        {course.title}: Final assessment
      </h1>

      <p className="mt-2 text-sm text-muted-foreground">
        {quiz.questions.length} questions · pass mark{" "}
        {quiz.passing_score_percentage}%
      </p>

      {result && (
        <div
          className={`${card} mt-6 ${
            result.passed ? "border-success" : "border-destructive"
          }`}
          role="status"
        >
          <p className="text-2xl font-bold">
            {result.score_percentage}% ·{" "}
            {result.passed ? "Passed 🎉" : "Not passed yet"}
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {result.correct_answers} of {result.total_questions} correct.
            {result.passed && " You can now request your certificate."}
          </p>

          <div className="mt-4 flex gap-3">
            {result.passed && (
              <Link to="/certificates" className={btn}>
                Go to certificates
              </Link>
            )}

            {!result.passed && (
              <button
                className={btnOutline}
                onClick={() => {
                  setResult(null);
                  setAnswers({});
                }}
              >
                Try again
              </button>
            )}
          </div>
        </div>
      )}

      <ol className="mt-8 space-y-6">
        {quiz.questions.map((question, index) => (
          <li key={question.id} className={card}>
            <p className="font-semibold">
              {index + 1}. {question.question_text}
            </p>

            <div
              className="mt-3 space-y-2"
              role="radiogroup"
              aria-label={question.question_text}
            >
              {question.options
                .filter((option) => option.trim())
                .map((option, optionIndex) => {
                  const picked = answers[question.id] === optionIndex;

                  return (
                    <label
                      key={optionIndex}
                      className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                        picked
                          ? "border-primary bg-secondary"
                          : "border-border"
                      }`}
                    >
                      <input
                        type="radio"
                        name={question.id}
                        disabled={Boolean(result) || submitting}
                        checked={picked}
                        onChange={() =>
                          setAnswers((current) => ({
                            ...current,
                            [question.id]: optionIndex,
                          }))
                        }
                      />

                      <span className="flex-1">{option}</span>
                    </label>
                  );
                })}
            </div>
          </li>
        ))}
      </ol>

      {!result && (
        <button
          className={`${btn} mt-6`}
          disabled={!complete || submitting}
          onClick={() => void submit()}
        >
          {submitting ? "Submitting..." : "Submit answers"}
        </button>
      )}

      {!result && !complete && (
        <p className="mt-2 text-xs text-muted-foreground">
          Answer every question to submit.
        </p>
      )}

      {attempts.length > 0 && (
        <section className="mt-10">
          <h2 className="font-bold">Attempt history</h2>

          <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card text-sm">
            {attempts.map((attempt) => (
              <li
                key={attempt.id}
                className="flex justify-between px-4 py-2"
              >
                <span>{fmtDateTime(attempt.attempted_at)}</span>

                <span
                  className={
                    attempt.passed
                      ? "font-semibold text-success"
                      : "text-muted-foreground"
                  }
                >
                  {attempt.score_percentage}%
                  {attempt.passed ? " · passed" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Proctored assessments: an entry card that opens the exam in its own tab, plus history. */
function ProctoredQuiz({
  slug,
  title,
  quiz,
  mine,
  left,
}: {
  slug: string;
  title: string;
  quiz: Quiz;
  mine: QuizAttempt[];
  left: number;
}) {
  const { user } = useAuth();

  // Close out an exam whose deadline passed while its tab was closed.
  useEffect(() => {
    if (user) finalizeExpired(user, slug, quiz);
  }, [user, slug, quiz]);

  const minutes = quiz.proctor
    ? effectiveMinutes(quiz.proctor, user?.timeMultiplier ?? 1)
    : 0;

  // Subscribed, so the label flips to "Resume exam" while the exam tab runs.
  const sessions = examSessions.use();
  const active = !!user && !!sessions[sessionKey(slug, user.id)];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        to="/my-learning"
        className="text-sm font-semibold text-primary"
      >
        → My Learning
      </Link>

      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
        {title}: Final assessment
      </h1>

      <p className="mt-2 text-sm text-muted-foreground">
        {quiz.questions.length} questions · pass mark {quiz.passMark}% ·
        {left > 0
          ? `${left} of ${quiz.maxAttempts} attempts left`
          : "no attempts left"}
      </p>

      <ExamEntryCard
        quiz={quiz}
        slug={slug}
        attemptsLeft={left}
        maxAttempts={quiz.maxAttempts}
        hasActiveSession={active}
        minutes={minutes}
        requireFullscreen={quiz.proctor?.requireFullscreen ?? true}
      />

      {mine.length > 0 && (
        <section className="mt-10">
          <h2 className="font-bold">Attempt history</h2>

          <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card text-sm">
            {mine.map((attempt) => {
              const count =
                attempt.meta?.violations.filter((violation) => violation.counted)
                  .length ?? 0;

              return (
                <li
                  key={attempt.id}
                  className="flex items-center justify-between gap-3 px-4 py-2"
                >
                  <span>{fmtDateTime(attempt.at)}</span>

                  <span className="flex items-center gap-2">
                    {count > 0 && (
                      <span className="rounded bg-warning/15 px-1.5 text-xs font-semibold text-warning">
                        <span aria-hidden="true">⚠ {count}</span>
                        <span className="sr-only">{count} warnings</span>
                      </span>
                    )}

                    <span
                      className={
                        attempt.passed
                          ? "font-semibold text-success"
                          : "text-muted-foreground"
                      }
                    >
                      {attempt.score}% {attempt.passed ? "· passed" : ""}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
