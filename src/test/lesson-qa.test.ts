import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { askQuestion, addReply, useLessonQa, _resetQaStore } from "@/hooks/use-lesson-qa";

const KEY = "jain-lesson-qa-v1";

beforeEach(() => {
  localStorage.clear();
  _resetQaStore();
});

describe("Q&A store", () => {
  it("asks a question and persists it", () => {
    const t = askQuestion("git", "1-1", "Ananya", "  What is HEAD?  ", " details ");
    expect(t).toMatchObject({
      title: "What is HEAD?",
      body: "details",
      author: "Ananya",
      replies: [],
    });
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(1);
  });

  it("rejects an empty title", () => {
    expect(askQuestion("git", "1-1", "A", "   ", "body")).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("adds replies and ignores empty ones or unknown threads", () => {
    const t = askQuestion("git", "1-1", "A", "Q", "")!;
    addReply(t.id, "B", "  answer  ");
    addReply(t.id, "B", "   ");
    addReply("nope", "B", "lost");
    const { result } = renderHook(() => useLessonQa("git", "1-1"));
    expect(result.current[0]!.replies.map((r) => r.text)).toEqual(["answer"]);
  });

  it("filters by course and lesson, newest first", () => {
    askQuestion("git", "1-1", "A", "first", "");
    askQuestion("git", "1-2", "A", "other lesson", "");
    askQuestion("react", "1-1", "A", "other course", "");
    askQuestion("git", "1-1", "A", "second", "");
    const { result } = renderHook(() => useLessonQa("git", "1-1"));
    expect(result.current.map((t) => t.title)).toEqual(["second", "first"]);
  });

  it("re-renders subscribers on new questions", () => {
    const { result } = renderHook(() => useLessonQa("git", "1-1"));
    act(() => {
      askQuestion("git", "1-1", "A", "live", "");
    });
    expect(result.current).toHaveLength(1);
  });

  it("treats corrupt storage as empty", () => {
    localStorage.setItem(KEY, "garbage");
    const { result } = renderHook(() => useLessonQa("git", "1-1"));
    expect(result.current).toEqual([]);
  });
});
