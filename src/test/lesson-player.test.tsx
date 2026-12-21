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
  useLearner: () => ({ enrolled: [], completed: {}, last: {}, accessed: {} }),
  setLessonComplete: (...a: unknown[]) => setLessonComplete(...a),
  visitLesson: vi.fn(),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { name: "Ananya Rao" } }) }));

import { LessonView } from "@/routes/learn.$slug.$lessonId";

const course = courses[0]!;
const lessons = flattenLessons(course);

beforeEach(() => {
  navigate.mockClear();
  setLessonComplete.mockClear();
});

describe("Lesson player", () => {
  it("shows the lesson title, player bar and tabs", () => {
    render(<LessonView course={course} lesson={lessons[0]!} />);
    expect(screen.getByRole("heading", { level: 1, name: lessons[0]!.title })).toBeInTheDocument();
    expect(screen.getByText(`0 of ${lessons.length}`)).toBeInTheDocument();
    const tabs = within(screen.getByRole("tablist"))
      .getAllByRole("tab")
      .map((t) => t.textContent);
    expect(tabs).toEqual(
      expect.arrayContaining(["Overview", "Notes", "Q&A", "Resources", "Transcript"]),
    );
  });

  it("marks the lesson complete", () => {
    render(<LessonView course={course} lesson={lessons[0]!} />);
    fireEvent.click(screen.getByRole("button", { name: /mark as complete/i }));
    expect(setLessonComplete).toHaveBeenCalledWith(course.slug, lessons[0]!.id, true);
  });

  it("goes to the next lesson and hides Previous on the first lesson", () => {
    render(<LessonView course={course} lesson={lessons[0]!} />);
    expect(screen.queryByRole("button", { name: "Previous lesson" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next lesson" }));
    expect(navigate).toHaveBeenCalledWith({
      to: "/learn/$slug/$lessonId",
      params: { slug: course.slug, lessonId: lessons[1]!.id },
    });
  });

  it("switches to the Notes tab", () => {
    render(<LessonView course={course} lesson={lessons[1]!} />);
    fireEvent.click(screen.getByRole("tab", { name: "Notes" }));
    expect(screen.getByLabelText("Note")).toBeInTheDocument();
  });

  it("closes and reopens the course content sidebar", () => {
    render(<LessonView course={course} lesson={lessons[0]!} />);
    fireEvent.click(screen.getByRole("button", { name: "Close course content" }));
    expect(screen.queryByRole("button", { name: "Close course content" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /course content/i }));
    expect(screen.getByRole("button", { name: "Close course content" })).toBeInTheDocument();
  });

  it("links to the next lesson from Up next, and hides it on the last lesson", () => {
    const { unmount } = render(<LessonView course={course} lesson={lessons[0]!} />);
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`Up next: ${lessons[1]!.title}`) }),
    );
    expect(navigate).toHaveBeenCalledWith({
      to: "/learn/$slug/$lessonId",
      params: { slug: course.slug, lessonId: lessons[1]!.id },
    });
    unmount();
    render(<LessonView course={course} lesson={lessons[lessons.length - 1]!} />);
    expect(screen.queryByRole("button", { name: /Up next/ })).not.toBeInTheDocument();
  });
});
