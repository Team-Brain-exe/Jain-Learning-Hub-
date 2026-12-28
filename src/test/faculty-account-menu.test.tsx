import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    // Forward refs and props the way the real Link does, so Radix can manage focus.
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
import { platform, type Role } from "@/data/platform";
import { signInDemo, signOut } from "@/hooks/use-auth";

const USER_BY_ROLE = {
  reviewer: "u-reviewer",
  admin: "u-admin",
  creator: "u-creator",
} satisfies Partial<Record<Role, string>>;

const note = (id: string, userId: string, read: boolean, href?: string) => ({
  id,
  userId,
  text: `Note ${id}`,
  at: "2026-01-01T00:00:00.000Z",
  read,
  href,
});

function renderAs(role: keyof typeof USER_BY_ROLE, pathname = "/", hash = "") {
  location = { pathname, hash };
  signInDemo(USER_BY_ROLE[role]);
  render(<SiteHeader />);
}

const menuTrigger = () => screen.getByRole("button", { name: "Open account menu" });
const bell = () => screen.getByRole("button", { name: /^Notifications/ });

async function openMenu() {
  menuTrigger().focus();
  fireEvent.keyDown(menuTrigger(), { key: "Enter" });
  return screen.findByRole("menu");
}

beforeEach(() => {
  signOut();
  platform.update((s) => ({
    ...s,
    notifications: [
      note("a", "u-reviewer", false, "/faculty/review/1"),
      note("b", "u-reviewer", false),
      note("c", "u-reviewer", true),
      note("d", "u-admin", false),
    ],
  }));
});

describe("faculty account menu", () => {
  it("shows the faculty name, the Faculty role and the items in order", async () => {
    renderAs("reviewer");
    const menu = await openMenu();
    expect(within(menu).getByText("Dr. Meera Iyer")).toBeInTheDocument();
    expect(within(menu).getByText("Faculty")).toBeInTheDocument();
    expect(within(menu).queryByText("reviewer")).not.toBeInTheDocument();
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual([
      "Upload Permissions & Consent",
      "Certificates",
      "Updates2",
      "SettingsComing soon",
      "Help Centre",
      "Log out",
    ]);
  });

  it("links to the existing routes and keeps Settings disabled", async () => {
    renderAs("reviewer");
    await openMenu();
    const item = (name: RegExp) => screen.getByRole("menuitem", { name });
    expect(item(/Upload Permissions/)).toHaveAttribute("href", "/faculty/consents");
    expect(item(/Certificates/)).toHaveAttribute("href", "/certificates");
    expect(item(/Help Centre/)).toHaveAttribute("href", "/about#help");
    expect(item(/Settings/)).toHaveAttribute("aria-disabled", "true");
  });

  it.each([
    ["/faculty/consents", "", "Upload Permissions & Consent"],
    ["/faculty/consent/42", "", "Upload Permissions & Consent"],
    ["/certificates", "", "Certificates"],
    ["/about", "help", "Help Centre"],
    ["/about", "", null],
    ["/my-learning", "", null],
  ])("marks the active item on %s#%s", async (pathname, hash, expected) => {
    renderAs("reviewer", pathname, hash);
    const menu = await openMenu();
    const active = within(menu)
      .getAllByRole("menuitem")
      .filter((i) => i.getAttribute("aria-current") === "page")
      .map((i) => i.textContent);
    expect(active).toEqual(expected ? [expected] : []);
  });

  it("logs out", async () => {
    renderAs("reviewer");
    await openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
    await openMenu();
    expect(screen.getByRole("menuitem", { name: "Sign in" })).toBeInTheDocument();
  });

  it("opens the notification panel from Updates and keeps it open", async () => {
    renderAs("reviewer");
    await openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Updates/ }));
    const panel = await screen.findByRole("dialog", { name: "Notifications" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(panel).toBeInTheDocument();
    expect(panel).toContainElement(document.activeElement as HTMLElement);
  });

  it("moves with the arrow keys and closes with Escape, returning focus", async () => {
    renderAs("reviewer");
    const menu = await openMenu();
    await waitFor(() =>
      expect(screen.getByRole("menuitem", { name: /Upload Permissions/ })).toHaveFocus(),
    );
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    await waitFor(() =>
      expect(screen.getByRole("menuitem", { name: "Certificates" })).toHaveFocus(),
    );
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(menuTrigger()).toHaveFocus();
  });
});

describe("faculty notifications", () => {
  it("shows the unread count and distinguishes unread items in text", async () => {
    renderAs("reviewer");
    expect(bell()).toHaveAccessibleName("Notifications, 2 unread");
    fireEvent.click(bell());
    const panel = await screen.findByRole("dialog", { name: "Notifications" });
    expect(within(panel).getAllByRole("listitem")).toHaveLength(3);
    expect(within(panel).getAllByText("Unread:")).toHaveLength(2);
    expect(within(panel).getByRole("link", { name: /Note a/ })).toHaveAttribute(
      "href",
      "/faculty/review/1",
    );
  });

  it("marks only this user's notifications read and keeps focus in the panel", async () => {
    renderAs("reviewer");
    fireEvent.click(bell());
    const panel = await screen.findByRole("dialog");
    fireEvent.click(within(panel).getByRole("button", { name: "Mark all read" }));
    expect(bell()).toHaveAccessibleName("Notifications");
    expect(within(panel).queryByRole("button", { name: "Mark all read" })).not.toBeInTheDocument();
    expect(panel).toHaveFocus();
    expect(platform.get().notifications.find((n) => n.id === "d")?.read).toBe(false);
  });

  it("closes when a notification link is followed and with Escape", async () => {
    renderAs("reviewer");
    fireEvent.click(bell());
    fireEvent.click(await screen.findByRole("link", { name: /Note a/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(bell());
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(bell()).toHaveFocus();
  });

  it("says when there is nothing to show", async () => {
    platform.update((s) => ({ ...s, notifications: [] }));
    renderAs("reviewer");
    fireEvent.click(bell());
    expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
  });
});

describe("other roles keep the original menu", () => {
  it.each([
    ["admin", "Admin dashboard", "admin"],
    ["creator", "Creator Studio", "creator"],
  ] as const)("%s", async (role, firstItem, label) => {
    renderAs(role, "/certificates");
    const menu = await openMenu();
    expect(within(menu).getAllByRole("menuitem")[0]).toHaveTextContent(firstItem);
    expect(within(menu).getByText(label)).toBeInTheDocument();
    expect(menu).toHaveClass("w-72", "rounded-xl", "shadow-xl");
    expect(menu.querySelector("[aria-current]")).toBeNull();
  });
});
