import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type React from "react";
import { courses, flattenLessons } from "@/data/courses";
import { addNote, _resetNotesStore } from "@/hooks/use-lesson-notes";
import { _resetQaStore } from "@/hooks/use-lesson-qa";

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

import { NotesPanel } from "@/components/player/NotesPanel";
import { QaPanel } from "@/components/player/QaPanel";

const course = courses[0]!;
const lessons = flattenLessons(course);
const l1 = lessons[0]!;
const l2 = lessons[1]!;

beforeEach(() => {
  localStorage.clear();
  _resetNotesStore();
  _resetQaStore();
});

const typeNote = (text: string, at = "") => {
  fireEvent.change(screen.getByLabelText("Note"), { target: { value: text } });
  fireEvent.change(screen.getByLabelText("Timestamp (optional)"), { target: { value: at } });
};

describe("NotesPanel", () => {
  const setup = () => render(<NotesPanel course={course} lessons={lessons} lessonId={l1.id} />);

  it("saves a note with a timestamp chip", () => {
    setup();
    typeNote("git init creates the repo", "4:30");
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(screen.getByText("git init creates the repo")).toBeInTheDocument();
    expect(screen.getByText("4:30")).toBeInTheDocument();
    expect(screen.getByLabelText("Note")).toHaveValue("");
  });

  it("rejects an invalid timestamp and saves nothing", () => {
    setup();
    typeNote("hello", "1:75");
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(screen.getByText("Use m:ss, e.g. 4:30")).toBeInTheDocument();
    expect(localStorage.getItem("jain-lesson-notes-v1")).toBeNull();
  });

  it("disables Save for whitespace", () => {
    setup();
    typeNote("   ");
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
  });

  it("saves with Ctrl+Enter", () => {
    setup();
    typeNote("keyboard note");
    fireEvent.keyDown(screen.getByLabelText("Note"), { key: "Enter", ctrlKey: true });
    expect(screen.getByText("keyboard note")).toBeInTheDocument();
  });

  it("deletes after confirming", async () => {
    addNote(course.slug, l1.id, "to delete");
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    expect(screen.queryByText("to delete")).not.toBeInTheDocument();
  });

  it("edits a note", () => {
    addNote(course.slug, l1.id, "draft");
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    fireEvent.change(screen.getByLabelText("Edit note text"), { target: { value: "final" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("final")).toBeInTheDocument();
  });

  it("shows other lessons' notes in All lessons", () => {
    addNote(course.slug, l2.id, "from lesson two");
    setup();
    expect(screen.queryByText("from lesson two")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All lessons" }));
    expect(screen.getByText("from lesson two")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: new RegExp(l2.title) })).toHaveAttribute(
      "href",
      `/learn/${course.slug}/${l2.id}`,
    );
  });

  it("labels itself as a device-only demo", () => {
    setup();
    expect(screen.getByText("Demo · notes are saved on this device only")).toBeInTheDocument();
  });
});

describe("QaPanel", () => {
  const setup = () =>
    render(<QaPanel courseSlug={course.slug} lessonId={l1.id} authorName="Ananya" />);

  it("labels itself as a device-only demo", () => {
    setup();
    expect(screen.getByText("Demo · questions are saved on this device only")).toBeInTheDocument();
  });

  it("asks a question and replies to it", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "What is HEAD?" } });
    fireEvent.click(screen.getByRole("button", { name: "Post question" }));
    expect(screen.getByText("What is HEAD?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /0 replies/ }));
    fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "The current commit" } });
    fireEvent.click(screen.getByRole("button", { name: "Post reply" }));
    expect(screen.getByText("The current commit")).toBeInTheDocument();
  });

  it("disables Post for an empty question", () => {
    setup();
    expect(screen.getByRole("button", { name: "Post question" })).toBeDisabled();
  });
});
