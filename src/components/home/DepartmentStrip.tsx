import { useAllCourses } from "@/data/platform";
import { coursePattern, departmentOf } from "./course-art";
import { Reveal } from "./motion";

/** The departments faculty courses come from, derived from instructor roles (no invented logos). */
export function DepartmentStrip() {
  const all = useAllCourses();
  const depts = new Map<string, { titles: string[]; slug: string }>();
  for (const c of all) {
    const d = departmentOf(c);
    if (!d) continue;
    const entry = depts.get(d) ?? { titles: [], slug: c.slug };
    entry.titles.push(c.title);
    depts.set(d, entry);
  }
  if (depts.size === 0) return null;

  return (
    <section aria-labelledby="home-depts" className="mx-auto max-w-[1080px] px-6 pt-16 text-center">
      <h2 id="home-depts" className="text-[15px] font-normal text-muted-foreground">
        Courses taught by faculty from{" "}
        {depts.size === 1 ? "one department" : `${depts.size} departments`}
      </h2>
      <ul className="mt-6 grid gap-4 text-left md:grid-cols-3">
        {[...depts].map(([name, { titles, slug }], i) => (
          <Reveal
            as="li"
            delay={i * 90}
            key={name}
            className="flex items-center gap-4 rounded-[20px] border border-border bg-card px-5 py-4 shadow-[0_2px_10px_oklch(0.3_0.05_258/0.05)]"
          >
            <span
              aria-hidden
              className={`h-[52px] w-[52px] shrink-0 rounded-[14px] ${coursePattern(slug)}`}
            />
            <span>
              <span className="font-display block text-lg font-bold">{name}</span>
              <span className="mt-0.5 block text-[13px] text-muted-foreground">
                {titles.join(" · ")}
              </span>
            </span>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
