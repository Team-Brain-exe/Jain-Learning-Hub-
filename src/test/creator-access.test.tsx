import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RequireCreatorAccess } from "@/components/studio/ui";
import { useAuth } from "@/hooks/use-auth";
import { useMyUploadPermissions } from "@/hooks/use-my-upload-permissions";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: import("react").ReactNode;
    className?: string;
  }) => <a href={to} className={className}>{children}</a>,
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/use-my-upload-permissions", () => ({
  useMyUploadPermissions: vi.fn(),
}));

const child = <p>Creator Studio content</p>;

const permissionHookState = (overrides = {}) => ({
  items: [],
  loading: false,
  error: null,
  retry: vi.fn(),
  ...overrides,
});

const authenticatedUser = (role: "learner" | "creator" | "reviewer" | "admin") => ({
  user: {
    id: `user-${role}`,
    name: "Test User",
    email: `${role}@jain.edu`,
    role,
  },
  role,
  token: "test-token",
  isSignedIn: true,
  isRestoring: false,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue(authenticatedUser("learner"));
  vi.mocked(useMyUploadPermissions).mockReturnValue(permissionHookState());
});

describe("RequireCreatorAccess", () => {
  it("allows an authenticated learner with an approved upload permission", () => {
    vi.mocked(useMyUploadPermissions).mockReturnValue(
      permissionHookState({
        items: [{ id: "perm-approved", status: "approved" }],
      }),
    );

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByText("Creator Studio content")).toBeInTheDocument();
    expect(useMyUploadPermissions).toHaveBeenCalledWith(true);
  });

  it("denies learners whose permissions are pending or rejected", () => {
    vi.mocked(useMyUploadPermissions).mockReturnValue(
      permissionHookState({
        items: [
          { id: "perm-pending", status: "pending" },
          { id: "perm-rejected", status: "rejected" },
        ],
      }),
    );

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByText(/approved upload permission required/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /manage upload permissions/i })).toHaveAttribute(
      "href",
      "/my-permissions",
    );
  });

  it("shows a loading state while learner permissions are being checked", () => {
    vi.mocked(useMyUploadPermissions).mockReturnValue(
      permissionHookState({ loading: true }),
    );

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByRole("status")).toHaveTextContent(
      /checking your creator studio eligibility/i,
    );
    expect(screen.queryByText("Creator Studio content")).not.toBeInTheDocument();
  });

  it("waits for authentication restoration before checking permissions", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      role: null,
      token: "persisted-token",
      isSignedIn: false,
      isRestoring: true,
    });

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByRole("status")).toHaveTextContent(/restoring your sign-in/i);
    expect(screen.queryByText("Creator Studio content")).not.toBeInTheDocument();
    expect(useMyUploadPermissions).toHaveBeenCalledWith(false);
  });

  it("fails closed and retries when permission verification fails", () => {
    const retry = vi.fn();
    vi.mocked(useMyUploadPermissions).mockReturnValue(
      permissionHookState({ error: "Network down", retry }),
    );

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByText(/couldn't verify your upload permission/i)).toBeInTheDocument();
    expect(screen.getByText("Network down")).toBeInTheDocument();
    expect(screen.queryByText("Creator Studio content")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("denies unauthenticated users", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      role: null,
      token: null,
      isSignedIn: false,
      isRestoring: false,
    });

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByText(/sign in required/i)).toBeInTheDocument();
    expect(screen.queryByText("Creator Studio content")).not.toBeInTheDocument();
    expect(useMyUploadPermissions).toHaveBeenCalledWith(false);
  });

  it.each(["reviewer", "admin"] as const)("denies %s users", (role) => {
    vi.mocked(useAuth).mockReturnValue(authenticatedUser(role));

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByText(/you don't have access to this page/i)).toBeInTheDocument();
    expect(screen.queryByText("Creator Studio content")).not.toBeInTheDocument();
    expect(useMyUploadPermissions).toHaveBeenCalledWith(false);
  });

  it("preserves immediate access for an existing demo creator", () => {
    vi.mocked(useAuth).mockReturnValue({
      ...authenticatedUser("creator"),
      token: null,
    });

    render(<RequireCreatorAccess>{child}</RequireCreatorAccess>);

    expect(screen.getByText("Creator Studio content")).toBeInTheDocument();
    expect(useMyUploadPermissions).toHaveBeenCalledWith(false);
  });
});
