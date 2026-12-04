import { Link } from "@tanstack/react-router";
import { ArrowLeft, ListVideo } from "lucide-react";
import type { Course } from "@/data/courses";
import { JgiLogo } from "@/components/layout/Brand";
import { ProgressRing } from "./ProgressRing";

/** Slim navy bar that replaces the site header on lesson pages. */
export function PlayerTopBar({
  course,
  percent,
  done,
  total,
  onOpenContent,
}: {
  course: Course;
  percent: number;
  done: number;
  total: number;
  onOpenContent?: (() => void) | undefined;
}) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-navy-foreground/10 bg-navy px-3 text-navy-foreground shadow-sm sm:px-4">
      <Link
        to="/"
        aria-label="JAIN Learning Hub, home"
        className="grid h-9 shrink-0 place-items-center rounded-md bg-white px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        <JgiLogo className="h-6 w-[54px]" />
      </Link>
      <span aria-hidden className="hidden h-6 w-px bg-navy-foreground/25 sm:block" />
      <Link
        to="/courses/$slug"
        params={{ slug: course.slug }}
        className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-gold sm:text-base"
      >
        {course.title}
      </Link>

      <div
        className="flex shrink-0 items-center gap-2 rounded-full sm:bg-navy-foreground/10 sm:py-1 sm:pl-1 sm:pr-3"
        title={`${done} of ${total} lessons complete`}
      >
        <ProgressRing percent={percent} size={32} />
        <span className="hidden leading-tight sm:block">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-navy-foreground/65">
            Your progress
          </span>
          <span className="block text-xs font-semibold">{`${done} of ${total}`}</span>
        </span>
      </div>

      {onOpenContent && (
        <button
          type="button"
          onClick={onOpenContent}
          className="hidden h-9 items-center gap-1.5 rounded-md border border-navy-foreground/30 px-3 text-sm font-semibold hover:bg-navy-foreground/10 lg:inline-flex"
        >
          <ListVideo className="h-4 w-4" /> Course content
        </button>
      )}

      <Link
        to="/my-learning"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-semibold hover:bg-navy-foreground/10"
      >
        <ArrowLeft className="h-4 w-4" />
        <span className="hidden sm:inline">My Learning</span>
        <span className="sr-only sm:hidden">My Learning</span>
      </Link>
    </header>
  );
}
