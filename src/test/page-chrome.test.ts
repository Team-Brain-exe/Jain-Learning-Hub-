import { describe, it, expect } from "vitest";
import { pageChrome } from "@/lib/page-chrome";

describe("pageChrome", () => {
  it.each([
    "/",
    "/courses",
    "/courses/git-and-github-for-beginners",
    "/about",
    "/become-a-creator",
    "/verify",
    "/verify/ABC-123",
    "/certificates/abc",
  ])("%s is a browsing page with the footer", (p) => expect(pageChrome(p).footer).toBe(true));

  it.each([
    "/my-learning",
    "/learn/git/quiz",
    "/learn/git/exam",
    "/creator",
    "/creator/42",
    "/faculty",
    "/faculty/review/1",
    "/admin",
    "/login",
    "/register",
    "/profile",
    "/certificates",
    "/my-permissions",
  ])("%s is a task page without the footer", (p) => expect(pageChrome(p).footer).toBe(false));

  it("hides both header and footer in the lesson player", () => {
    expect(pageChrome("/learn/git/1-1")).toMatchObject({ header: false, footer: false });
    expect(pageChrome("/learn/git/quiz").header).toBe(true);
  });

  it("lets the sign-in page fill the screen without header or footer", () => {
    expect(pageChrome("/login")).toMatchObject({ header: false, footer: false });
    expect(pageChrome("/register").header).toBe(true);
  });

  it("shows the header search everywhere except the catalogue and workspaces", () => {
    expect(pageChrome("/").search).toBe(true);
    expect(pageChrome("/my-learning").search).toBe(true);
    expect(pageChrome("/courses/x").search).toBe(true);
    expect(pageChrome("/courses").search).toBe(false);
    expect(pageChrome("/courses/").search).toBe(false);
    expect(pageChrome("/creator").search).toBe(false);
    expect(pageChrome("/faculty/review/1").search).toBe(false);
  });

  it("labels workspaces instead of searching", () => {
    expect(pageChrome("/creator/9").context).toBe("Creator Studio");
    expect(pageChrome("/faculty").context).toBe("Faculty review");
    expect(pageChrome("/admin").context).toBe("Admin");
    expect(pageChrome("/my-learning").context).toBeUndefined();
  });
});
