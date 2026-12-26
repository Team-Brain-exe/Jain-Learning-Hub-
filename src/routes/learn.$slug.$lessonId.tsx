import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
  FileText,
  Maximize,
  Play,
  Settings,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import {
  courseProgress,
  flattenLessons,
  lessonContent,
  type Course,
  type FlatLesson,
} from "@/data/courses";
import { allCourses, findCourse, getQuiz, usePlatform } from "@/data/platform";
import { LessonVideo } from "@/components/courses/LessonVideo";
import {
  setLessonComplete,
  syncCourseProgressFromApi,
  useLearner,
  visitLesson,
} from "@/hooks/use-enrollment";
import { useAuth } from "@/hooks/use-auth";
import { PlayerTopBar } from "@/components/player/PlayerTopBar";
import { CourseContent } from "@/components/player/CourseContent";
import { NotesPanel } from "@/components/player/NotesPanel";
import { QaPanel } from "@/components/player/QaPanel";
import { fetchCourses, getStoredToken } from "@/lib/api-client";
import { mapBackendCourse } from "@/lib/backend-course-mapper";

export const Route = createFileRoute("/learn/$slug/$lessonId")({
  loader: ({ params }) => {
    const course = findCourse(params.slug);
    if (!course)
      return { course: null as Course | null, lesson: null as FlatLesson | null };

    const lesson = flattenLessons(course).find((l) => l.id === params.lessonId);
    if (!lesson) {
      if (typeof window === "undefined")
        return { course: null as Course | null, lesson: null as FlatLesson | null };
      throw notFound();
    }
    return { course, lesson };
  },
  head: ({ loaderData }) => ({
    meta:
      loaderData?.course && loaderData.lesson
        ? [
            {
              title: `${loaderData.lesson.title} · ${loaderData.course.title} — JAIN FET Learning Hub`,
            },
            {
              name: "description",
              content: `Lesson: ${loaderData.lesson.title} in ${loaderData.course.title}.`,
            },
            {
              property: "og:title",
              content: `${loaderData.lesson.title} · ${loaderData.course.title}`,
            },
            {
              property: "og:description",
              content: `Lesson from ${loaderData.course.title} on JAIN FET Learning Hub.`,
            },
            { property: "og:type", content: "article" },
            { name: "twitter:card", content: "summary" },
            { name: "robots", content: "noindex" },
          ]
        : [
            { title: "Lesson unavailable — JAIN FET Learning Hub" },
            { name: "robots", content: "noindex" },
          ],
  }),
  notFoundComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Lesson not found</h1>
      <Link to="/my-learning" className="mt-4 inline-block font-semibold text-primary">
        Back to My Learning
      </Link>
    </div>
  ),
  component: LessonPage,
});

function VideoPlaceholder({ title, minutes }: { title: string; minutes: number }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-navy text-navy-foreground">
      <span className="absolute left-4 top-4 rounded-full border border-navy-foreground/25 bg-navy-foreground/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-navy-foreground/85">
        Preview · video coming soon
      </span>
      <div className="flex h-full flex-col items-center justify-center gap-2 px-14 pb-8 text-center sm:gap-4 sm:pb-0">
        <button
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause placeholder" : "Play placeholder"}
          className="grid h-12 w-12 place-items-center sm:h-16 sm:w-16 rounded-full bg-primary-foreground text-navy transition hover:scale-105"
        >
          {playing ? (
            <span className="flex gap-1.5">
              <span className="h-6 w-1.5 rounded bg-navy" />
              <span className="h-6 w-1.5 rounded bg-navy" />
            </span>
          ) : (
            <Play className="ml-1 h-7 w-7 fill-current" />
          )}
        </button>
        <div>
          <p className="text-base font-semibold sm:text-lg">{title}</p>
          <p className="mt-1 hidden text-sm text-navy-foreground/70 sm:block">
            {playing
              ? "Lesson video not yet uploaded — this is a demo player."
              : "The lesson video will appear here once published."}
          </p>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy to-transparent px-4 pb-3 pt-8">
        <div className="h-1 w-full rounded-full bg-navy-foreground/25">
          <div
            className={`h-full rounded-full bg-primary transition-all duration-700 ${playing ? "w-1/4" : "w-0"}`}
          />
        </div>
        <div className="mt-2 flex items-center gap-4 text-xs text-navy-foreground/80">
          <Play className="h-4 w-4" />
          <Volume2 className="h-4 w-4" />
          <span>0:00 / {minutes}:00</span>
          <span className="ml-auto flex items-center gap-4">
            <Settings className="h-4 w-4" />
            <Maximize className="h-4 w-4" />
          </span>
        </div>
      </div>
    </div>
  );
}

