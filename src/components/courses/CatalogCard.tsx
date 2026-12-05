import { Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, Clock, Star, Users } from "lucide-react";
import type { Course } from "@/data/courses";
import { courseAccent, coursePattern, isStudentCourse } from "@/components/home/course-art";

/**
 * Catalogue card in the homepage style: a pastel cover pattern, pill chips and a display title.
 * Needs to render inside a `.home` scope (home.css) for the pattern colours.
 */
export function CatalogCard({ course }: { course: Course }) {
  const student = isStudentCourse(course);
  return (
    <Link
      to="/courses/$slug"
      params={{ slug: course.slug }}
      className="group flex h-full flex-col rounded-[22px] border border-border bg-card p-2 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div className={`relative h-40 overflow-hidden rounded-[16px] ${coursePattern(course.slug)}`}>
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-navy shadow-sm">
            {course.category}
          </span>
          <span className="rounded-full bg-navy px-2.5 py-1 text-[11px] font-semibold text-navy-foreground">
            {course.level}
          </span>
        </div>
        {student && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-(--h-yel) px-2.5 py-1 text-[11px] font-bold text-navy shadow-sm">
            <BadgeCheck className="h-3.5 w-3.5" /> Faculty reviewed
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3 pt-4">
        <h3 className="font-display text-[21px] font-bold leading-[1.15] text-foreground transition group-hover:text-primary sm:min-h-[2lh]">
          {course.title}
        </h3>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: courseAccent(course.slug) }}
          />
          <span className="truncate">{course.instructor.name}</span>
        </p>
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-foreground/75 sm:min-h-[2lh]">
          {course.description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <div className="flex items-center gap-3 whitespace-nowrap text-xs font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {course.weeks > 0 ? `${course.weeks} wk` : "Self-paced"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-warning text-warning" />
              {course.rating || "New"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              <span>{course.learners.toLocaleString()}</span>
            </span>
          </div>
          <span
            aria-hidden
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-primary transition group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}
