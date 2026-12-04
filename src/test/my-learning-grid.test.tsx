import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type React from "react";
import { courses, type Course } from "@/data/courses";
import { filterAndSortCourses } from "@/data/learning";
import { MyCourseCard } from "@/components/learning/MyCourseCard";
import { ResumeStrip } from "@/components/learning/ResumeStrip";

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@tanstack/react-router");
  return {
    ...actual,
    Link: ({
      to,
      params,
      children,
      ...props
    }: {
      to: string;
      params?: Record<string, string>;
      children: React.ReactNode;
    }) => {
      let href = to;
      Object.entries(params ?? {}).forEach(([k, v]) => (href = href.replace(`$${k}`, v)));
      return (
        <a href={href} {...props}>
          {children}
        </a>
      );
    },
  };
});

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

describe("MyCourseCard", () => {
  it("offers to start a course that has not been opened", () => {
    render(<MyCourseCard course={git} percent={0} resumeLessonId="1-1" started={false} />);
    expect(screen.getByRole("link", { name: /start course/i })).toHaveAttribute(
      "href",
      `/learn/${git.slug}/1-1`,
    );
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows progress for a course in progress", () => {
    render(<MyCourseCard course={git} percent={40} resumeLessonId="2-1" started />);
    expect(screen.getByText("40% complete")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByRole("link", { name: git.title })).toHaveAttribute(
      "href",
      `/courses/${git.slug}`,
    );
    expect(screen.getByRole("link", { name: `Resume ${git.title}` })).toHaveAttribute(
      "href",
      `/learn/${git.slug}/2-1`,
    );
  });

  it("shows completion with certificate and review links", () => {
    render(<MyCourseCard course={git} percent={100} resumeLessonId="1-1" started />);
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Certificate" })).toHaveAttribute(
      "href",
      "/certificates",
    );
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute(
      "href",
      `/courses/${git.slug}`,
    );
    expect(screen.queryByText(/% complete/)).not.toBeInTheDocument();
  });
});

describe("ResumeStrip", () => {
  it("links to the next lesson", () => {
    render(<ResumeStrip course={git} lessonId="2-1" lessonTitle="Commits" percent={20} />);
    expect(screen.getByRole("region", { name: "Continue where you left off" })).toBeInTheDocument();
    expect(screen.getByText("Next: Commits")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /resume/i })).toHaveAttribute(
      "href",
      `/learn/${git.slug}/2-1`,
    );
  });
});
