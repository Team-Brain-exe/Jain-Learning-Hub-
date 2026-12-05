import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type React from "react";
import { courses } from "@/data/courses";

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

import { FirstCertificateNudge } from "@/components/learning/FirstCertificateNudge";

const git = courses.find((c) => c.slug === "git-and-github-for-beginners")!;

describe("FirstCertificateNudge", () => {
  it("shows the quote and how close the nearest course is", () => {
    render(
      <FirstCertificateNudge
        closest={{ course: git, lessonId: "1-2", remainingLessons: 7, percent: 30 }}
      />,
    );
    expect(screen.getByRole("region", { name: "Your first certificate" })).toBeInTheDocument();
    expect(
      screen.getByText(/Every certificate starts with one finished lesson/),
    ).toBeInTheDocument();
    expect(screen.getByText("7 lessons")).toBeInTheDocument();
    expect(screen.getByText(git.title)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "30");
    expect(screen.getByRole("link", { name: /keep going/i })).toHaveAttribute(
      "href",
      `/learn/${git.slug}/1-2`,
    );
  });

  it("uses the singular for the final lesson", () => {
    render(
      <FirstCertificateNudge
        closest={{ course: git, lessonId: "4-2", remainingLessons: 1, percent: 90 }}
      />,
    );
    expect(screen.getByText("1 lesson")).toBeInTheDocument();
  });

  it("points to the catalogue when there is no course to finish", () => {
    render(<FirstCertificateNudge closest={null} />);
    expect(screen.getByRole("link", { name: /browse courses/i })).toHaveAttribute(
      "href",
      "/courses",
    );
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
