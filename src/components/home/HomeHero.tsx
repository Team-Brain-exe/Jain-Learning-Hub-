import { useRef, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useAllCourses } from "@/data/platform";
import { SearchBox } from "@/components/layout/SiteHeader";
import { capitalise, countWord, coursePattern, isStudentCourse } from "./course-art";
import { useMotion } from "./motion-hooks";

const HEADLINE = "Learn from the people who teach you.".split(" ");

/* Pattern tiles down both edges of the panel; a few cells stay empty for rhythm. */
const TILE_PATTERNS = ["pat-python", "pat-dsa", "pat-mern", "pat-git", "pat-dbms", "pat-ml"];
const EMPTY = new Set(["2,1", "1,3", "8,2", "7,5", "2,4", "7,3"]);
const TILES = [1, 2, 7, 8].flatMap((col) =>
  [1, 2, 3, 4, 5].filter((row) => !EMPTY.has(`${col},${row}`)).map((row) => ({ col, row })),
);

/* Where the instructor chips float: three per side, over the tile columns. */
const CHIP_SPOTS = [
  { left: "3%", top: "26%", rotate: -4, extra: "" },
  { left: "6%", top: "52%", rotate: 3, extra: "max-[1320px]:hidden" },
  { left: "2%", top: "78%", rotate: -2, extra: "" },
  { left: "77%", top: "24%", rotate: 4, extra: "" },
  { left: "76%", top: "50%", rotate: -3, extra: "max-[1320px]:hidden" },
  { left: "78%", top: "78%", rotate: 2, extra: "" },
];

export function HomeHero() {
  const all = useAllCourses();
  // One chip per person, faculty first. Six fit the layout.
  const people = [...all.filter((c) => !isStudentCourse(c)), ...all.filter(isStudentCourse)]
    .filter((c, i, list) => list.findIndex((x) => x.instructor.name === c.instructor.name) === i)
    .slice(0, CHIP_SPOTS.length);
  const faculty = people.filter((c) => !isStudentCourse(c)).length;
  const seniors = people.length - faculty;

  // Pointer parallax: write --px/--py on the section (no re-render); layers move by their own --depth.
  const { still } = useMotion();
  const ref = useRef<HTMLElement>(null);
  const frame = useRef(0);
  const onMove = (e: PointerEvent) => {
    if (still || e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = ((e.clientY - r.top) / r.height) * 2 - 1;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      ref.current?.style.setProperty("--px", x.toFixed(3));
      ref.current?.style.setProperty("--py", y.toFixed(3));
    });
  };
  const onLeave = () => {
    ref.current?.style.setProperty("--px", "0");
    ref.current?.style.setProperty("--py", "0");
  };

  return (
    <section
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      aria-labelledby="home-hero-title"
      className="relative isolate mx-2 min-h-[640px] overflow-hidden rounded-b-[22px] bg-primary text-primary-foreground sm:mx-4 sm:min-h-[720px] sm:rounded-b-[28px]"
    >
      <div
        aria-hidden
        className="home-parallax absolute -inset-4 -z-10 grid grid-cols-8 grid-rows-5 gap-2.5 p-6 opacity-25 lg:opacity-100"
        style={{ ["--depth" as string]: "-14px" }}
      >
        {TILES.map((t, i) => (
          <span
            key={`${t.col}-${t.row}`}
            className={`home-breathe rounded-[20px] ${TILE_PATTERNS[(i * 5 + t.col) % TILE_PATTERNS.length]}`}
            style={{
              gridColumn: t.col,
              gridRow: t.row,
              // tiles arrive in sequence, then breathe out of step with each other
              animationDelay: `${i * 40}ms, ${800 + ((i * 7) % 11) * 380}ms`,
            }}
          />
        ))}
      </div>
      <svg
        aria-hidden
        viewBox="0 0 1440 760"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
      >
        <ellipse
          cx="720"
          cy="330"
          rx="520"
          ry="560"
          fill="none"
          stroke="white"
          strokeOpacity=".35"
          strokeWidth="1.2"
        />
      </svg>

      <div className="relative mx-auto max-w-[760px] px-6 pb-24 pt-20 text-center sm:pb-28 sm:pt-28">
        <p className="text-sm font-semibold opacity-90">
          JAIN (Deemed-to-be University) · Faculty of Engineering and Technology
        </p>
        <h1
          id="home-hero-title"
          className="font-display mx-auto mt-4 max-w-[14ch] text-[clamp(44px,7vw,92px)] font-bold leading-[0.98] [text-shadow:0_2px_30px_oklch(0.3_0.11_258/0.25)]"
        >
          {HEADLINE.map((w, i) => (
            <span key={i}>
              <span className="home-word" style={{ animationDelay: `${120 + i * 70}ms` }}>
                {w}
              </span>{" "}
            </span>
          ))}
        </h1>
        <p className="mx-auto mt-6 max-w-[520px] text-lg leading-relaxed opacity-95">
          {capitalise(countWord(people.length))} people teach on the hub right now.{" "}
          {capitalise(countWord(faculty))} {faculty === 1 ? "is" : "are"} your faculty
          {seniors > 0 &&
            `; ${countWord(seniors)} ${seniors === 1 ? "is a senior whose course" : "are seniors whose courses"} faculty reviewed`}
          .
        </p>
        <div className="mx-auto mt-7 max-w-[560px] text-left text-foreground [&_form]:shadow-[0_10px_40px_oklch(0.25_0.1_258/0.25)]">
          <SearchBox size="lg" />
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Link
            to="/courses"
            className="inline-flex h-12 items-center rounded-full bg-card px-6 text-[15px] font-semibold text-foreground transition hover:-translate-y-px hover:bg-(--h-yel) focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--h-yel)"
          >
            Explore courses
          </Link>
          <Link
            to="/become-a-creator"
            className="inline-flex h-12 items-center rounded-full border border-white/50 bg-white/15 px-6 text-[15px] font-semibold text-white transition hover:-translate-y-px hover:bg-white/25 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--h-yel)"
          >
            Become a course creator
          </Link>
        </div>
      </div>

      {/* after the main content in the DOM so keyboard users reach search and buttons first */}
      <div
        className="home-parallax pointer-events-none absolute inset-0 z-10"
        style={{ ["--depth" as string]: "10px" }}
      >
        {people.map((c, i) => {
          const spot = CHIP_SPOTS[i]!;
          return (
            <Link
              key={c.slug}
              to="/courses/$slug"
              params={{ slug: c.slug }}
              className={`home-bob pointer-events-auto absolute hidden items-center gap-2.5 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-4 text-foreground shadow-[0_10px_30px_oklch(0.3_0.05_258/0.12)] transition-colors hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--h-yel) min-[1181px]:inline-flex ${spot.extra}`}
              style={{
                left: spot.left,
                top: spot.top,
                rotate: `${spot.rotate}deg`,
                animationDelay: `${-i * 0.9}s`,
              }}
            >
              <span
                aria-hidden
                className={`h-[42px] w-[42px] shrink-0 rounded-full outline-2 outline-white ${coursePattern(c.slug)}`}
              />
              <span className="text-left">
                <span className="block text-sm font-bold">{c.instructor.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {c.title}
                  {isStudentCourse(c) ? " · student" : ""}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
