import { Link } from "@tanstack/react-router";
import { PlayCircle } from "lucide-react";
import type { Course } from "@/data/courses";

/** Compact "continue where you left off" row for the most recent unfinished course. */
export function ResumeStrip({
  course,
  lessonId,
  lessonTitle,
  percent,
}: {
  course: Course;
  lessonId: string;
  lessonTitle?: string | undefined;
  percent: number;
}) {
  return (
    <section aria-label="Continue where you left off">
      <h2 className="text-lg font-bold tracking-tight">Continue where you left off</h2>
      <div className="mt-3 flex items-center gap-4 rounded-lg border border-border bg-card p-3 shadow-card sm:p-4">
        <img
          src={course.thumbnail}
          alt=""
          className="hidden aspect-video w-36 shrink-0 rounded-md object-cover sm:block"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{course.title}</p>
          {lessonTitle && (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">{`Next: ${lessonTitle}`}</p>
          )}
          <div className="mt-2 flex items-center gap-3">
            <div
              className="h-1.5 max-w-xs flex-1 overflow-hidden rounded-full bg-muted"
              aria-hidden
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
            <span className="shrink-0 text-xs font-semibold text-muted-foreground">{percent}%</span>
          </div>
        </div>
        <Link
          to="/learn/$slug/$lessonId"
          params={{ slug: course.slug, lessonId }}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-navy-foreground hover:bg-navy/90"
        >
          <PlayCircle className="h-4 w-4" />
          <span className="hidden sm:inline">Resume</span>
          <span className="sr-only sm:hidden">Resume</span>
        </Link>
      </div>
    </section>
  );
}
