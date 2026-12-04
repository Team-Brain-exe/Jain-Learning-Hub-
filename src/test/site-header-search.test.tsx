import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type React from "react";

let pathname = "/";
vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@tanstack/react-router");
  return {
    ...actual,
    useLocation: (opts?: { select?: (l: { pathname: string }) => unknown }) =>
      opts?.select ? opts.select({ pathname }) : { pathname },
    useNavigate: () => vi.fn(),
    Link: ({
      children,
      to,
      hash: _h,
      params: _p,
      ...props
    }: {
      children: React.ReactNode;
      to: string;
      hash?: string;
      params?: unknown;
    }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

import { SiteHeader } from "@/components/layout/SiteHeader";

const headerSearch = () => screen.queryByPlaceholderText("What do you want to learn?");

describe("SiteHeader search", () => {
  it("shows the header search on other pages", () => {
    pathname = "/my-learning";
    render(<SiteHeader />);
    expect(headerSearch()).toBeInTheDocument();
  });

  it("hides it on the catalogue, which has its own search", () => {
    pathname = "/courses";
    render(<SiteHeader />);
    expect(headerSearch()).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Search" })).not.toBeInTheDocument();
  });

  it("labels workspaces instead of showing search", () => {
    pathname = "/creator";
    render(<SiteHeader />);
    expect(screen.getByText("Creator Studio")).toBeInTheDocument();
    expect(headerSearch()).not.toBeInTheDocument();
  });

  it("shows search on the homepage in place of Teach here", () => {
    pathname = "/";
    render(<SiteHeader />);
    expect(headerSearch()).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Teach here" })).not.toBeInTheDocument();
  });
});
