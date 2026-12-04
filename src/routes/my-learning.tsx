import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BookOpen, Compass, Search, Sparkles } from "lucide-react";
import { courseProgress, flattenLessons, resumeLessonId, type Course } from "@/data/courses";
import { useLearner } from "@/hooks/use-enrollment";
import { useAllCourses } from "@/data/platform";
import { useAuth } from "@/hooks/use-auth";
import { filterAndSortCourses, findNextMilestone, type MyCourseSort } from "@/data/learning";
import { MyCourseCard } from "@/components/learning/MyCourseCard";
import { ResumeStrip } from "@/components/learning/ResumeStrip";
import { LearningActivityPanel } from "@/components/learning/LearningActivityPanel";
import { LearningGoalsPanel } from "@/components/learning/LearningGoalsPanel";

export const Route = createFileRoute("/my-learning")({
  head: () => ({
    meta: [
      { title: "My Learning — JAIN FET Learning Hub" },
      {
        name: "description",
        content: "Your enrolled courses, progress, personal goals and recently accessed lessons.",
      },
      { property: "og:title", content: "My Learning — JAIN FET Learning Hub" },
      {
        property: "og:description",
        content: "Your enrolled courses, progress, personal goals and recently accessed lessons.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MyLearning,
});

type Tab = "all" | "progress" | "completed" | "tools";

function MyLearning() {
  const s = useLearner();
  const courses = useAllCourses();
  const { user } = useAuth();

  // Derive existing data structures safely
  const enrolledList = Array.isArray(s.enrolled) ? s.enrolled : [];
  const completedMap = s.completed ?? {};
  const lastMap = s.last ?? {};
  const accessedMap = s.accessed ?? {};

  const enrolled = courses.filter((c) => enrolledList.includes(c.slug));
  const withP = enrolled.map((c) => ({
    c,
    p: courseProgress(c, completedMap[c.slug]),
    resume: resumeLessonId(c, lastMap[c.slug], completedMap[c.slug]),
  }));

  const inProgress = withP.filter((x) => x.p.percent < 100);
  const done = withP.filter((x) => x.p.percent === 100);

  // Recent activity ordered by accessed timestamp
  const recent = [...withP]
    .filter((x) => Boolean(lastMap[x.c.slug]))
    .sort((a, b) => (accessedMap[b.c.slug] ?? 0) - (accessedMap[a.c.slug] ?? 0));

  // Top course to resume (only spotlight in-progress courses; never show completed courses as in-progress)
  const top =
    inProgress.length > 0 ? (recent.find((r) => r.p.percent < 100) ?? inProgress[0]) : undefined;

  const lessonsDone = withP.reduce((n, x) => n + x.p.done, 0);

  const getLessonName = (c: Course, id: string) =>
    flattenLessons(c).find((l) => l.id === id)?.title;

  const nextMilestone = findNextMilestone(withP.map((x) => ({ course: x.c, progress: x.p })));

  const recentActivityItems = recent.map(({ c, p }) => ({
    course: c,
    lessonId: lastMap[c.slug]!,
    lessonTitle: getLessonName(c, lastMap[c.slug]!) || `Lesson ${lastMap[c.slug]}`,
    progressPercent: p.percent,
    timestamp: accessedMap[c.slug],
  }));

  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MyCourseSort>("recent");

  const firstName = user?.name?.trim().split(/\s+/)[0];
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const tabs: { id: Tab; label: string }[] = [
    { id: "all", label: `All courses (${withP.length})` },
    { id: "progress", label: `In progress (${inProgress.length})` },
    { id: "completed", label: `Completed (${done.length})` },
    { id: "tools", label: "Learning tools" },
  ];
  const source = tab === "progress" ? inProgress : tab === "completed" ? done : withP;
  const shown = filterAndSortCourses(source, { query, sort, accessed: accessedMap });
  const emptyTab =
    tab === "progress"
      ? "No courses in progress."
      : tab === "completed"
        ? "No completed courses yet."
        : "No courses yet.";

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">My learning</h1>
          <p className="mt-2 text-sm text-navy-foreground/80 sm:text-base">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
            {enrolled.length > 0 && (
              <span className="block sm:inline">
                <span className="hidden sm:inline">{" · "}</span>
                {plural(enrolled.length, "course")} · {plural(lessonsDone, "lesson")} done ·{" "}
                {done.length} completed
              </span>
            )}
          </p>
          {enrolled.length > 0 && (
            <div
              role="tablist"
              aria-label="My learning sections"
              className="-mx-4 mt-6 flex overflow-x-auto px-4 sm:mx-0 sm:px-0"
            >
              {tabs.map((t) => (
                <button
                  key={t.id}
                  id={`ml-tab-${t.id}`}
                  role="tab"
                  type="button"
                  aria-selected={tab === t.id}
                  aria-controls="ml-tabpanel"
                  onClick={() => setTab(t.id)}
                  className={`shrink-0 whitespace-nowrap border-b-4 px-3 pb-3 pt-1 text-sm font-bold transition sm:px-4 sm:text-base ${
                    tab === t.id
                      ? "border-navy-foreground text-navy-foreground"
                      : "border-transparent text-navy-foreground/65 hover:text-navy-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          {enrolled.length === 0 && <div className="h-8" />}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {!enrolled.length ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center shadow-card sm:p-14">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <BookOpen className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              You haven't enrolled in any courses yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              Explore the engineering catalogue, view course outcomes and syllabus, and enroll to
              start tracking your modules and certificates here.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/courses"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90"
              >
                <Compass className="h-4 w-4" />
                Explore Courses
              </Link>
              <Link
                to="/courses/$slug"
                params={{ slug: "python-programming-fundamentals" }}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-primary/30 bg-card px-5 text-sm font-semibold text-primary transition hover:bg-primary/5"
              >
                <Sparkles className="h-4 w-4" />
                Try Python Fundamentals
              </Link>
            </div>
          </div>
        ) : (
          <div
            id="ml-tabpanel"
            role="tabpanel"
            aria-labelledby={`ml-tab-${tab}`}
            className="space-y-8"
          >
            {tab === "tools" ? (
              <div className="grid gap-6 lg:grid-cols-2">
                <LearningGoalsPanel
                  totalLessonsDone={lessonsDone}
                  completedCoursesCount={done.length}
                  nextMilestone={nextMilestone}
                />
                <LearningActivityPanel items={recentActivityItems} />
              </div>
            ) : (
              <>
                {top && tab !== "completed" && (
                  <ResumeStrip
                    course={top.c}
                    lessonId={top.resume}
                    lessonTitle={getLessonName(top.c, top.resume)}
                    percent={top.p.percent}
                  />
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative sm:w-80">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="search"
                      aria-label="Search my courses"
                      placeholder="Search my courses"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    Sort by
                    <select
                      aria-label="Sort courses"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as MyCourseSort)}
                      className="h-10 rounded-md border border-input bg-card px-3 text-sm font-semibold text-foreground"
                    >
                      <option value="recent">Recently accessed</option>
                      <option value="title">Title: A–Z</option>
                      <option value="progress">Progress</option>
                    </select>
                  </label>
                </div>

                {shown.length > 0 ? (
                  <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {shown.map(({ c, p, resume }) => (
                      <MyCourseCard
                        key={c.slug}
                        course={c}
                        percent={p.percent}
                        resumeLessonId={resume}
                        started={p.done > 0 || Boolean(lastMap[c.slug])}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
                    <p className="text-sm font-semibold">
                      {query.trim() ? `No courses match "${query.trim()}".` : emptyTab}
                    </p>
                    {!query.trim() && (
                      <Link
                        to="/courses"
                        className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                      >
                        Browse the catalogue
                      </Link>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
