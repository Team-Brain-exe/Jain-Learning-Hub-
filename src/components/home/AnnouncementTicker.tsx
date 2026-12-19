import { categories } from "@/data/courses";
import { useAllCourses } from "@/data/platform";

/** Yellow scrolling strip above the hero. Pauses on hover/focus; wraps statically for reduced motion. */
export function AnnouncementTicker() {
  const all = useAllCourses();
  const subjects = categories.filter((c) => all.some((x) => x.category === c.name)).length;
  const items = [
    "Student creators: submit your course for faculty review",
    "New: plan your term with suggested learning paths",
    `${all.length} courses across ${subjects} subjects`,
    "Every student-made course is reviewed by faculty before it’s published",
  ];
  const row = (copy: boolean) =>
    items.map((t) => (
      <span
        key={`${copy}-${t}`}
        aria-hidden={copy || undefined}
        className={`inline-flex items-center gap-7 px-7 ${copy ? "home-marquee-copy" : ""}`}
      >
        {t}
        <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-navy" />
      </span>
    ));
  return (
    <div
      role="region"
      aria-label="Announcements"
      className="home-marquee mx-2 mt-2 h-[38px] rounded-t-[28px] bg-(--h-yel) text-[13px] font-semibold leading-[38px] text-foreground sm:mx-4 sm:mt-4"
      style={{ ["--marquee-duration" as string]: "38s" }}
    >
      <div className="home-marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
