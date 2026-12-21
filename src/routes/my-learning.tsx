import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Compass,
  GraduationCap,
  PlayCircle,
  Sparkles,
  UserRound,
} from "lucide-react";
import { courseProgress, flattenLessons, resumeLessonId, type Course } from "@/data/courses";
import {
  syncCourseProgressFromApi,
  syncEnrollmentsFromApi,
  useLearner,
} from "@/hooks/use-enrollment";
import { fetchCourses, getStoredToken } from "@/lib/api-client";
import { mapBackendCourse } from "@/lib/backend-course-mapper";
import { useAllCourses } from "@/data/platform";
import { useAuth } from "@/hooks/use-auth";
import { findNextMilestone } from "@/data/learning";
import { LearningWelcome } from "@/components/learning/LearningWelcome";
import { LearningStats } from "@/components/learning/LearningStats";
import { ContinueLearningCard } from "@/components/learning/ContinueLearningCard";
import { LearningActivityPanel } from "@/components/learning/LearningActivityPanel";
import { LearningGoalsPanel } from "@/components/learning/LearningGoalsPanel";
import { FirstCertificateNudge } from "@/components/learning/FirstCertificateNudge";
import { coursePattern } from "@/components/home/course-art";
import homeCss from "@/components/home/home.css?url";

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
    // Homepage look: scoped palette, course patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap",
      },
    ],
  }),
  component: MyLearning,
});

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div
      className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Progress: ${percent}%`}
    >
      <div
        className="h-full rounded-full bg-[oklch(0.72_0.17_152)] transition-all duration-300"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

const quickLinkCls =
  "group flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-semibold text-foreground transition hover:bg-[oklch(0.96_0.025_258)] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** Sidebar shortcuts: jump to a section of this page or to related pages. */
function QuickLinks({ hasEnrollments }: { hasEnrollments: boolean }) {
  return (
    <nav
      aria-label="Quick links"
      className="rounded-[22px] border border-border bg-card p-3 shadow-card"
    >
      <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-navy/70">
        Quick links
      </p>
      <ul>
        {hasEnrollments && (
          <>
            <li>
              <Link to="/my-learning" hash="in-progress-heading" className={quickLinkCls}>
                <span className="flex items-center gap-2.5">
                  <GraduationCap className="h-4 w-4 text-primary" /> In progress
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
              </Link>
            </li>
            <li>
              <Link to="/my-learning" hash="completed-heading" className={quickLinkCls}>
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[oklch(0.55_0.15_152)]" /> Completed
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
              </Link>
            </li>
          </>
        )}
        <li>
          <Link to="/certificates" className={quickLinkCls}>
            <span className="flex items-center gap-2.5">
              <Award className="h-4 w-4 text-[oklch(0.45_0.12_80)]" /> Certificates
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
          </Link>
        </li>
        <li>
          <Link to="/profile" className={quickLinkCls}>
            <span className="flex items-center gap-2.5">
              <UserRound className="h-4 w-4 text-[oklch(0.45_0.08_295)]" /> Profile
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
          </Link>
        </li>
        <li>
          <Link to="/courses" className={quickLinkCls}>
            <span className="flex items-center gap-2.5">
              <Compass className="h-4 w-4 text-primary" /> Browse courses
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
          </Link>
        </li>
      </ul>
    </nav>
  );
}

function MyLearning() {
  const s = useLearner();
  const localCourses = useAllCourses();
  const { user } = useAuth();

  const [backendCourses, setBackendCourses] = useState<Course[]>([]);
  const [backendSyncing, setBackendSyncing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (user?.role !== "learner" || !getStoredToken()) {
      setBackendCourses([]);
      setBackendSyncing(false);
      return () => {
        cancelled = true;
      };
    }

    setBackendSyncing(true);

    void (async () => {
      try {
        const [apiCourses, syncedSlugs] = await Promise.all([
          fetchCourses(),
          syncEnrollmentsFromApi(),
        ]);

        const publishedCourses = apiCourses
          .filter((course) => course.status === "PUBLISHED")
          .map(mapBackendCourse);

        if (cancelled) return;

        setBackendCourses(publishedCourses);

        await Promise.all(
          publishedCourses
            .filter((course) => syncedSlugs.includes(course.slug))
            .map((course) => syncCourseProgressFromApi(course)),
        );
      } catch (error) {
        console.error("Unable to synchronize My Learning data:", error);
      } finally {
        if (!cancelled) setBackendSyncing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.role]);

  const courses = Array.from(
    new Map(
      [...localCourses, ...backendCourses].map((course) => [
        course.slug,
        course,
      ]),
    ).values(),
  );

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

  // The unfinished course with the most progress, for the "first certificate" nudge.
  const closestEntry = [...inProgress].sort((a, b) => b.p.percent - a.p.percent)[0];
  const closestToCertificate = closestEntry
    ? {
        course: closestEntry.c,
        lessonId: closestEntry.resume,
        remainingLessons: closestEntry.p.total - closestEntry.p.done,
        percent: closestEntry.p.percent,
      }
    : null;

  const recentActivityItems = recent.map(({ c, p }) => ({
    course: c,
    lessonId: lastMap[c.slug]!,
    lessonTitle: getLessonName(c, lastMap[c.slug]!) || `Lesson ${lastMap[c.slug]}`,
    progressPercent: p.percent,
    timestamp: accessedMap[c.slug],
  }));

  return (
    <div className="home min-h-screen bg-background">
      <div className="mx-auto grid max-w-7xl items-start gap-6 px-2 pb-16 pt-2 sm:px-4 sm:pt-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        {/* Main column: welcome, resume and your courses */}
        <div className="min-w-0 space-y-6 sm:space-y-8">
          {/* M-1: Welcome Header */}
          <LearningWelcome
            userName={user?.name}
            topResumable={
              top
                ? {
                    course: top.c,
                    lessonId: top.resume,
                    lessonTitle: getLessonName(top.c, top.resume),
                  }
                : null
            }
            hasEnrollments={enrolled.length > 0}
            completedCoursesCount={done.length}
          />

          {/* State A: Zero Enrollments Empty State */}
          {!enrolled.length ? (
            <div className="home-dots rounded-[28px] border border-border bg-card p-8 text-center sm:p-14">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-(--h-yel) text-navy">
                <BookOpen className="h-7 w-7" />
              </div>
              <h2 className="font-display mt-4 text-[clamp(26px,3vw,36px)] font-bold leading-tight text-navy">
                You haven't enrolled in any courses yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground leading-relaxed">
                Explore the engineering catalogue, view course outcomes and syllabus, and enroll to
                start tracking your modules and certificates here.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  to="/courses"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:bg-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Compass className="h-4 w-4" />
                  Explore Courses
                </Link>
                <Link
                  to="/courses/$slug"
                  params={{ slug: "python-programming-fundamentals" }}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-navy transition hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Sparkles className="h-4 w-4" />
                  Try Python Fundamentals
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-8 sm:space-y-10">
              {/* M-3: Spotlight Continue Learning Card (State B) */}
              {top && (
                <ContinueLearningCard
                  course={top.c}
                  resumeLessonId={top.resume}
                  nextLessonTitle={getLessonName(top.c, top.resume)}
                  progressPercent={top.p.percent}
                  completedLessonsCount={top.p.done}
                  totalLessonsCount={top.p.total}
                />
              )}

              <div className="space-y-8">
                {/* In Progress Courses (State B) */}
                <section aria-labelledby="in-progress-heading">
                  <div className="flex items-end justify-between pb-1">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="grid h-9 w-9 place-items-center rounded-full bg-[oklch(0.93_0.04_258)] text-primary"
                      >
                        <GraduationCap className="h-4 w-4" />
                      </span>
                      <h2
                        id="in-progress-heading"
                        className="font-display text-2xl font-bold text-navy sm:text-[28px]"
                      >
                        In Progress Courses
                      </h2>
                    </div>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                      {inProgress.length} {inProgress.length === 1 ? "course" : "courses"}
                    </span>
                  </div>

                  {inProgress.length > 0 ? (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      {inProgress.map(({ c, p, resume }) => (
                        <div
                          key={c.slug}
                          className="group flex items-center gap-4 rounded-[22px] border border-border bg-card p-2 pr-4 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-hover"
                        >
                          <div
                            aria-hidden
                            className={`h-24 w-24 shrink-0 rounded-[16px] ${coursePattern(c.slug)}`}
                          />

                          <div className="min-w-0 flex-1 py-1">
                            <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-primary">
                              {c.category}
                            </p>
                            <Link
                              to="/courses/$slug"
                              params={{ slug: c.slug }}
                              className="font-display mt-0.5 line-clamp-1 text-base font-bold leading-snug text-foreground transition-colors hover:text-primary"
                            >
                              {c.title}
                            </Link>
                            <p className="line-clamp-1 text-xs text-muted-foreground">
                              {c.instructor.name}
                            </p>

                            <div className="mt-2 flex items-center gap-2">
                              <ProgressBar percent={p.percent} />
                              <span className="text-xs font-bold text-foreground">
                                {p.percent}%
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <p className="truncate text-[11px] text-muted-foreground">
                                {p.done} of {p.total} lessons complete
                              </p>
                              <Link
                                to="/learn/$slug/$lessonId"
                                params={{ slug: c.slug, lessonId: resume }}
                                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-navy px-3 text-xs font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                              >
                                <PlayCircle className="h-3.5 w-3.5" />
                                {p.done || lastMap[c.slug] ? "Continue Learning" : "Start Course"}
                              </Link>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-[22px] border border-border bg-[oklch(0.95_0.05_152)] p-6 text-center">
                      <CheckCircle2 className="mx-auto h-8 w-8 text-success" />
                      <p className="mt-2 text-sm font-semibold text-foreground">
                        All enrolled courses are completed!
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Great job! Browse the catalog to start a new course.
                      </p>
                      <Link
                        to="/courses"
                        className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-navy px-5 text-sm font-semibold text-navy-foreground hover:bg-primary"
                      >
                        Explore Catalog
                      </Link>
                    </div>
                  )}
                </section>

                {/* Completed Courses Section (State C) */}
                <section aria-labelledby="completed-heading">
                  <div className="flex items-end justify-between pb-1">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="grid h-9 w-9 place-items-center rounded-full bg-[oklch(0.95_0.07_95)] text-[oklch(0.45_0.12_80)]"
                      >
                        <Award className="h-4 w-4" />
                      </span>
                      <h2
                        id="completed-heading"
                        className="font-display text-2xl font-bold text-navy sm:text-[28px]"
                      >
                        Completed Courses
                      </h2>
                    </div>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                      {done.length} {done.length === 1 ? "course" : "courses"}
                    </span>
                  </div>

                  {done.length > 0 ? (
                    <ul className="mt-4 grid gap-4 sm:grid-cols-2" role="list">
                      {done.map(({ c }) => (
                        <li
                          key={c.slug}
                          className="flex flex-col justify-between rounded-[22px] border border-border bg-card p-4 shadow-card sm:p-5"
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-navy ${coursePattern(c.slug)}`}
                            >
                              <CheckCircle2 className="h-5 w-5 rounded-full bg-white" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="font-display line-clamp-1 text-base font-bold text-foreground">
                                {c.title}
                              </h3>
                              <p className="text-xs text-muted-foreground">{c.instructor.name}</p>
                              <span className="mt-2 inline-block rounded-full bg-[oklch(0.93_0.07_152)] px-2.5 py-0.5 text-[11px] font-semibold text-[oklch(0.42_0.13_152)]">
                                100% Completed • All lessons finished
                              </span>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-end gap-2 text-xs font-semibold">
                            <Link
                              to="/learn/$slug/$lessonId"
                              params={{ slug: c.slug, lessonId: "1-1" }}
                              className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-foreground hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              Review
                            </Link>
                            <Link
                              to="/certificates"
                              className="inline-flex h-9 items-center gap-1 rounded-full bg-navy px-4 text-navy-foreground hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <Award className="h-3.5 w-3.5 text-(--color-gold)" />
                              Certificate
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-4">
                      <FirstCertificateNudge closest={closestToCertificate} />
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar: overview stats, weekly goal, recent activity and quick links */}
        <aside aria-label="Learning overview" className="min-w-0 space-y-6">
          {/* M-2: Statistics */}
          <LearningStats
            enrolledCount={enrolled.length}
            lessonsDoneCount={lessonsDone}
            completedCount={done.length}
            inProgressCount={inProgress.length}
          />

          {enrolled.length > 0 && (
            <>
              {/* M-5: Learning Goals Panel */}
              <LearningGoalsPanel
                totalLessonsDone={lessonsDone}
                completedCoursesCount={done.length}
                nextMilestone={nextMilestone}
              />

              {/* M-4: Learning Activity Panel (State D) */}
              <LearningActivityPanel items={recentActivityItems} />
            </>
          )}

          <QuickLinks hasEnrollments={enrolled.length > 0} />
        </aside>
      </div>
    </div>
  );
}
