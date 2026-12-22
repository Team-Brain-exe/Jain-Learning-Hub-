import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type React from "react";

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@tanstack/react-router");
  return {
    ...actual,
    Link: ({
      to,
      hash,
      search,
      children,
      params: _p,
      ...props
    }: {
      to: string;
      hash?: string;
      search?: Record<string, string>;
      params?: unknown;
      children: React.ReactNode;
    }) => {
      const qs = search ? `?${new URLSearchParams(search).toString()}` : "";
      return (
        <a href={`${to}${qs}${hash ? `#${hash}` : ""}`} {...props}>
          {children}
        </a>
      );
    },
  };
});

import { SiteFooter } from "@/components/layout/SiteFooter";

describe("SiteFooter", () => {
  it("keeps every existing destination", () => {
    render(<SiteFooter />);
    const footer = screen.getByRole("contentinfo");
    const hrefs = within(footer)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    for (const href of [
      "/courses",
      "/my-learning",
      "/become-a-creator",
      "/verify",
      "/about",
      "/about#help",
    ]) {
      expect(hrefs).toContain(href);
    }
    expect(hrefs).toContain("/courses?category=Programming");
  });

  it("groups links under labelled navigation sections", () => {
    render(<SiteFooter />);
    for (const name of ["Learn", "Teach", "Subjects", "Support"]) {
      expect(screen.getByRole("navigation", { name })).toBeInTheDocument();
    }
  });

  it("closes with the hub tagline and two calls to action", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/Learn from the people who teach you/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /explore courses/i })).toHaveAttribute(
      "href",
      "/courses",
    );
    expect(screen.getByRole("link", { name: /become a creator/i })).toHaveAttribute(
      "href",
      "/become-a-creator",
    );
  });

  it("shows the current year", () => {
    render(<SiteFooter />);
    expect(screen.getByText(new RegExp(`© ${new Date().getFullYear()}`))).toBeInTheDocument();
  });
});
