import { Link } from "@tanstack/react-router";
import { Award, CheckCircle2, Play, Star } from "lucide-react";
import type { Course } from "@/data/courses";

/** Udemy-style card for one of the learner's own courses. */
export function MyCourseCard({
  course,
  percent,
  resumeLessonId,
  started,
}: {
  course: Course;
  percent: number;
  resumeLessonId: string;
  started: boolean;
}) {
  const done = percent >= 100;
  const lesson = { slug: course.slug, lessonId: resumeLessonId };

  return (
    <article className="group flex flex-col">
      <Link
        to="/learn/$slug/$lessonId"
        params={lesson}
        aria-label={`${done ? "Rewatch" : started ? "Resume" : "Start"} ${course.title}`}
        className="relative block aspect-video overflow-hidden rounded-lg border border-border bg-muted"
      >
        <img
          src={course.thumbnail}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span className="absolute inset-0 grid place-items-center bg-navy/0 transition group-hover:bg-navy/45">
          <span className="grid h-12 w-12 scale-90 place-items-center rounded-full bg-white text-navy opacity-0 shadow-lg transition group-hover:scale-100 group-hover:opacity-100">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </span>
        <span className="absolute left-2 top-2 rounded-md bg-background/90 px-2 py-0.5 text-[11px] font-semibold text-navy backdrop-blur-xs">
          {course.category}
        </span>
      </Link>

      <Link
        to="/courses/$slug"
        params={{ slug: course.slug }}
        className="mt-3 line-clamp-2 font-bold leading-snug text-foreground hover:text-primary"
      >
        {course.title}
      </Link>
      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{course.instructor.name}</p>

      <div className="mt-auto pt-3">
        {done ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" /> Completed
            </span>
            <Link
              to="/certificates"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <Award className="h-3.5 w-3.5" /> Certificate
            </Link>
            <Link
              to="/courses/$slug"
              params={{ slug: course.slug }}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <Star className="h-3.5 w-3.5" /> Review
            </Link>
          </div>
        ) : started ? (
          <>
            <div
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${course.title} progress`}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
              {percent}% complete
            </p>
          </>
        ) : (
          <Link
            to="/learn/$slug/$lessonId"
            params={lesson}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Start course
          </Link>
        )}
      </div>
    </article>
  );
}
