import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronDown, ClipboardCheck, PlayCircle, X } from "lucide-react";
import type { Course, FlatLesson } from "@/data/courses";
import { setLessonComplete } from "@/hooks/use-enrollment";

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
  const [open, setOpen] = useState<number[]>([currentModule]);
  const doneCount = lessons.filter((l) => completed.includes(l.id)).length;
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const percent = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;

  // Opening a lesson in another module expands that module.
  useEffect(() => {
    setOpen((o) => (o.includes(currentModule) ? o : [...o, currentModule]));
  }, [currentModule]);

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-base font-bold">Course content</h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close course content"
            className="grid h-8 w-8 place-items-center rounded-md hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {course.modules.map((m, mi) => {
          const isOpen = open.includes(mi);
          const mLessons = lessons.filter((l) => l.moduleIndex === mi);
          const mDone = mLessons.filter((l) => completed.includes(l.id)).length;
          const mMinutes = mLessons.reduce((sum, l) => sum + l.minutes, 0);
          return (
            <section key={m.title} className="border-b border-border">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? open.filter((x) => x !== mi) : [...open, mi])}
                className="flex w-full items-start justify-between gap-3 bg-muted/60 px-4 py-3 text-left hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold">
                    Section {mi + 1}: {m.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {mDone}/{mLessons.length} · {mMinutes} min
                  </span>
                </span>
                <ChevronDown
                  className={`mt-0.5 h-4 w-4 shrink-0 transition ${isOpen ? "rotate-180" : ""}`}
                />
              </button>

              {isOpen && (
                <ul>
                  {mLessons.map((l) => {
                    const current = l.id === currentId;
                    const done = completed.includes(l.id);
                    return (
                      <li
                        key={l.id}
                        className={`flex items-start gap-3 border-l-[3px] py-2.5 pl-[13px] pr-4 transition-colors ${current ? "border-navy bg-secondary" : "border-transparent hover:bg-muted/60"}`}
                      >
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => setLessonComplete(course.slug, l.id, !done)}
                          aria-label={`Mark ${l.title} complete`}
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                        />
                        <Link
                          to="/learn/$slug/$lessonId"
                          params={{ slug: course.slug, lessonId: l.id }}
                          aria-current={current ? "page" : undefined}
                          className="min-w-0 flex-1 text-sm"
                        >
                          <span className={`block ${current ? "font-semibold text-primary" : ""}`}>
                            {l.index + 1}. {l.title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <PlayCircle className="h-3.5 w-3.5" /> {l.minutes} min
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
            <span className="text-muted-foreground">{totalMinutes} min total</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-navy transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
        {hasQuiz && (
          <div>
            <Link
              to="/learn/$slug/quiz"
              params={{ slug: course.slug }}
              className="flex items-center justify-center gap-2 rounded-md bg-navy px-3 py-2.5 text-sm font-semibold text-navy-foreground hover:bg-navy/90"
            >
              <ClipboardCheck className="h-4 w-4" /> Take final assessment
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
