import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { categories } from "@/data/courses";
import { useAllCourses } from "@/data/platform";
import { CountUp } from "./motion";

type Tone = "blue" | "yel" | "grn" | "out";
const TONE: Record<Tone, string> = {
  blue: "bg-primary text-primary-foreground",
  yel: "bg-(--h-yel) text-foreground",
  grn: "bg-(--h-grn) text-foreground",
  out: "border-[1.5px] border-border bg-card text-foreground",
};

/* Topics people can search for. Each query matches at least one current course (see courses.ts keywords). */
const TOPICS: { label: string; q: string; tone: Tone }[] = [
  { label: "Python", q: "python", tone: "out" },
  { label: "SQL", q: "sql", tone: "yel" },
  { label: "Trees & graphs", q: "trees graphs", tone: "grn" },
  { label: "Regression", q: "regression", tone: "blue" },
  { label: "Version control", q: "version control", tone: "out" },
  { label: "React", q: "react", tone: "out" },
  { label: "Node.js", q: "node", tone: "blue" },
  { label: "MongoDB", q: "mongodb", tone: "yel" },
  { label: "Normalisation", q: "normalisation", tone: "grn" },
  { label: "Algorithms", q: "algorithms", tone: "out" },
  { label: "Classification", q: "classification", tone: "yel" },
  { label: "JavaScript", q: "javascript", tone: "blue" },
  { label: "Interview prep", q: "interview", tone: "grn" },
];

const pill =
  "mr-3 inline-flex h-[46px] shrink-0 items-center whitespace-nowrap rounded-full px-5 font-display text-lg font-medium tracking-[-0.02em] transition hover:brightness-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-14 sm:px-[26px] sm:text-[22px]";

const tallyCell =
  "flex h-full flex-col gap-1.5 px-[18px] py-5 transition-colors hover:bg-(--h-blue-xl) focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-primary";

function MarqueeRow({
  children,
  reverse,
  duration,
}: {
  children: (copy: boolean) => ReactNode;
  reverse?: boolean;
  duration: number;
}) {
  return (
    <div
      className="home-marquee py-1.5"
      data-reverse={reverse || undefined}
      style={{ ["--marquee-duration" as string]: `${duration}s` }}
      // focus stops the row's motion (see home.css); once it has settled, bring the pill into view
      onFocus={(e) => {
        const el = e.target as HTMLElement;
        requestAnimationFrame(() => el.scrollIntoView({ block: "nearest", inline: "nearest" }));
      }}
    >
      <div className="home-marquee-track">
        {children(false)}
        <span aria-hidden className="home-marquee-copy inline-flex">
          {children(true)}
        </span>
      </div>
    </div>
  );
}

/**
 * Scrolling rows of subjects and topics, then an honest tally of all seven subjects:
 * subjects with no course yet say so and point to the creator page.
 */
export function CategoryShowcase() {
  const all = useAllCourses();
  const counted = categories.map((c) => {
    const list = all.filter((x) => x.category === c.name);
    return { ...c, count: list.length, titles: list.map((x) => x.title) };
  });
  const filled = counted.filter((c) => c.count > 0);
  const empty = counted.filter((c) => c.count === 0);

  const subjectPill = (c: (typeof counted)[number], copy: boolean, tone: Tone) =>
    c.count > 0 ? (
      <Link
        key={`${copy}-${c.name}`}
        to="/courses"
        search={{ category: c.name }}
        tabIndex={copy ? -1 : undefined}
        className={`${pill} ${TONE[tone]}`}
      >
        {c.name} · {c.count}
      </Link>
    ) : (
      <Link
        key={`${copy}-${c.name}`}
        to="/become-a-creator"
        tabIndex={copy ? -1 : undefined}
        className={`${pill} ${TONE.out}`}
      >
        {c.name} · teach the first course
      </Link>
    );
  const topicPill = (t: (typeof TOPICS)[number], copy: boolean) => (
    <Link
      key={`${copy}-${t.label}`}
      to="/courses"
      search={{ q: t.q }}
      tabIndex={copy ? -1 : undefined}
      className={`${pill} ${TONE[t.tone]}`}
    >
      {t.label}
    </Link>
  );
  const half = Math.ceil(TOPICS.length / 2);

  return (
    <section aria-labelledby="home-subjects" className="pb-10 pt-20">
      <h2 id="home-subjects" className="sr-only">
        Browse by subject
      </h2>
      <MarqueeRow duration={46}>
        {(copy) => [
          ...filled.slice(0, 2).map((c, i) => subjectPill(c, copy, i ? "out" : "blue")),
          ...TOPICS.slice(0, half).map((t) => topicPill(t, copy)),
        ]}
      </MarqueeRow>
      <MarqueeRow duration={52} reverse>
        {(copy) => [
          ...filled.slice(2).map((c, i) => subjectPill(c, copy, i % 2 ? "out" : "grn")),
          ...TOPICS.slice(half).map((t) => topicPill(t, copy)),
        ]}
      </MarqueeRow>
      {empty.length > 0 && (
        <MarqueeRow duration={40}>
          {(copy) =>
            empty.flatMap((c, i) => [
              subjectPill(c, copy, "out"),
              ...TOPICS.slice(i * 2 + 1, i * 2 + 3).map((t) => topicPill(t, copy)),
            ])
          }
        </MarqueeRow>
      )}

      <div className="px-6">
        <ul className="mx-auto mt-8 grid max-w-[1120px] grid-cols-2 overflow-hidden rounded-[24px] border border-border bg-card lg:grid-cols-7">
          {counted.map((c) => (
            <li
              key={c.name}
              className="border-t border-border first:border-t-0 lg:border-l lg:border-t-0 lg:first:border-l-0 max-lg:[&:nth-child(2)]:border-t-0"
            >
              {c.count ? (
                <Link to="/courses" search={{ category: c.name }} className={tallyCell}>
                  <CountUp
                    value={c.count}
                    className="font-display text-[40px] font-bold leading-none tabular-nums text-primary"
                  />
                  <span className="text-sm font-semibold text-foreground">{c.name}</span>
                  <span className="text-[13px] text-muted-foreground">{c.titles.join(" · ")}</span>
                </Link>
              ) : (
                <Link to="/become-a-creator" className={tallyCell}>
                  <span className="font-display text-[40px] font-bold leading-none tabular-nums text-muted-foreground">
                    0
                  </span>
                  <span className="text-sm font-semibold text-foreground">{c.name}</span>
                  <span className="text-[13px] font-semibold text-primary">
                    Write the first course →
                  </span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
