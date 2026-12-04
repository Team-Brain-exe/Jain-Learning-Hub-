import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, ChevronDown, ClipboardCheck, Play, X } from "lucide-react";
import type { Course, FlatLesson } from "@/data/courses";
import { setLessonComplete } from "@/hooks/use-enrollment";

/** Short courses show every section; longer ones open only the current one. */
const OPEN_ALL_MAX_LESSONS = 12;

/** Homepage pastel pairs (tile background, ink, bar) cycled per section. */
const TONES = [
  {
    bg: "bg-[oklch(0.96_0.06_95)]",
    ink: "text-[oklch(0.42_0.1_80)]",
    bar: "bg-[oklch(0.87_0.17_92)]",
  },
  {
    bg: "bg-[oklch(0.94_0.07_152)]",
    ink: "text-[oklch(0.42_0.13_152)]",
    bar: "bg-[oklch(0.72_0.17_152)]",
  },
  { bg: "bg-[oklch(0.96_0.025_258)]", ink: "text-primary", bar: "bg-primary" },
  {
    bg: "bg-[oklch(0.9_0.06_295)]",
    ink: "text-[oklch(0.32_0.05_295)]",
    bar: "bg-[oklch(0.82_0.1_295)]",
  },
  {
    bg: "bg-[oklch(0.9_0.07_35)]",
    ink: "text-[oklch(0.32_0.05_35)]",
    bar: "bg-[oklch(0.76_0.14_35)]",
  },
  {
    bg: "bg-[oklch(0.92_0.06_200)]",
    ink: "text-[oklch(0.35_0.07_200)]",
    bar: "bg-[oklch(0.8_0.11_200)]",
  },
] as const;

/** Collapsible curriculum with per-lesson completion checkboxes. */
export function CourseContent({
  course,
  lessons,
  currentId,
  completed,
  hasQuiz,
  onClose,
}: {
  course: Course;
  lessons: FlatLesson[];
  currentId: string;
  completed: string[];
  hasQuiz: boolean;
  onClose?: () => void;
}) {
  const currentModule = lessons.find((l) => l.id === currentId)?.moduleIndex ?? 0;
  const [open, setOpen] = useState<number[]>(() =>
    lessons.length <= OPEN_ALL_MAX_LESSONS ? course.modules.map((_, i) => i) : [currentModule],
  );
  const doneCount = lessons.filter((l) => completed.includes(l.id)).length;
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const percent = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;

  // Opening a lesson in another module expands that module.
  useEffect(() => {
    setOpen((o) => (o.includes(currentModule) ? o : [...o, currentModule]));
  }, [currentModule]);

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-base font-bold text-navy">Course content</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {course.modules.length} sections · {lessons.length} lessons · {totalMinutes} min
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close course content"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {course.modules.map((m, mi) => {
          const isOpen = open.includes(mi);
          const tone = TONES[mi % TONES.length]!;
          const mLessons = lessons.filter((l) => l.moduleIndex === mi);
          const mDone = mLessons.filter((l) => completed.includes(l.id)).length;
          const mMinutes = mLessons.reduce((sum, l) => sum + l.minutes, 0);
          return (
            <section key={m.title} className="overflow-hidden rounded-2xl border border-border">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? open.filter((x) => x !== mi) : [...open, mi])}
                className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-muted/60"
              >
                <span
                  aria-hidden
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold ${tone.bg} ${tone.ink}`}
                >
                  {mi + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{m.title}</span>
                  <span className="mt-1.5 flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                      <span
                        className={`block h-full rounded-full ${tone.bar}`}
                        style={{
                          width: `${mLessons.length ? (mDone / mLessons.length) * 100 : 0}%`,
                        }}
                      />
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                      {mDone}/{mLessons.length} · {mMinutes} min
                    </span>
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition ${isOpen ? "rotate-180" : ""}`}
                />
              </button>

              {isOpen && (
                <ul className="border-t border-border py-1">
                  {mLessons.map((l) => {
                    const current = l.id === currentId;
                    const done = completed.includes(l.id);
                    return (
                      <li
                        key={l.id}
                        className={`relative flex items-center gap-3 px-3 py-2 ${current ? "bg-[oklch(0.96_0.025_258)]" : "hover:bg-muted/50"}`}
                      >
                        {current && (
                          <span
                            aria-hidden
                            className="absolute inset-y-1 left-0 w-1 rounded-r-full bg-navy"
                          />
                        )}
                        <span className="relative grid h-6 w-6 shrink-0 place-items-center">
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => setLessonComplete(course.slug, l.id, !done)}
                            aria-label={`Mark ${l.title} complete`}
                            className="peer absolute inset-0 z-10 cursor-pointer opacity-0"
                          />
                          <span
                            aria-hidden
                            className={`grid h-6 w-6 place-items-center rounded-full border-2 transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                              done
                                ? "border-[oklch(0.72_0.17_152)] bg-[oklch(0.72_0.17_152)] text-white"
                                : current
                                  ? "border-navy bg-navy text-white"
                                  : "border-border bg-card text-transparent peer-hover:border-[oklch(0.72_0.17_152)] peer-hover:text-[oklch(0.72_0.17_152)]"
                            }`}
                          >
                            {current && !done ? (
                              <Play className="ml-px h-3 w-3 fill-current" />
                            ) : (
                              <Check className="h-3.5 w-3.5" strokeWidth={3} />
                            )}
                          </span>
                        </span>
                        <Link
                          to="/learn/$slug/$lessonId"
                          params={{ slug: course.slug, lessonId: l.id }}
                          aria-current={current ? "page" : undefined}
                          className="flex min-w-0 flex-1 items-center gap-2 text-sm"
                        >
                          <span
                            className={`min-w-0 flex-1 truncate ${current ? "font-semibold text-navy" : done ? "text-muted-foreground" : ""}`}
                          >
                            {l.index + 1}. {l.title}
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {l.minutes}m
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <div className="shrink-0 space-y-3 border-t border-border bg-card p-4">
        <div>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-foreground">
              {doneCount} of {lessons.length} lessons complete
            </span>
            <span className="font-semibold text-navy">{percent}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-[oklch(0.72_0.17_152)] transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
        {hasQuiz && (
          <Link
            to="/learn/$slug/quiz"
            params={{ slug: course.slug }}
            className="flex items-center justify-center gap-2 rounded-full bg-navy px-3 py-2.5 text-sm font-semibold text-navy-foreground hover:bg-primary"
          >
            <ClipboardCheck className="h-4 w-4" /> Take final assessment
          </Link>
        )}
      </div>
    </div>
  );
}