function LessonPage() {
  const data = Route.useLoaderData();
  const { slug, lessonId } = Route.useParams();
  const state = usePlatform();
  const { user } = useAuth();
  const [backendCourse, setBackendCourse] = useState<Course | null>(null);
  const [backendLoading, setBackendLoading] = useState(
    user?.role === "learner" && Boolean(getStoredToken()),
  );

  useEffect(() => {
    let cancelled = false;

    if (user?.role !== "learner" || !getStoredToken()) {
      setBackendCourse(null);
      setBackendLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setBackendLoading(true);

    void fetchCourses()
      .then(async (apiCourses) => {
        const match = apiCourses.find(
          (item) => item.slug === slug && item.status === "PUBLISHED",
        );

        if (!match) return;

        const mappedCourse = mapBackendCourse(match);
        if (cancelled) return;

        setBackendCourse(mappedCourse);

        try {
          await syncCourseProgressFromApi(mappedCourse);
        } catch (error) {
          console.error("Unable to synchronize lesson progress:", error);
        }
      })
      .catch((error) => {
        console.error("Unable to load the published backend course:", error);
      })
      .finally(() => {
        if (!cancelled) setBackendLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, user?.role]);

  const localCourse = data.course ?? allCourses(state).find((course) => course.slug === slug);
  const course = backendCourse ?? localCourse;
  const lesson = backendCourse
    ? flattenLessons(backendCourse).find((item) => item.id === lessonId)
    : data.lesson ??
      (course ? flattenLessons(course).find((item) => item.id === lessonId) : undefined);

  if (!course && backendLoading)
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-sm text-muted-foreground">Loading your lesson...</p>
      </div>
    );

  if (!course || !lesson)
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Lesson not found</h1>
        <Link to="/my-learning" className="mt-4 inline-block font-semibold text-primary">
          Back to My Learning
        </Link>
      </div>
    );
  return <LessonView course={course} lesson={lesson} />;
}

type Tab = "content" | "overview" | "notes" | "qa" | "resources" | "transcript";
const TABS: { id: Tab; label: string; mobileOnly?: boolean }[] = [
  { id: "content", label: "Course content", mobileOnly: true },
  { id: "overview", label: "Overview" },
  { id: "notes", label: "Notes" },
  { id: "qa", label: "Q&A" },
  { id: "resources", label: "Resources" },
  { id: "transcript", label: "Transcript" },
];

export function LessonView({ course, lesson }: { course: Course; lesson: FlatLesson }) {
  const hasQuiz = !!getQuiz(course.slug, usePlatform()) || Boolean(course.backendId);
  const navigate = useNavigate();
  const state = useLearner();
  const { user } = useAuth();
  const completed = state.completed[course.slug] ?? [];
  const lessons = useMemo(() => flattenLessons(course), [course]);
  const prev = lessons[lesson.index - 1];
  const next = lessons[lesson.index + 1];
  const isDone = completed.includes(lesson.id);
  const progress = courseProgress(course, completed);
  const content = lessonContent(course, lesson);
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const [tab, setTab] = useState<Tab>("overview");
  const [sidebar, setSidebar] = useState(true);

  useEffect(() => {
    visitLesson(course.slug, lesson.id);
    // Keep the mobile "Course content" tab open while hopping between lessons from it.
    setTab((t) => (t === "content" ? t : "overview"));
  }, [course.slug, lesson.id]);

  const go = (id: string) =>
    navigate({ to: "/learn/$slug/$lessonId", params: { slug: course.slug, lessonId: id } });
  const toggleDone = () => {
    if (lesson.backendId) {
      setLessonComplete(course.slug, lesson.id, !isDone, lesson.backendId);
    } else {
      setLessonComplete(course.slug, lesson.id, !isDone);
    }
    if (!isDone)
      toast.success("Lesson marked complete", {
        description: next ? `Up next: ${next.title}` : "You've reached the end of the course.",
      });
  };

  const stageArrow =
    "absolute top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-navy-foreground/90 text-navy shadow-lg transition hover:scale-105 hover:bg-navy-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:h-11 sm:w-11 lg:opacity-0 lg:group-hover/stage:opacity-100";

  return (
    <div className="min-h-screen bg-background">
      <PlayerTopBar
        course={course}
        percent={progress.percent}
        done={progress.done}
        total={progress.total}
        onOpenContent={sidebar ? undefined : () => setSidebar(true)}
      />

      <div className="flex">
        <div className="min-w-0 flex-1">
          {/* Video stage: sized so the whole video fits under the bar on a laptop screen. */}
          <div className="group/stage relative overflow-hidden bg-[oklch(0.17_0.05_258)]">
            <div className="mx-auto w-full max-w-[calc((100vh-6.5rem)*16/9)] shadow-[0_0_60px_rgb(0_0_0/0.35)]">
              {lesson.videoUrl ? (
                <LessonVideo
                  url={lesson.videoUrl}
                  captionsUrl={lesson.captionsUrl}
                  title={lesson.title}
                />
              ) : (
                <VideoPlaceholder title={lesson.title} minutes={lesson.minutes} />
              )}
            </div>
            {prev && (
              <button
                type="button"
                aria-label="Previous lesson"
                title={`Previous: ${prev.title}`}
                onClick={() => go(prev.id)}
                className={`${stageArrow} left-2 sm:left-4`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {next && (
              <button
                type="button"
                aria-label="Next lesson"
                title={`Next: ${next.title}`}
                onClick={() => go(next.id)}
                className={`${stageArrow} right-2 sm:right-4`}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="flex flex-col gap-5 py-6 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Section {lesson.moduleIndex + 1} · Lesson {lesson.index + 1} of {lessons.length}
                </p>
                <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-navy sm:text-[28px]">
                  {lesson.title}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-[oklch(0.96_0.025_258)] px-2.5 py-1 text-navy">
                    {lesson.moduleTitle}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[oklch(0.96_0.06_95)] px-2.5 py-1 text-[oklch(0.42_0.1_80)]">
                    <Clock className="h-3.5 w-3.5" /> {lesson.minutes} min
                  </span>
                  {isDone && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[oklch(0.94_0.07_152)] px-2.5 py-1 text-[oklch(0.42_0.13_152)]">
                      <Check className="h-3.5 w-3.5" /> Completed
                    </span>
                  )}
                </div>
              </div>

              <div className="grid shrink-0 grid-cols-2 gap-2 md:flex md:items-stretch">
                <button
                  type="button"
                  onClick={toggleDone}
                  className={`inline-flex h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition sm:gap-2 sm:px-4 sm:text-sm md:px-5 ${isDone ? "border border-[oklch(0.72_0.17_152)] bg-card text-[oklch(0.42_0.13_152)] hover:bg-[oklch(0.94_0.07_152)]" : "bg-navy text-navy-foreground hover:bg-primary"}`}
                >
                  <Check className="h-4 w-4" /> {isDone ? "Completed · Undo" : "Mark as complete"}
                </button>
                {next && (
                  <button
                    type="button"
                    onClick={() => go(next.id)}
                    aria-label={`Up next: ${next.title}`}
                    className="inline-flex h-11 min-w-0 items-center justify-between gap-2 rounded-full border border-border bg-card pl-4 pr-3 text-left transition hover:border-navy md:max-w-[16rem]"
                  >
                    <span className="min-w-0 leading-tight">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Up next
                      </span>
                      <span className="block truncate text-sm font-semibold text-navy">
                        {next.title}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-navy" />
                  </button>
                )}
              </div>
            </div>

            <div className="sticky top-14 z-20 -mx-4 bg-background/95 py-2 backdrop-blur-sm sm:mx-0 [&>div]:sm:px-1">
              <div
                role="tablist"
                aria-label="Lesson sections"
                className="flex gap-2 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] sm:gap-1 sm:rounded-full sm:border sm:border-border sm:bg-card sm:p-1 sm:shadow-card sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
              >
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    id={`tab-${t.id}`}
                    role="tab"
                    type="button"
                    aria-selected={tab === t.id}
                    aria-controls="lesson-tabpanel"
                    onClick={() => setTab(t.id)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${t.mobileOnly ? "lg:hidden" : ""} ${tab === t.id ? "bg-navy text-navy-foreground" : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground sm:border-transparent sm:bg-transparent"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              id="lesson-tabpanel"
              role="tabpanel"
              aria-labelledby={`tab-${tab}`}
              className="py-5"
            >
              {tab === "content" && (
                <div className="-mx-4 border-y border-border sm:mx-0 sm:rounded-lg sm:border lg:hidden">
                  <CourseContent
                    course={course}
                    lessons={lessons}
                    currentId={lesson.id}
                    completed={completed}
                    hasQuiz={hasQuiz}
                  />
                </div>
              )}
              {/* "Course content" is a mobile-only tab; on wide screens fall back to the overview. */}
              {(tab === "overview" || tab === "content") && (
                <div
                  className={`grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] ${tab === "content" ? "hidden lg:grid" : ""}`}
                >
                  <section>
                    <h2 className="text-lg font-bold text-navy">About this lesson</h2>
                    <p className="mt-2 leading-relaxed text-foreground/85">{content.description}</p>
                  </section>

                  <aside className="rounded-2xl border border-border bg-card p-4 shadow-card">
                    <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      About this course
                    </h2>
                    <div className="mt-3 flex items-center gap-3">
                      <span
                        aria-hidden
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[oklch(0.9_0.06_295)] text-sm font-bold text-[oklch(0.32_0.05_295)]"
                      >
                        {course.instructor.name
                          .split(/\s+/)
                          .filter((w) => !/^(dr|prof)\.?$/i.test(w))
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join("")}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{course.instructor.name}</p>
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {course.instructor.role}
                        </p>
                      </div>
                    </div>
                    <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-[oklch(0.96_0.06_95)] px-2 py-2.5">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-[oklch(0.42_0.1_80)]">
                          Level
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-navy">{course.level}</dd>
                      </div>
                      <div className="rounded-xl bg-[oklch(0.94_0.07_152)] px-2 py-2.5">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-[oklch(0.42_0.13_152)]">
                          Lessons
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-navy">{lessons.length}</dd>
                      </div>
                      <div className="rounded-xl bg-[oklch(0.96_0.025_258)] px-2 py-2.5">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                          Video
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-navy">{totalMinutes}m</dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {course.modules.length} sections · progress saved on this device (demo)
                    </p>
                  </aside>
                </div>
              )}
              {tab === "notes" && (
                <NotesPanel course={course} lessons={lessons} lessonId={lesson.id} />
              )}
              {tab === "qa" && (
                <QaPanel
                  courseSlug={course.slug}
                  lessonId={lesson.id}
                  authorName={user?.name ?? "You"}
                />
              )}
              {tab === "resources" && (
                <ul className="space-y-3">
                  {content.resources.length === 0 && (
                    <li className="text-sm text-muted-foreground">
                      No resources attached to this lesson.
                    </li>
                  )}
                  {content.resources.map((r) => (
                    <li key={r.title}>
                      {r.url ? (
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="flex w-full items-center gap-3 rounded-lg border border-border p-4 text-left transition hover:border-primary"
                        >
                          <span className="grid h-10 w-10 place-items-center rounded-md bg-secondary text-primary">
                            <FileText className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{r.title}</span>
                            <span className="break-all text-xs text-muted-foreground">
                              {r.kind} · opens in a new tab
                            </span>
                          </span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            toast.info("Sample resource", {
                              description:
                                "Downloadable materials will be added when the course is published.",
                            })
                          }
                          className="flex w-full items-center gap-3 rounded-lg border border-border p-4 text-left transition hover:border-primary"
                        >
                          <span className="grid h-10 w-10 place-items-center rounded-md bg-secondary text-primary">
                            <FileText className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{r.title}</span>
                            <span className="text-xs text-muted-foreground">
                              {r.kind} · {r.meta}
                            </span>
                          </span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {tab === "transcript" && (
                <div>
                  {!content.real && (
                    <p className="mb-4 rounded-md bg-secondary px-3 py-2 text-xs font-semibold text-navy">
                      Sample transcript — the real transcript will be added by the course creator.
                    </p>
                  )}
                  {content.real && content.transcript.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No transcript provided for this lesson.
                    </p>
                  )}
                  <ul className="space-y-3">
                    {content.transcript.map(([t, line]) => (
                      <li key={t + line} className="flex gap-4 text-sm">
                        <span className="w-12 shrink-0 font-mono text-primary">{t}</span>
                        <span className="text-foreground/85">{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="pb-10" />
          </div>
        </div>

        {sidebar && (
          <aside
            aria-label="Course content"
            className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-96 shrink-0 border-l border-border lg:block"
          >
            <CourseContent
              course={course}
              lessons={lessons}
              currentId={lesson.id}
              completed={completed}
              hasQuiz={hasQuiz}
              onClose={() => setSidebar(false)}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
