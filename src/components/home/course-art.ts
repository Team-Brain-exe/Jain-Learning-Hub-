import type { Course } from "@/data/courses";

/** Homepage-only presentation for courses: a cover pattern and a solid accent colour. */
const PATTERNS = ["pat-python", "pat-dsa", "pat-mern", "pat-ml", "pat-dbms", "pat-git"] as const;
const BY_SLUG: Record<string, (typeof PATTERNS)[number]> = {
  "python-programming-fundamentals": "pat-python",
  "data-structures-and-algorithms": "pat-dsa",
  "mern-full-stack-development": "pat-mern",
  "introduction-to-machine-learning": "pat-ml",
  "database-management-systems": "pat-dbms",
  "git-and-github-for-beginners": "pat-git",
};

const ACCENTS = [
  "var(--h-yel)",
  "var(--h-coral)",
  "var(--h-grn)",
  "var(--h-lav)",
  "oklch(0.68 0.15 262)",
  "var(--h-teal)",
] as const;
const ACCENT_BY_SLUG: Record<string, string> = {
  "python-programming-fundamentals": "var(--h-yel)",
  "database-management-systems": "var(--h-coral)",
  "git-and-github-for-beginners": "var(--h-grn)",
  "introduction-to-machine-learning": "var(--h-lav)",
  "data-structures-and-algorithms": "oklch(0.68 0.15 262)",
  "mern-full-stack-development": "var(--h-teal)",
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Courses published later by creators fall back to a stable pattern picked from the slug. */
export function coursePattern(slug: string): string {
  return BY_SLUG[slug] ?? PATTERNS[hash(slug) % PATTERNS.length]!;
}

export function courseAccent(slug: string): string {
  return ACCENT_BY_SLUG[slug] ?? ACCENTS[hash(slug) % ACCENTS.length]!;
}

export const isStudentCourse = (c: Course) => c.type === "Student Creator";

/** "Associate Professor, Computer Science & Engineering" → "Computer Science & Engineering". */
export function departmentOf(c: Course): string | null {
  if (isStudentCourse(c)) return null;
  const i = c.instructor.role.indexOf(", ");
  return i === -1 ? null : c.instructor.role.slice(i + 2);
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const countWord = (n: number) => WORDS[n] ?? String(n);
export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
