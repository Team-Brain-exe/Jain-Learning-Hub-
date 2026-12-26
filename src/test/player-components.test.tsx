import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import type React from "react";
import { courses, flattenLessons } from "@/data/courses";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => navigate,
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

const setLessonComplete = vi.fn();
vi.mock("@/hooks/use-enrollment", () => ({
  setLessonComplete: (...a: unknown[]) => setLessonComplete(...a),
}));

import { ProgressRing } from "@/components/player/ProgressRing";
import { PlayerTopBar } from "@/components/player/PlayerTopBar";
import { CourseContent } from "@/components/player/CourseContent";

const course = courses[0]!;
const lessons = flattenLessons(course);

beforeEach(() => {
  navigate.mockClear();
  setLessonComplete.mockClear();
});

describe("ProgressRing", () => {
  it("labels the percent", () => {
    render(<ProgressRing percent={30} />);
    expect(screen.getByRole("img", { name: "30% complete" })).toBeInTheDocument();
  });
});

describe("PlayerTopBar", () => {
  it("shows progress and links", () => {
    render(<PlayerTopBar course={course} percent={30} done={3} total={10} />);
    expect(screen.getByText("3 of 10")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: course.title })).toHaveAttribute(
      "href",
      `/courses/${course.slug}`,
    );
    expect(screen.getByRole("link", { name: /my learning/i })).toHaveAttribute(
      "href",
      "/my-learning",
    );
    expect(screen.queryByRole("button", { name: /course content/i })).not.toBeInTheDocument();
  });

  it("offers to reopen course content when a handler is given", () => {
    const open = vi.fn();
    render(<PlayerTopBar course={course} percent={0} done={0} total={10} onOpenContent={open} />);
    fireEvent.click(screen.getByRole("button", { name: /course content/i }));
    expect(open).toHaveBeenCalled();
  });
});

describe("CourseContent", () => {
  const current = lessons[0]!;
  const setup = (completed: string[] = []) =>
    render(
      <CourseContent
        course={course}
        lessons={lessons}
        currentId={current.id}
        completed={completed}
        hasQuiz
      />,
    );

  it("marks the current lesson", () => {
    setup();
    expect(screen.getByRole("link", { name: new RegExp(current.title) })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("toggles completion from the checkbox without navigating", () => {
    setup();
    fireEvent.click(screen.getByRole("checkbox", { name: `Mark ${current.title} complete` }));
    expect(setLessonComplete).toHaveBeenCalledWith(course.slug, current.id, true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("unchecks a completed lesson", () => {
    setup([current.id]);
    const box = screen.getByRole("checkbox", { name: `Mark ${current.title} complete` });
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(setLessonComplete).toHaveBeenCalledWith(course.slug, current.id, false);
  });

  it("collapses a module", () => {
    setup();
    const header = screen.getByRole("button", { name: new RegExp(course.modules[0]!.title) });
    expect(header).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(header);
    expect(screen.queryByRole("link", { name: new RegExp(current.title) })).not.toBeInTheDocument();
  });

  it("shows module counts and the final assessment link", () => {
    setup([current.id]);
    const header = screen.getByRole("button", { name: new RegExp(course.modules[0]!.title) });
    expect(
      within(header).getByText(new RegExp(`1/${course.modules[0]!.lessons.length}`)),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /take final assessment/i })).toHaveAttribute(
      "href",
      `/learn/${course.slug}/quiz`,
    );
  });
});

describe("CourseContent defaults", () => {
  it("opens every section for a short course", () => {
    const short = courses.find((c) => flattenLessons(c).length <= 12)!;
    const ls = flattenLessons(short);
    render(
      <CourseContent
        course={short}
        lessons={ls}
        currentId={ls[0]!.id}
        completed={[]}
        hasQuiz={false}
      />,
    );
    const headers = screen.getAllByRole("button", { expanded: true });
    expect(headers).toHaveLength(short.modules.length);
  });

  it("opens only the current section for a long course", () => {
    const long = courses.find((c) => flattenLessons(c).length > 12)!;
    const ls = flattenLessons(long);
    render(
      <CourseContent
        course={long}
        lessons={ls}
        currentId={ls[0]!.id}
        completed={[]}
        hasQuiz={false}
      />,
    );
    expect(screen.getAllByRole("button", { expanded: true })).toHaveLength(1);
  });
});
