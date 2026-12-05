import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useAllCourses } from "@/data/platform";
import { capitalise, countWord, coursePattern, isStudentCourse } from "./course-art";
import { useAutoplay, useInView, useMotion } from "./motion-hooks";

const arrowBtn =
  "grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-foreground transition hover:bg-(--h-blue-xl) focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary";

/**
 * A fanned stack of every course. One card is in front; arrows, subject pills, ←/→ keys
 * and a horizontal swipe change it; clicking a card behind brings it forward. Only the
 * front card renders a link, so keyboard focus never lands on a hidden card.
 * It auto-advances while visible and untouched; hover, focus, any interaction or the
 * pause button stops it.
 */
export function FeaturedCourseSection() {
  const all = useAllCourses();
  const [front, setFront] = useState(0);
  const swipeX = useRef<number | null>(null);
  const n = all.length;
  // relative moves read the latest index, so quick repeated presses each count
  const step = (delta: number) =>
    setFront((f) => (((Math.min(f, Math.max(n - 1, 0)) + delta) % n) + n) % n);

  // autoplay: runs only while on screen, not hovered/focused, motion allowed, and untouched
  const { still } = useMotion();
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const visible = useInView(stage, { once: false, threshold: 0.4 });
  const auto = playing && !held && visible && !still && n > 1;
  useAutoplay(auto, 4500, () => step(1));

  if (n === 0) return null;
  const current = Math.min(front, n - 1);
  const go = (i: number) => setFront(((i % n) + n) % n);
  // any deliberate interaction hands control to the visitor
  const user = (fn: () => void) => () => {
    setPlaying(false);
    fn();
  };

  const faculty = all.filter((c) => !isStudentCourse(c)).length;
  const students = n - faculty;
  const subjects = [...new Set(all.map((c) => c.category))];
  const pills = [
    ...subjects.map((s) => ({ label: s, index: all.findIndex((c) => c.category === s) })),
    ...(students ? [{ label: "Student-made", index: all.findIndex(isStudentCourse) }] : []),
  ];

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") user(() => step(-1))();
    if (e.key === "ArrowRight") user(() => step(1))();
  };
  const onPointerDown = (e: PointerEvent) => (swipeX.current = e.clientX);
  const onPointerUp = (e: PointerEvent) => {
    if (swipeX.current === null) return;
    const dx = e.clientX - swipeX.current;
    swipeX.current = null;
    if (Math.abs(dx) > 40) user(() => step(dx < 0 ? 1 : -1))();
  };

  return (
    <section
      id="courses"
      aria-labelledby="home-courses-title"
      className="home-dots mt-10 pb-16 pt-24"
    >
      <div className="mx-auto max-w-[1240px] px-6 text-center">
        <h2
          id="home-courses-title"
          className="font-display mx-auto max-w-[16ch] text-[clamp(36px,4.6vw,60px)] font-bold leading-[1.02]"
        >
          {capitalise(countWord(n))} courses. Every one taught by someone you can find on campus.
        </h2>
        <p className="mx-auto mt-4 max-w-[520px] text-[17px] text-muted-foreground">
          {capitalise(countWord(faculty))} by faculty
          {students > 0 && `, ${countWord(students)} by senior students and reviewed by faculty`}.
        </p>
      </div>

      <div
        ref={stage}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        role="region"
        aria-roledescription="carousel"
        aria-label="Courses"
        tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        className="relative mt-10 h-[580px] touch-pan-y focus-visible:outline-3 focus-visible:outline-offset-[-6px] focus-visible:outline-primary sm:h-[620px]"
      >
        {all.map((c, i) => {
          let d = i - current;
          if (d > n / 2) d -= n;
          if (d < -n / 2) d += n;
          const ad = Math.abs(d);
          const isFront = d === 0;
          return (
            <article
              key={c.slug}
              aria-hidden={!isFront}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}: ${c.title}`}
              onClick={isFront ? undefined : user(() => go(i))}
              className={`absolute left-1/2 top-[30px] w-[280px] rounded-[18px] border border-border bg-card p-2 shadow-[0_2px_6px_oklch(0.3_0.05_258/0.06),0_24px_60px_oklch(0.3_0.05_258/0.1)] transition-[transform,opacity,filter] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] sm:w-[340px] ${isFront ? "" : "cursor-pointer"}`}
              style={{
                transform: `translateX(calc(-50% + ${d * 300}px)) translateY(${isFront ? -10 : 40 + ad * 10}px) rotate(${isFront ? -3 : d * 1.5}deg) scale(${isFront ? 1.04 : 0.94})`,
                opacity: ad > 2 ? 0 : ad === 2 ? 0.35 : ad === 1 ? 0.75 : 1,
                filter: `saturate(${isFront ? 1 : 0.3})`,
                zIndex: 10 - ad,
              }}
            >
              <div
                aria-hidden
                className={`h-[150px] rounded-xl sm:h-[190px] ${coursePattern(c.slug)}`}
              />
              <div className="px-3.5 pb-3 pt-4 text-left">
                <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                  <span className="rounded-full bg-(--h-blue-xl) px-2.5 py-1 text-primary">
                    {c.level} · {c.weeks} weeks
                  </span>
                  {isStudentCourse(c) && (
                    <span className="rounded-full bg-(--h-grn-l) px-2.5 py-1 text-[oklch(0.4_0.12_152)]">
                      Faculty reviewed
                    </span>
                  )}
                </div>
                <h3 className="font-display mt-3 text-[22px] font-bold leading-tight">{c.title}</h3>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {c.description}
                </p>
                <div className="mt-3.5 border-t border-border pt-3">
                  <p className="text-sm font-semibold">{c.instructor.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{c.instructor.role}</p>
                </div>
                {isFront && (
                  <Link
                    to="/courses/$slug"
                    params={{ slug: c.slug }}
                    className="mt-3.5 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary text-[15px] font-semibold text-primary-foreground transition hover:bg-navy focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--h-yel)"
                  >
                    View course<span className="sr-only">: {c.title}</span>
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 px-4">
        <button
          type="button"
          aria-label="Previous course"
          onClick={user(() => step(-1))}
          className={arrowBtn}
        >
          <ChevronLeft className="h-[18px] w-[18px]" />
        </button>
        <div
          role="group"
          aria-label="Jump to a subject"
          className="inline-flex flex-wrap justify-center gap-1 rounded-[24px] border border-border bg-card p-1.5 shadow-[0_6px_24px_oklch(0.3_0.05_258/0.08)]"
        >
          {pills.map((p) => {
            const fc = all[current]!;
            const on = p.label === "Student-made" ? isStudentCourse(fc) : fc.category === p.label;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={user(() => go(p.index))}
                className={`h-[38px] rounded-full px-4 text-sm font-medium transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? "bg-primary text-primary-foreground" : "hover:bg-(--h-blue-xl)"}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label="Next course"
          onClick={user(() => step(1))}
          className={arrowBtn}
        >
          <ChevronRight className="h-[18px] w-[18px]" />
        </button>
        {!still && (
          <button
            type="button"
            aria-label={playing ? "Pause automatic rotation" : "Start automatic rotation"}
            onClick={() => setPlaying((p) => !p)}
            className={arrowBtn}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
        )}
      </div>
      {/* announce changes the visitor makes, not every automatic step */}
      <p className="sr-only" aria-live={auto ? "off" : "polite"}>
        Showing {all[current]!.title}
      </p>
      <div className="mt-6 flex justify-center">
        <Link
          to="/courses"
          className="inline-flex h-12 items-center gap-2 rounded-full border-[1.5px] border-border bg-card px-6 text-[15px] font-semibold text-foreground transition hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary"
        >
          View all courses <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
