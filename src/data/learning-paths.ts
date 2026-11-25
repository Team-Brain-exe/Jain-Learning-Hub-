import type { Course } from "@/data/courses";

/**
 * Suggested orders for taking courses that already exist on the hub.
 * These are suggestions, not official university programmes. Paths reference course
 * slugs only, so titles, weeks and instructors always come from the course data.
 */
export interface LearningPath {
  id: string;
  name: string;
  outcome: string;
  courseSlugs: string[];
}

export const learningPaths: LearningPath[] = [
  {
    id: "foundations",
    name: "Foundations",
    outcome:
      "Keep your code under version control, write structured Python programs, then design and query a relational database.",
    courseSlugs: [
      "git-and-github-for-beginners",
      "python-programming-fundamentals",
      "database-management-systems",
    ],
  },
  {
    id: "towards-ml",
    name: "Towards ML",
    outcome:
      "Go from your first Python program to training and evaluating regression and classification models.",
    courseSlugs: ["python-programming-fundamentals", "introduction-to-machine-learning"],
  },
  {
    id: "placement-prep",
    name: "Placement prep",
    outcome:
      "Get fluent in one language, then analyse complexity and solve interview-style problems on trees and graphs.",
    courseSlugs: ["python-programming-fundamentals", "data-structures-and-algorithms"],
  },
];

/** The path's courses in order. A slug with no matching course is skipped rather than shown broken. */
export function resolvePath(path: LearningPath, all: Course[]): Course[] {
  return path.courseSlugs.flatMap((slug) => all.find((c) => c.slug === slug) ?? []);
}

/* ---------- dates: whole days in UTC so time zones never shift a course by a day ---------- */
const DAY_MS = 86_400_000;

export function isoToDay(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(y!, m! - 1, d!) / DAY_MS);
}

export function dayToIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** The next Monday strictly after `today` (a Monday rolls to the following week). */
export function nextMonday(today: Date): string {
  const t = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY_MS);
  const dow = (new Date(t * DAY_MS).getUTCDay() + 6) % 7; // 0 = Monday
  return dayToIso(t + (7 - dow));
}

export interface PlannedCourse {
  course: Course;
  /** inclusive ISO dates */
  start: string;
  end: string;
}

/** Lays courses back to back from `startIso`, each lasting exactly `weeks × 7` days. */
export function planCourses(courses: Course[], startIso: string): PlannedCourse[] {
  let cursor = isoToDay(startIso);
  return courses.map((course) => {
    const a = cursor;
    const b = a + course.weeks * 7 - 1;
    cursor = b + 1;
    return { course, start: dayToIso(a), end: dayToIso(b) };
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "30 Nov" or, with `withYear`, "Sun 7 Mar 2027". */
export function formatDay(iso: string, withYear = false): string {
  const d = new Date(isoToDay(iso) * DAY_MS);
  const base = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return withYear ? `${DOW[d.getUTCDay()]} ${base} ${d.getUTCFullYear()}` : base;
}
