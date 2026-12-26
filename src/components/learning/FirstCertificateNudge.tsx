import { Link } from "@tanstack/react-router";
import { ArrowRight, Award, Compass, Quote } from "lucide-react";
import type { Course } from "@/data/courses";
import { coursePattern } from "@/components/home/course-art";

export interface FirstCertificateNudgeProps {
  /** The course nearest to completion, or null when there is nothing in progress. */
  closest: {
    course: Course;
    lessonId: string;
    remainingLessons: number;
    percent: number;
  } | null;
}

/** Shown in place of an empty "Completed courses" list until the first course is finished. */
export function FirstCertificateNudge({ closest }: FirstCertificateNudgeProps) {
  return (
    <section
      aria-label="Your first certificate"
      className="relative overflow-hidden rounded-[22px] border border-border bg-card p-2 shadow-card"
    >
      <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
        {/* a small certificate preview on the course's pattern */}
        <div
          aria-hidden
          className={`relative grid h-36 place-items-center rounded-[16px] sm:h-full sm:min-h-[180px] ${
            closest ? coursePattern(closest.course.slug) : "pat-python"
          }`}
        >
          <div className="w-[78%] -rotate-3 rounded-xl bg-white p-3 text-center shadow-lg">
            <span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-(--h-yel) text-navy">
              <Award className="h-4 w-4" />
            </span>
            <p className="mt-2 text-[9px] font-bold uppercase tracking-[0.14em] text-navy/60">
              Certificate of completion
            </p>
            <span className="mx-auto mt-2 block h-1.5 w-3/4 rounded-full bg-navy/15" />
            <span className="mx-auto mt-1 block h-1.5 w-1/2 rounded-full bg-navy/10" />
          </div>
        </div>

        <div className="px-3 pb-4 sm:py-4 sm:pr-6">
          <Quote aria-hidden className="h-6 w-6 fill-(--h-yel) text-(--h-yel)" />
          <p className="font-display mt-2 text-[clamp(20px,2.2vw,26px)] font-bold leading-[1.15] text-navy">
            Every certificate starts with one finished lesson.
          </p>

          {closest ? (
            <>
              <p className="mt-3 text-sm text-muted-foreground">
                You're{" "}
                <strong className="font-semibold text-foreground">
                  {closest.remainingLessons === 1
                    ? "1 lesson"
                    : `${closest.remainingLessons} lessons`}
                </strong>{" "}
                away from your first certificate in{" "}
                <strong className="font-semibold text-foreground">{closest.course.title}</strong>.
              </p>
              <div className="mt-3 flex items-center gap-3">
                <div
                  role="progressbar"
                  aria-valuenow={closest.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${closest.course.title} progress`}
                  className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-[oklch(0.72_0.17_152)]"
                    style={{ width: `${closest.percent}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-navy">{closest.percent}%</span>
              </div>
              <Link
                to="/learn/$slug/$lessonId"
                params={{ slug: closest.course.slug, lessonId: closest.lessonId }}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Keep going <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm text-muted-foreground">
                Finish every lesson in a course and your certificate will appear here.
              </p>
              <Link
                to="/courses"
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Compass className="h-4 w-4" /> Browse courses
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
