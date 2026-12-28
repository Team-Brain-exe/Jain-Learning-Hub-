import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type React from "react";

let location = { pathname: "/", hash: "" };
vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@tanstack/react-router");
  const { forwardRef } = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useLocation: (opts?: { select?: (l: typeof location) => unknown }) =>
      opts?.select ? opts.select(location) : location,
    useNavigate: () => vi.fn(),
    Link: forwardRef<HTMLAnchorElement, Record<string, unknown>>(function Link(
      { to, hash, search: _s, activeProps: _p, activeOptions: _o, onClick, ...props },
      ref,
    ) {
      return (
        <a
          ref={ref}
          href={`${to as string}${hash ? `#${hash as string}` : ""}`}
          onClick={(e) => {
            e.preventDefault();
            (onClick as React.MouseEventHandler | undefined)?.(e);
          }}
          {...props}
        />
      );
    }),
  };
});

import { SiteHeader } from "@/components/layout/SiteHeader";
import { signInDemo, signOut } from "@/hooks/use-auth";

function renderForRole(
  userId: "u-learner" | "u-reviewer" | "u-admin" | null,
  pathname = "/",
  hash = "",
) {
  location = { pathname, hash };
  if (userId) signInDemo(userId);
  else signOut();
  return render(<SiteHeader />);
}

beforeEach(() => {
  signOut();
  location = { pathname: "/", hash: "" };
});

describe("Faculty navbar layout", () => {
  it("renders a clean white full-width navbar with profile and My Learning links for faculty", () => {
    const { container } = renderForRole("u-reviewer", "/my-learning");
    const header = container.querySelector("header");
    expect(header).toHaveClass("bg-white", "border-b");
    expect(header).not.toHaveClass("backdrop-blur-sm");

    const profileLink = screen.getByRole("link", { name: "Open profile" });
    expect(profileLink).toHaveAttribute("href", "/profile");
    expect(profileLink).toHaveClass("rounded-full", "border");

    const myLearningLink = screen.getByRole("link", { name: "My Learning" });
    expect(myLearningLink).toHaveAttribute("href", "/my-learning");
    expect(myLearningLink).toHaveAttribute("aria-current", "page");
    expect(myLearningLink).toHaveClass("rounded-xl");
    expect(myLearningLink).not.toHaveClass("rounded-full");
  });

  it("provides accessible names on icon-only navbar buttons and active state on profile", () => {
    renderForRole("u-reviewer", "/profile");

    expect(screen.getByRole("button", { name: "Open navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search courses" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Notifications/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open account menu" })).toBeInTheDocument();

    const profileLink = screen.getByRole("link", { name: "Open profile" });
    expect(profileLink).toHaveAttribute("href", "/profile");
    expect(profileLink).toHaveAttribute("aria-current", "page");
  });

  it("opens mobile drawer with faculty links, marks the active page, and closes on navigation", async () => {
    renderForRole("u-reviewer", "/faculty/consents");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog");
    const nav = within(drawer).getByRole("navigation", {
      name: "Mobile navigation",
    });

    const consentLink = within(nav).getByRole("link", {
      name: "Upload Permissions & Consent",
    });
    expect(consentLink).toHaveAttribute("href", "/faculty/consents");
    expect(consentLink).toHaveAttribute("aria-current", "page");
    expect(consentLink).toHaveClass("bg-primary/10", "text-navy");

    expect(within(nav).getByRole("link", { name: "My Learning" })).toHaveAttribute(
      "href",
      "/my-learning",
    );
    expect(within(nav).getByRole("link", { name: "Certificates" })).toHaveAttribute(
      "href",
      "/certificates",
    );

    fireEvent.click(consentLink);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("marks nested consent detail routes active and distinguishes Categories from Explore Courses", async () => {
    renderForRole("u-reviewer", "/courses", "filters");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog");
    const nav = within(drawer).getByRole("navigation", {
      name: "Mobile navigation",
    });

    expect(within(nav).getByRole("link", { name: "Categories" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Explore Courses" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});

describe("Student and admin navigation remain unchanged", () => {
  it("keeps student (learner) navigation on the floating rounded bar and original drawer items", async () => {
    const { container } = renderForRole("u-learner", "/my-learning");
    const header = container.querySelector("header");
    expect(header).toHaveClass("backdrop-blur-sm");
    expect(header).not.toHaveClass("bg-white");

    const myLearningLink = screen.getByRole("link", { name: "My Learning" });
    expect(myLearningLink).toHaveClass("rounded-full");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).queryByText("Upload Permissions & Consent")).not.toBeInTheDocument();
    expect(within(drawer).getByRole("link", { name: "Certificates" })).toHaveAttribute(
      "href",
      "/certificates",
    );
  });

  it("keeps admin navigation styling and Admin / Review Queue links unchanged", async () => {
    const { container } = renderForRole("u-admin", "/admin");
    const header = container.querySelector("header");
    expect(header).toHaveClass("backdrop-blur-sm");
    expect(header).not.toHaveClass("bg-white");

    expect(screen.getByText("Admin")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByRole("link", { name: "Admin" })).toHaveAttribute("href", "/admin");
    expect(within(drawer).getByRole("link", { name: "Review Queue" })).toHaveAttribute(
      "href",
      "/faculty",
    );
  });
});
