import { describe, it, expect } from "vitest";
import { isLessonPlayerPath } from "@/lib/player-path";

describe("isLessonPlayerPath", () => {
  it.each([
    ["/learn/git/1-1", true],
    ["/learn/git/1-1/", true],
    ["/learn/git/quiz", false],
    ["/learn/git/exam", false],
    ["/learn/git", false],
    ["/courses/git", false],
    ["/", false],
  ])("%s → %s", (path, expected) => {
    expect(isLessonPlayerPath(path)).toBe(expected);
  });
});
