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

import { CatalogCard } from "@/components/courses/CatalogCard";

const faculty = courses.find((c) => c.type !== "Student Creator")!;
const student = courses.find((c) => c.type === "Student Creator")!;

describe("CatalogCard", () => {
  it("links the whole card to the course page", () => {
    render(<CatalogCard course={faculty} />);
    expect(screen.getByRole("link", { name: new RegExp(faculty.title) })).toHaveAttribute(
      "href",
      `/courses/${faculty.slug}`,
    );
  });

  it("shows category, level, instructor and learners", () => {
    render(<CatalogCard course={faculty} />);
    expect(screen.getByText(faculty.category)).toBeInTheDocument();
    expect(screen.getByText(faculty.level)).toBeInTheDocument();
    expect(screen.getByText(faculty.instructor.name)).toBeInTheDocument();
    expect(screen.getByText(faculty.learners.toLocaleString())).toBeInTheDocument();
  });

  it("marks student courses as faculty reviewed", () => {
    render(<CatalogCard course={student} />);
    expect(screen.getByText("Faculty reviewed")).toBeInTheDocument();
  });

  it("uses the homepage cover pattern for the course", () => {
    const { container } = render(<CatalogCard course={faculty} />);
    expect(container.querySelector("[class*='pat-']")).not.toBeNull();
  });
});
