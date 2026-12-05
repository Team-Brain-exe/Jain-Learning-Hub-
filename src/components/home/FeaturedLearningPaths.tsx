import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type FullCalendar from "@fullcalendar/react";
import { useAllCourses } from "@/data/platform";
import {
  formatDay,
  learningPaths,
  nextMonday,
  planCourses,
  resolvePath,
} from "@/data/learning-paths";
import { courseAccent } from "./course-art";

// FullCalendar only loads in the browser, after the page has mounted.
const TermCalendar = lazy(() => import("./TermCalendar"));

const navBtn =
  "grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-foreground transition hover:bg-(--h-blue-xl) focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary";

/**
 * Suggested learning paths laid onto a real calendar. The visitor picks a path and a start
 * date; each course occupies exactly its number of weeks. It's a personal plan, not a timetable.
 */
export function FeaturedLearningPaths() {
  const all = useAllCourses();
  const paths = learningPaths
    .map((p) => ({ ...p, courses: resolvePath(p, all) }))
    .filter((p) => p.courses.length > 0);
  const [pathId, setPathId] = useState(paths[0]?.id);
  // Dates depend on the visitor's clock, so they're only filled in after mount (no hydration mismatch).
  const [start, setStart] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const calRef = useRef<FullCalendar>(null);

  useEffect(() => {
    const now = new Date();
    setStart(nextMonday(now));
    setToday(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    );
  }, []);

  const path = paths.find((p) => p.id === pathId) ?? paths[0];
  useEffect(() => {
    if (start) calRef.current?.getApi().gotoDate(start);
  }, [start, pathId]);
  if (!path) return null;

  const plan = start ? planCourses(path.courses, start) : null;
  const total = path.courses.reduce((n, c) => n + c.weeks, 0);
  const colourVars = Object.fromEntries(
    path.courses.map((c, i) => [`--hc-${i}`, courseAccent(c.slug)]),
  ) as CSSProperties;

  return (
    <section
      id="paths"
      aria-labelledby="home-planner-title"
      className="scroll-mt-24 bg-linear-to-b from-background to-(--h-blue-xl) pb-28 pt-10"
    >
      <div className="mx-auto max-w-[1240px] px-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-[620px]">
            <h2
              id="home-planner-title"
              className="font-display text-[clamp(34px,4.4vw,56px)] font-bold leading-[1.02]"
            >
              Plan your term.
            </h2>
            <p className="mt-3.5 text-[17px] leading-relaxed text-muted-foreground">
              Pick a suggested path and a start date. The calendar lays each course over its real
              number of weeks. Your plan, not a university timetable; paths are suggestions, not
              official programmes.
            </p>
          </div>
          <div className="flex flex-wrap items-stretch gap-3">
            <label className="inline-flex h-[50px] items-center gap-2.5 rounded-full border border-border bg-card pl-[18px] pr-2 text-sm font-medium">
              <CalendarDays aria-hidden className="h-[18px] w-[18px]" />
              Start
              <input
                type="date"
                value={start ?? ""}
                onChange={(e) => e.target.value && setStart(e.target.value)}
                className="h-[38px] rounded-full bg-(--h-blue-xl) px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </label>
            <div
              className="flex flex-col justify-center rounded-[22px] bg-navy px-[22px] py-2 text-navy-foreground"
              aria-live="polite"
            >
              <span className="text-xs opacity-75">You’d finish on</span>
              <span className="font-display text-[22px] font-bold tabular-nums">
                {plan ? formatDay(plan.at(-1)!.end, true) : "—"}
              </span>
            </div>
          </div>
        </div>

        <div
          role="group"
          aria-label="Choose a learning path"
          className="mt-7 inline-flex flex-wrap gap-1 rounded-[28px] border border-border bg-card p-1.5"
        >
          {paths.map((p) => {
            const on = p.id === path.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPathId(p.id)}
                className={`h-11 rounded-full px-5 text-[15px] font-medium transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? "bg-primary text-primary-foreground" : "hover:bg-(--h-blue-xl)"}`}
              >
                {p.name}{" "}
                <span className="font-normal tabular-nums">
                  · {p.courses.reduce((n, c) => n + c.weeks, 0)} wk
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3.5 max-w-[720px] text-base leading-relaxed">{path.outcome}</p>

        <ol className="mt-5 flex flex-col gap-1.5 md:flex-row">
          {path.courses.map((c, i) => (
            <li key={c.slug} className="min-w-0" style={{ flex: `${c.weeks} 1 0` }}>
              <Link
                to="/courses/$slug"
                params={{ slug: c.slug }}
                className="flex h-full items-center gap-3.5 rounded-2xl border border-border bg-card px-4 py-3.5 transition hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span
                  aria-hidden
                  className="tex-1 h-14 w-14 shrink-0 rounded-[14px]"
                  style={{ backgroundColor: courseAccent(c.slug) }}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold tabular-nums text-muted-foreground">
                    {plan
                      ? `${formatDay(plan[i]!.start)} – ${formatDay(plan[i]!.end)}`
                      : `Step ${i + 1}`}
                  </span>
                  <span className="font-display mt-1 block text-lg font-bold leading-tight tracking-[-0.02em] text-foreground">
                    {c.title}
                  </span>
                  <span className="mt-1 block text-[13px] text-muted-foreground">
                    {c.weeks} weeks · {c.instructor.name}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>

        <div className="mt-5 rounded-[22px] border border-border bg-card p-4 sm:p-[26px]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex flex-wrap items-center gap-x-[18px] gap-y-2 text-[13px] font-semibold">
              {path.courses.map((c) => (
                <span key={c.slug} className="inline-flex items-center gap-2">
                  <i
                    aria-hidden
                    className="inline-block h-3.5 w-3.5 rounded"
                    style={{ background: courseAccent(c.slug) }}
                  />
                  {c.title}
                </span>
              ))}
              <span className="font-normal text-muted-foreground">
                · each tile is a day · {total} weeks in all
              </span>
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                aria-label="Earlier months"
                onClick={() => calRef.current?.getApi().prev()}
                className={navBtn}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Later months"
                onClick={() => calRef.current?.getApi().next()}
                className={navBtn}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="home-cal min-h-[300px]" style={colourVars}>
            {plan && today ? (
              <Suspense fallback={<CalendarSkeleton />}>
                {/* re-mounting on change replays the tile pop-in */}
                <TermCalendar
                  key={`${path.id}-${start}`}
                  ref={calRef}
                  ranges={plan}
                  startIso={start!}
                  todayIso={today}
                />
              </Suspense>
            ) : (
              <CalendarSkeleton />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function CalendarSkeleton() {
  return <div aria-hidden className="h-[300px] animate-pulse rounded-2xl bg-(--h-blue-xl)" />;
}
