import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  parseTimestamp,
  formatTimestamp,
  addNote,
  updateNote,
  deleteNote,
  useCourseNotes,
  _resetNotesStore,
} from "@/hooks/use-lesson-notes";

const KEY = "jain-lesson-notes-v1";

beforeEach(() => {
  localStorage.clear();
  _resetNotesStore();
});

describe("parseTimestamp", () => {
  it.each([
    ["4:30", 270],
    [" 4:30 ", 270],
    ["0:05", 5],
    ["1:02:03", 3723],
  ])("%s → %d seconds", (input, secs) => expect(parseTimestamp(input)).toBe(secs));

  it.each(["", "   "])("blank %j means no timestamp", (input) =>
    expect(parseTimestamp(input)).toBeUndefined(),
  );

  it.each(["90", "1:5", "1:75", "abc", "1:02:75", "-1:00"])("rejects %j", (input) =>
    expect(parseTimestamp(input)).toBeNull(),
  );
});

describe("formatTimestamp", () => {
  it("formats minutes and seconds", () => expect(formatTimestamp(270)).toBe("4:30"));
  it("formats hours", () => expect(formatTimestamp(3723)).toBe("1:02:03"));
  it("pads seconds", () => expect(formatTimestamp(5)).toBe("0:05"));
});

describe("notes store", () => {
  it("adds a note and persists it", () => {
    const n = addNote("git", "1-1", "  Remember git init  ", 270);
    expect(n?.text).toBe("Remember git init");
    expect(n?.at).toBe(270);
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      course: "git",
      lesson: "1-1",
      text: "Remember git init",
      at: 270,
    });
  });

  it("ignores whitespace-only text", () => {
    expect(addNote("git", "1-1", "   ")).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("updates and deletes", () => {
    const n = addNote("git", "1-1", "first")!;
    updateNote(n.id, "edited", 5);
    const { result } = renderHook(() => useCourseNotes("git"));
    expect(result.current[0]).toMatchObject({ text: "edited", at: 5 });
    expect(result.current[0]!.updated).toBeTruthy();
    act(() => deleteNote(n.id));
    expect(result.current).toEqual([]);
  });

  it("lists only the course's notes, newest first", () => {
    addNote("git", "1-1", "older");
    addNote("react", "1-1", "other course");
    addNote("git", "2-1", "newer");
    const { result } = renderHook(() => useCourseNotes("git"));
    expect(result.current.map((n) => n.text)).toEqual(["newer", "older"]);
  });

  it("re-renders subscribers when a note is added", () => {
    const { result } = renderHook(() => useCourseNotes("git"));
    act(() => {
      addNote("git", "1-1", "live");
    });
    expect(result.current).toHaveLength(1);
  });

  it("treats corrupt storage as empty", () => {
    localStorage.setItem(KEY, "{not json");
    const { result } = renderHook(() => useCourseNotes("git"));
    expect(result.current).toEqual([]);
  });
});
