import { describe, expect, it } from "vitest";
import { courses } from "@/data/courses";
import {
  formatDay,
  learningPaths,
  nextMonday,
  planCourses,
  resolvePath,
} from "@/data/learning-paths";

describe("learning paths", () => {
  it("only reference courses that exist", () => {
    for (const p of learningPaths) {
      expect(resolvePath(p, courses).map((c) => c.slug)).toEqual(p.courseSlugs);
    }
  });

  it("skip a slug with no matching course instead of breaking", () => {
    const p = {
      id: "x",
      name: "x",
      outcome: "",
      courseSlugs: ["missing", "python-programming-fundamentals"],
    };
    expect(resolvePath(p, courses).map((c) => c.slug)).toEqual(["python-programming-fundamentals"]);
  });
});

describe("term planning", () => {
  it("lays courses back to back for their real number of weeks", () => {
    const foundations = resolvePath(learningPaths[0]!, courses); // Git 3w → Python 6w → DBMS 5w
    const plan = planCourses(foundations, "2026-11-30");
    expect(plan.map((p) => [p.start, p.end])).toEqual([
      ["2026-11-30", "2026-12-20"],
      ["2026-12-21", "2027-01-31"],
      ["2027-02-01", "2027-03-07"],
    ]);
  });

  it("starts on the next Monday", () => {
    expect(nextMonday(new Date(2026, 10, 26))).toBe("2026-11-30"); // Thursday
    expect(nextMonday(new Date(2026, 10, 30))).toBe("2026-12-07"); // Monday rolls a week
  });

  it("formats dates without time-zone drift", () => {
    expect(formatDay("2027-03-07")).toBe("7 Mar");
    expect(formatDay("2027-03-07", true)).toBe("Sun 7 Mar 2027");
  });
});
