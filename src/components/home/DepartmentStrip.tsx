import { useAllCourses } from "@/data/platform";
import { coursePattern, departmentOf } from "./course-art";

/** The departments faculty courses come from, derived from instructor roles (no invented logos). */
export function DepartmentStrip() {
  const all = useAllCourses();
  const depts = new Map<string, { slug: string }>();
  for (const c of all) {
    const d = departmentOf(c);
    if (!d) continue;
    if (!depts.has(d)) depts.set(d, { slug: c.slug });
  }
  if (depts.size === 0) return null;

  return (
    <section aria-labelledby="home-depts" className="mx-auto max-w-[1080px] px-6 pt-24 text-center">
      <h2 id="home-depts" className="text-[15px] font-normal text-muted-foreground">
        Courses taught by faculty from{" "}
        {depts.size === 1 ? "one department" : `${depts.size} departments`}
      </h2>
      <ul className="mt-8 grid gap-5 text-left md:grid-cols-3">
        {[...depts].map(([name, { slug }], i) => (
          <li
            key={name}
            className="flex items-center gap-4 rounded-[20px] border border-border bg-card px-6 py-5"
          >
            <span
              aria-hidden
              className={`h-[52px] w-[52px] shrink-0 rounded-[14px] ${coursePattern(slug)}`}
            />
            <span className="font-display text-lg font-bold">{name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
