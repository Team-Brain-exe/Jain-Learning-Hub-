import { Link } from "@tanstack/react-router";
import { Award, Compass, PlayCircle } from "lucide-react";
import type { Course } from "@/data/courses";

export interface LearningWelcomeProps {
  userName?: string | null | undefined;
  topResumable?:
    | {
        course: Course;
        lessonId: string;
        lessonTitle?: string | undefined;
      }
    | null
    | undefined;
  hasEnrollments: boolean;
  completedCoursesCount?: number | undefined;
}

export function LearningWelcome({
  userName,
  topResumable,
  hasEnrollments,
  completedCoursesCount = 0,
}: LearningWelcomeProps) {
  const trimmedName = userName?.trim();
  const firstName = trimmedName ? trimmedName.split(/\s+/)[0] : "Learner";

  return (
    <section
      aria-label="Learner Welcome Banner"
      className="relative overflow-hidden rounded-[28px] bg-primary p-6 text-white sm:p-10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 rotate-6 grid-cols-2 gap-3 opacity-90 xl:grid"
      >
        <div className="pat-python h-28 w-28 rounded-[20px] shadow-lg" />
        <div className="pat-git h-28 w-28 rounded-[20px] shadow-lg" />
        <div className="pat-dsa h-28 w-28 rounded-[20px] shadow-lg" />
        <div className="pat-dbms h-28 w-28 rounded-[20px] shadow-lg" />
      </div>
      <div className="relative flex flex-col gap-6 xl:pr-64">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy">
              Learner Dashboard
            </span>
            <span className="text-xs font-medium text-white/75">JAIN FET Academic Hub</span>
          </div>

          <h1 className="font-display mt-4 break-words text-[clamp(34px,4.6vw,58px)] font-bold leading-[0.98] text-white">
            Welcome back, <span className="text-(--h-yel)">{firstName}</span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
            {hasEnrollments
              ? "Continue your engineering coursework, build verified technical competencies, and stay on track with your academic milestones."
              : "Discover curriculum-aligned engineering courses, enroll with one click, and begin learning at your own pace."}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <span className="text-white/65">Progress is stored locally on this device.</span>
            {completedCoursesCount > 0 && (
              <Link
                to="/certificates"
                className="inline-flex items-center gap-1 rounded-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Award className="h-4 w-4" />
                View {completedCoursesCount} earned{" "}
                {completedCoursesCount === 1 ? "certificate" : "certificates"}
              </Link>
            )}
            {completedCoursesCount === 0 && hasEnrollments && (
              <Link
                to="/certificates"
                className="inline-flex items-center gap-1 rounded-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Award className="h-4 w-4" />
                Certificates directory
              </Link>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {topResumable ? (
            <>
              <Link
                to="/learn/$slug/$lessonId"
                params={{
                  slug: topResumable.course.slug,
                  lessonId: topResumable.lessonId,
                }}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-navy shadow-sm transition hover:bg-(--h-yel) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <PlayCircle className="h-4 w-4" />
                Continue Learning
              </Link>
              <Link
                to="/courses"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/40 px-6 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Compass className="h-4 w-4" />
                Browse Catalog
              </Link>
            </>
          ) : hasEnrollments ? (
            <>
              <Link
                to="/courses"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-navy shadow-sm transition hover:bg-(--h-yel) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Compass className="h-4 w-4" />
                Explore More Courses
              </Link>
              <Link
                to="/certificates"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/40 px-6 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Award className="h-4 w-4" />
                View Certificates
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/courses"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-navy shadow-sm transition hover:bg-(--h-yel) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Compass className="h-4 w-4" />
                Explore Courses
              </Link>
              <Link
                to="/courses/$slug"
                params={{ slug: "python-programming-fundamentals" }}
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/40 px-6 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Try Python Fundamentals
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
