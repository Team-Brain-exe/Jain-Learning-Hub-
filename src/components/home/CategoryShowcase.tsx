import { Link } from "@tanstack/react-router";
import { categories } from "@/data/courses";
import { useAllCourses } from "@/data/platform";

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
  { label: "SQL", q: "sql", tone: "out" },
  { label: "Trees & graphs", q: "trees graphs", tone: "out" },
  { label: "Regression", q: "regression", tone: "out" },
  { label: "Version control", q: "version control", tone: "out" },
  { label: "React", q: "react", tone: "out" },
  { label: "Node.js", q: "node", tone: "out" },
  { label: "MongoDB", q: "mongodb", tone: "out" },
  { label: "Normalisation", q: "normalisation", tone: "out" },
  { label: "Algorithms", q: "algorithms", tone: "out" },
  { label: "Classification", q: "classification", tone: "out" },
  { label: "JavaScript", q: "javascript", tone: "out" },
  { label: "Interview prep", q: "interview", tone: "out" },
];

const pill =
  "inline-flex h-11 items-center whitespace-nowrap rounded-full px-5 font-display text-base font-medium tracking-[-0.01em] transition hover:brightness-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-12 sm:text-lg";

const tallyCell =
  "flex h-full flex-col gap-2 px-5 py-6 transition-colors hover:bg-(--h-blue-xl) focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-primary";

/**
 * Subject and topic pills, then an honest tally of all seven subjects:
 * subjects with no course yet say so and point to the creator page.
 */
export function CategoryShowcase() {
  const all = useAllCourses();
  const counted = categories.map((c) => {
    const list = all.filter((x) => x.category === c.name);
    return { ...c, count: list.length };
  });
  const filled = counted.filter((c) => c.count > 0);

  const subjectPill = (c: (typeof filled)[number], tone: Tone) => (
    <li key={c.name}>
      <Link to="/courses" search={{ category: c.name }} className={`${pill} ${TONE[tone]}`}>
        {c.name} · {c.count}
      </Link>
    </li>
  );
  const topicPill = (t: (typeof TOPICS)[number]) => (
    <li key={t.label}>
      <Link to="/courses" search={{ q: t.q }} className={`${pill} ${TONE[t.tone]}`}>
        {t.label}
      </Link>
    </li>
  );

  return (
    <section aria-labelledby="home-subjects" className="pt-28">
      <h2 id="home-subjects" className="sr-only">
        Browse by subject
      </h2>
      <ul className="mx-auto flex max-w-[1120px] flex-wrap justify-center gap-3 px-6">
        {filled.map((c, i) => subjectPill(c, i === 0 ? "blue" : "out"))}
        {TOPICS.map(topicPill)}
      </ul>
      <div className="px-6">
        <ul className="mx-auto mt-12 grid max-w-[1120px] grid-cols-2 overflow-hidden rounded-[24px] border border-border bg-card lg:grid-cols-7">
          {counted.map((c) => (
            <li
              key={c.name}
              className="border-t border-border first:border-t-0 lg:border-l lg:border-t-0 lg:first:border-l-0 max-lg:[&:nth-child(2)]:border-t-0"
            >
              {c.count ? (
                <Link to="/courses" search={{ category: c.name }} className={tallyCell}>
                  <span className="font-display text-[40px] font-bold leading-none tabular-nums text-primary">
                    {c.count}
                  </span>
                  <span className="text-sm font-semibold text-foreground">{c.name}</span>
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
