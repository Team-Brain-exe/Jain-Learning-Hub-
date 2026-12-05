import { Link } from "@tanstack/react-router";
import { Clock, Star, Users } from "lucide-react";
import type { Course } from "@/data/courses";

export function LevelBadge({ level }: { level: string }) {
  return <span className="text-xs font-semibold tracking-wide text-muted-foreground">{level}</span>;
}

export function CourseCard({ course }: { course: Course }) {
  return (
    <Link
      to="/courses/$slug"
      params={{ slug: course.slug }}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition hover:-translate-y-0.5 hover:shadow-hover"
    >
      <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-muted">
        <span className="absolute left-3 top-3 z-10 rounded-md bg-background/90 px-2 py-0.5 text-[11px] font-semibold text-navy shadow-sm backdrop-blur-xs">
          {course.level}
        </span>
        <img src={course.thumbnail} alt="" loading="lazy" width={1024} height={640} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-primary">{course.category}</span>
          {course.type === "Student Creator" && <span className="text-xs font-medium text-success">Faculty reviewed</span>}
        </div>
        <h3 className="mt-2 line-clamp-2 text-lg sm:min-h-[2lh] font-bold leading-snug text-foreground group-hover:text-primary">{course.title}</h3>
        <p className="mt-1 truncate text-sm text-muted-foreground">{course.instructor.name}</p>
        <p className="mt-3 line-clamp-2 text-sm sm:min-h-[2lh] text-foreground/80">{course.description}</p>
        <div className="mb-5 mt-4 flex items-center gap-4 whitespace-nowrap text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{course.weeks > 0 ? `${course.weeks} weeks` : "Self-paced"}</span>
          <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-warning text-warning" />{course.rating || "New"}</span>
          <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{course.learners.toLocaleString()}</span>
        </div>
        <span className="mt-auto inline-flex h-10 items-center justify-center rounded-md border border-primary text-sm font-semibold text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
          Explore Course
        </span>
      </div>
    </Link>
  );
}
