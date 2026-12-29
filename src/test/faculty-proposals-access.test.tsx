import type { ComponentType } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import * as apiClient from "@/lib/api-client";
import * as useAuthModule from "@/hooks/use-auth";
import { mapBackendRole } from "@/hooks/use-auth";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (options: any) => {
      const Comp = options.component;
      Comp.useParams = () => ({ id: "prop-101" });
      return {
        ...options,
        useParams: () => ({ id: "prop-101" }),
      };
    };
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link: ({ children, to, params, className }: any) => (
    <a href={to} data-params={JSON.stringify(params)} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

describe("Faculty Course Proposal Access & Role Mapping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps backend 'faculty' role to frontend 'reviewer' role consistently", () => {
    expect(mapBackendRole("faculty")).toBe("reviewer");
    expect(mapBackendRole("admin")).toBe("admin");
    expect(mapBackendRole("student")).toBe("learner");
  });

  it("allows an authenticated faculty member (mapped to reviewer) to view /faculty/proposals", async () => {
    vi.spyOn(useAuthModule, "useAuth").mockReturnValue({
      user: {
        id: "fac-1",
        email: "faculty@jainuniversity.ac.in",
        role: mapBackendRole("faculty"),
        name: "Dr. Faculty",
      },
      token: "faculty-jwt-token",
      login: vi.fn(),
      signup: vi.fn(),
      logout: vi.fn(),
      isLoading: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    vi.spyOn(apiClient, "fetchPendingProposalReviews").mockResolvedValueOnce([
      {
        id: "prop-101",
        student_id: "student-1",
        faculty_id: "fac-1",
        title: "Distributed Systems Proposal",
        description: "Designing fault-tolerant distributed services.",
        subject: "Computer Science",
        objectives: "Build consensus protocols",
        planned_content: "Module 1: Raft, Module 2: Paxos",
        content_format: "mixed",
        status: "UNDER_REVIEW",
        current_version: 1,
        created_at: "2026-12-20T10:00:00Z",
        updated_at: "2026-12-20T10:00:00Z",
        documents: [],
        versions: [],
        reviews: [],
      },
    ]);

    const { Route } = await import("@/routes/faculty.proposals");
    const Comp = Route.component as ComponentType;
    render(<Comp />);

    await waitFor(() => {
      expect(screen.getByText("Distributed Systems Proposal")).toBeInTheDocument();
    });
    expect(apiClient.fetchPendingProposalReviews).toHaveBeenCalledTimes(1);
  });

  it("blocks a student (learner) from accessing /faculty/proposals", async () => {
    vi.spyOn(useAuthModule, "useAuth").mockReturnValue({
      user: {
        id: "student-1",
        email: "student@jainuniversity.ac.in",
        role: mapBackendRole("student"),
        name: "Student User",
      },
      token: "student-jwt-token",
      login: vi.fn(),
      signup: vi.fn(),
      logout: vi.fn(),
      isLoading: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    const fetchSpy = vi.spyOn(apiClient, "fetchPendingProposalReviews");

    const { Route } = await import("@/routes/faculty.proposals");
    const Comp = Route.component as ComponentType;
    render(<Comp />);

    await waitFor(() => {
      expect(screen.queryByText("Course Proposal Review Queue")).not.toBeInTheDocument();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
