import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type React from "react";
import { courses } from "@/data/courses";

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@tanstack/react-router");
  return {
    ...actual,
    Link: ({
      to,
      params,
      hash,
      children,
      ...props
    }: {
      to: string;
      params?: Record<string, string>;
      hash?: string;
      children: React.ReactNode;
    }) => {
      let href = to;
      Object.entries(params ?? {}).forEach(([k, v]) => (href = href.replace(`$${k}`, v)));
      return (
        <a href={`${href}${hash ? `#${hash}` : ""}`} {...props}>
          {children}
        </a>
      );
    },
  };
});

const learner = vi.fn();
vi.mock("@/hooks/use-enrollment", () => ({ useLearner: () => learner() }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { name: "Aarav" } }) }));
vi.mock("@/data/platform", () => ({ useAllCourses: () => courses }));

import { Route } from "@/routes/my-learning";
const Page = Route.options.component!;

beforeEach(() => learner.mockReset());

describe("My Learning sidebar", () => {
  it("holds the stats, goal, activity and quick links for an enrolled learner", () => {
    learner.mockReturnValue({
      enrolled: ["python-programming-fundamentals"],
      completed: { "python-programming-fundamentals": ["1-1"] },
      last: { "python-programming-fundamentals": "1-2" },
      accessed: { "python-programming-fundamentals": Date.now() },
    });
    render(<Page />);
    const aside = screen.getByRole("complementary", { name: "Learning overview" });
    expect(within(aside).getByText("Enrolled Courses")).toBeInTheDocument();
    expect(within(aside).getByText("Personal Weekly Goal")).toBeInTheDocument();
    expect(within(aside).getByText("Recent Activity")).toBeInTheDocument();
    const links = within(within(aside).getByRole("navigation", { name: "Quick links" }))
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(links).toEqual([
      "/my-learning#in-progress-heading",
      "/my-learning#completed-heading",
      "/certificates",
      "/profile",
      "/courses",
    ]);
  });

  it("keeps only page-independent quick links for a new learner", () => {
    learner.mockReturnValue({ enrolled: [], completed: {}, last: {}, accessed: {} });
    render(<Page />);
    const nav = screen.getByRole("navigation", { name: "Quick links" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/certificates", "/profile", "/courses"]);
    expect(screen.queryByText("Personal Weekly Goal")).not.toBeInTheDocument();
  });
});
