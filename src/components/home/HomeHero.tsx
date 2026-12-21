import { Link } from "@tanstack/react-router";
import { SearchBox } from "@/components/layout/SiteHeader";

/* Pattern tiles down both edges of the panel; a few cells stay empty for rhythm. Static. */
const TILE_PATTERNS = ["pat-python", "pat-dsa", "pat-mern", "pat-git", "pat-dbms", "pat-ml"];
const EMPTY = new Set(["2,1", "1,3", "8,2", "7,5", "2,4", "7,3"]);
const TILES = [1, 2, 7, 8].flatMap((col) =>
  [1, 2, 3, 4, 5].filter((row) => !EMPTY.has(`${col},${row}`)).map((row) => ({ col, row })),
);

export function HomeHero() {
  return (
    <section
      aria-labelledby="home-hero-title"
      className="relative isolate mx-2 mt-2 min-h-[640px] overflow-hidden rounded-[22px] bg-primary text-primary-foreground sm:mx-4 sm:mt-4 sm:min-h-[720px] sm:rounded-[28px]"
    >
      <div
        aria-hidden
        className="absolute -inset-4 -z-10 grid grid-cols-8 grid-rows-5 gap-2.5 p-6 opacity-25 lg:opacity-100"
      >
        {TILES.map((t, i) => (
          <span
            key={`${t.col}-${t.row}`}
            className={`rounded-[20px] ${TILE_PATTERNS[(i * 5 + t.col) % TILE_PATTERNS.length]}`}
            style={{ gridColumn: t.col, gridRow: t.row }}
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
          Learn from the people who teach you.
        </h1>
        <p className="mx-auto mt-7 max-w-[460px] text-lg leading-relaxed opacity-95">
          Courses by your faculty, and by seniors whose work faculty have reviewed.
        </p>
        <div className="mx-auto mt-9 max-w-[560px] text-left text-foreground [&_form]:shadow-[0_10px_40px_oklch(0.25_0.1_258/0.25)]">
          <SearchBox size="lg" />
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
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
    </section>
  );
}
