import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { JgiLogo } from "@/components/layout/Brand";
import { useAllCourses } from "@/data/platform";
import { isStudentCourse } from "@/components/home/course-art";
import { useReducedMotion } from "@/components/home/motion-hooks";

/**
 * One dot per real lesson on the hub — white for faculty courses, yellow for student courses.
 * The dots fill in on load, then a ring wanders between lessons and the caption names it.
 * With reduced motion it shows the filled grid and a fixed caption.
 */
function LessonDots() {
  const courses = useAllCourses();
  const lessons = useMemo(
    () =>
      courses.flatMap((c) =>
        c.modules.flatMap((m) =>
          m.lessons.map((l) => ({
            course: c.title,
            lesson: l.title,
            minutes: l.minutes,
            student: isStudentCourse(c),
          })),
        ),
      ),
    [courses],
  );
  const n = lessons.length;
  const reduced = useReducedMotion();
  const [filled, setFilled] = useState(n);
  const [ring, setRing] = useState(0);

  useEffect(() => {
    if (reduced) return setFilled(n);
    setFilled(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 2;
      setFilled(Math.min(n, i));
      if (i >= n) window.clearInterval(id);
    }, 30);
    return () => window.clearInterval(id);
  }, [reduced, n]);

  useEffect(() => {
    if (reduced || n === 0) return;
    const id = window.setInterval(
      () => setRing((r) => (r + 7 + Math.floor(Math.random() * 11)) % n),
      1900,
    );
    return () => window.clearInterval(id);
  }, [reduced, n]);

  const at = lessons[ring];
  const faculty = lessons.filter((l) => !l.student).length;

  return (
    <div>
      <div aria-hidden className="grid max-w-[460px] grid-cols-12 gap-[clamp(6px,0.9vw,11px)]">
        {lessons.map((l, i) => (
          <span
            key={i}
            className={`aspect-square rounded-full border-[1.5px] transition-all duration-300 ${
              i < filled
                ? l.student
                  ? "border-(--h-yel) bg-(--h-yel)"
                  : "border-white bg-white"
                : "border-white/30"
            } ${i === ring && !reduced ? "scale-125 ring-4 ring-(--h-yel)" : ""}`}
          />
        ))}
      </div>
      <p className="mt-5 text-sm text-white/85">
        <span className="font-display text-lg font-bold text-white tabular-nums">{n}</span> lessons
        across {courses.length} courses
        <span className="mx-2 text-white/40">·</span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-2 w-2 rounded-full bg-white" />
          {faculty} faculty
        </span>
        <span className="mx-1.5" />
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-2 w-2 rounded-full bg-(--h-yel)" />
          {n - faculty} student
        </span>
      </p>
      {at && (
        <p className="mt-1.5 truncate font-mono text-xs text-white/65" aria-live="off">
          → {at.course} · {at.lesson} · {at.minutes} min
        </p>
      )}
    </div>
  );
}

/** Bottom strip: who teaches what, scrolling (static under reduced motion via home.css). */
function CourseTicker() {
  const courses = useAllCourses();
  const row = (copy: boolean) =>
    courses.map((c) => (
      <span
        key={`${copy}-${c.slug}`}
        aria-hidden={copy || undefined}
        className={`inline-flex items-center gap-2.5 px-5 ${copy ? "home-marquee-copy" : ""}`}
      >
        <i
          className={`inline-block h-2 w-2 rounded-full ${isStudentCourse(c) ? "bg-(--h-yel)" : "bg-white"}`}
        />
        <span className="font-semibold text-white">{c.instructor.name}</span>
        <span className="text-white/60">{c.title}</span>
      </span>
    ));
  return (
    <div
      className="home-marquee bg-navy py-3.5 text-sm"
      style={{ ["--marquee-duration" as string]: "60s" }}
    >
      <div className="home-marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/**
 * The blue left half of the split sign-in and register pages: brand pill, floating course
 * tiles, a two-line headline (second line in yellow), live lesson dots (or a page's own
 * `visual`) and the course ticker. Used by sign-in, register and certificate verification.
 * Needs home.css loaded and a `.home` ancestor.
 */
export function AuthShowcase({
  title,
  accent,
  body,
  visual,
}: {
  title: ReactNode;
  accent: ReactNode;
  body: ReactNode;
  /** Replaces the lesson dots. */
  visual?: ReactNode;
}) {
  return (
    <section
      aria-label="About JAIN FET Learning Hub"
      className="relative flex flex-col overflow-hidden bg-primary text-white lg:sticky lg:top-0 lg:h-screen"
    >
      {/* floating course tiles */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
        <div className="home-bob pat-python absolute right-[9%] top-[9%] h-20 w-20 rotate-6 rounded-[18px] shadow-lg" />
        <div className="home-bob pat-git absolute right-[30%] top-[6%] h-12 w-12 -rotate-6 rounded-[14px] shadow-lg [animation-delay:-1.4s]" />
        <div className="home-bob pat-dsa absolute right-[7%] top-[24%] h-14 w-14 -rotate-3 rounded-[14px] shadow-lg [animation-delay:-2.6s]" />
      </div>

      <div className="relative flex flex-1 flex-col px-6 pb-8 pt-6 sm:px-12 sm:pt-10">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-2.5 rounded-full bg-white py-1.5 pl-1.5 pr-4 text-navy shadow-sm transition hover:bg-(--h-yel) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <JgiLogo className="h-9 w-9" />
          <span className="font-display text-sm font-bold">JAIN × Learning Hub</span>
        </Link>

        <div className="mt-auto pt-14">
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            Faculty of Engineering and Technology
          </span>
          <h2 className="font-display mt-4 max-w-lg text-[clamp(40px,5vw,72px)] font-bold leading-[0.95] tracking-tight">
            {title}
            <br />
            <span className="text-(--h-yel)">{accent}</span>
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/80">{body}</p>
          <div className="mt-10 hidden sm:block">
            {visual ?? <LessonDots />}
          </div>
        </div>
      </div>
      <CourseTicker />
    </section>
  );
}
