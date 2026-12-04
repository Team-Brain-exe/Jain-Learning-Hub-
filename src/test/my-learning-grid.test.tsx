import { describe, it, expect } from "vitest";
import { courses, type Course } from "@/data/courses";
import { filterAndSortCourses } from "@/data/learning";

const find = (slug: string) => courses.find((c) => c.slug === slug)!;
const git = find("git-and-github-for-beginners");
const py = find("python-programming-fundamentals");
const dbms = find("database-management-systems");
const item = (c: Course, percent: number) => ({ c, p: { percent } });
const items = [item(py, 10), item(git, 80), item(dbms, 40)];
const titles = (xs: { c: Course }[]) => xs.map((x) => x.c.slug);

describe("filterAndSortCourses", () => {
  it("matches the query ignoring case and spaces", () => {
    const r = filterAndSortCourses(items, { query: "  GIT ", sort: "title", accessed: {} });
    expect(titles(r)).toEqual([git.slug]);
  });

  it("sorts by title A–Z", () => {
    const r = filterAndSortCourses(items, { query: "", sort: "title", accessed: {} });
    expect(r.map((x) => x.c.title)).toEqual(
      [...items.map((x) => x.c.title)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it("sorts by progress, highest first", () => {
    const r = filterAndSortCourses(items, { query: "", sort: "progress", accessed: {} });
    expect(titles(r)).toEqual([git.slug, dbms.slug, py.slug]);
  });

  it("sorts by recently accessed, never-accessed last by title", () => {
    const r = filterAndSortCourses(items, {
      query: "",
      sort: "recent",
      accessed: { [dbms.slug]: 200, [py.slug]: 100 },
    });
    expect(titles(r)).toEqual([dbms.slug, py.slug, git.slug]);
  });

  it("does not mutate its input", () => {
    const copy = [...items];
    filterAndSortCourses(items, { query: "", sort: "progress", accessed: {} });
    expect(items).toEqual(copy);
  });
});
