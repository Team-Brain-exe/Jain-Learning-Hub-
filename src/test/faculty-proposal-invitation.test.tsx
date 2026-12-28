import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PublicFacultyProposalReviewPage } from "@/routes/faculty.proposal-review.$token";
import * as apiClient from "@/lib/api-client";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: import("react").ReactNode;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleProposal: apiClient.PublicFacultyProposal = {
  id: "perm-123",
  title: "Applied Cloud Architecture",
  content_type: "academic",
  format: "video",
  description: "Weekly recorded lectures and labs on cloud native systems.",
  status: "pending",
  student_name: "Aarav Patel",
  faculty_name: "Dr. Ramesh Rao",
  faculty_email: "ramesh.rao@jainuniversity.ac.in",
  created_at: "2026-12-27T09:00:00Z",
};

const sampleDocs: apiClient.PublicProposalDocument[] = [
  {
    id: "doc-1",
    file_name: "cloud-syllabus.pdf",
    mime_type: "application/pdf",
    file_size_bytes: 20480,
  },
];

describe("PublicFacultyProposalReviewPage (F1)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("loads proposal details and documents for a valid invitation without exposing raw token", async () => {
    const rawToken = "secret-invitation-token-xyz";
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockResolvedValue(sampleProposal);
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockResolvedValue(sampleDocs);

    render(<PublicFacultyProposalReviewPage token={rawToken} />);

    await waitFor(() => {
      expect(screen.getByText("Applied Cloud Architecture")).toBeInTheDocument();
    });

    expect(screen.getByText("Aarav Patel")).toBeInTheDocument();
    expect(screen.getByText("cloud-syllabus.pdf")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(rawToken);
    expect(localStorage.length).toBe(0);
  });

  it("downloads a proposal document when clicking Download", async () => {
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockResolvedValue(sampleProposal);
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockResolvedValue(sampleDocs);
    const dlSpy = vi
      .spyOn(apiClient, "downloadPublicProposalDocument")
      .mockResolvedValue(undefined);

    render(<PublicFacultyProposalReviewPage token="valid-tok" />);

    await waitFor(() => {
      expect(screen.getByText("cloud-syllabus.pdf")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /download/i }));

    await waitFor(() => {
      expect(dlSpy).toHaveBeenCalledWith("valid-tok", "doc-1", "cloud-syllabus.pdf");
    });
  });

  it("approves a valid invitation and prevents duplicate clicks while submitting", async () => {
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockResolvedValue(sampleProposal);
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockResolvedValue(sampleDocs);

    let resolveDecision!: (val: {
      id: string;
      status: string;
      remarks?: string | null;
    }) => void;
    const decisionSpy = vi
      .spyOn(apiClient, "submitPublicFacultyDecision")
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveDecision = resolve;
          }),
      );

    render(<PublicFacultyProposalReviewPage token="valid-tok" />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /approve request/i })).toBeInTheDocument();
    });

    const approveBtn = screen.getByRole("button", { name: /approve request/i });
    fireEvent.click(approveBtn);
    fireEvent.click(approveBtn);

    expect(decisionSpy).toHaveBeenCalledTimes(1);
    expect(decisionSpy).toHaveBeenCalledWith("valid-tok", {
      decision: "approved",
      remarks: undefined,
    });

    resolveDecision({ id: "perm-123", status: "approved", remarks: null });

    await waitFor(() => {
      expect(screen.getByText(/upload permission approved/i)).toBeInTheDocument();
    });
  });

  it("requires remarks when rejecting and submits rejection with remarks", async () => {
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockResolvedValue(sampleProposal);
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockResolvedValue(sampleDocs);
    const decisionSpy = vi
      .spyOn(apiClient, "submitPublicFacultyDecision")
      .mockResolvedValue({
        id: "perm-123",
        status: "rejected",
        remarks: "Missing week-by-week lab schedule.",
      });

    render(<PublicFacultyProposalReviewPage token="valid-tok" />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /reject request/i })).toBeInTheDocument();
    });

    // Reject without remarks -> blocked client-side
    fireEvent.click(screen.getByRole("button", { name: /reject request/i }));
    expect(decisionSpy).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /remarks are required when rejecting/i,
    );

    // Add remarks and reject -> succeeds
    fireEvent.change(screen.getByPlaceholderText(/provide feedback or reason/i), {
      target: { value: "Missing week-by-week lab schedule." },
    });
    fireEvent.click(screen.getByRole("button", { name: /reject request/i }));

    await waitFor(() => {
      expect(decisionSpy).toHaveBeenCalledWith("valid-tok", {
        decision: "rejected",
        remarks: "Missing week-by-week lab schedule.",
      });
      expect(screen.getByText(/upload permission rejected/i)).toBeInTheDocument();
    });
  });

  it("hides proposal documents and decision controls for invalid, expired, or already-used tokens", async () => {
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockRejectedValue(
      new apiClient.ApiError(404, "Invalid or expired invitation"),
    );
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockRejectedValue(
      new apiClient.ApiError(404, "Invalid or expired invitation"),
    );

    render(<PublicFacultyProposalReviewPage token="expired-tok" />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /invalid, expired, or has already been used/i,
      );
    });

    expect(screen.queryByText("cloud-syllabus.pdf")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve request/i })).not.toBeInTheDocument();

    // Also verify already-decided status returned from backend
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockResolvedValue({
      ...sampleProposal,
      status: "approved",
    });
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockResolvedValue(sampleDocs);

    render(<PublicFacultyProposalReviewPage token="used-tok" />);

    await waitFor(() => {
      expect(screen.getByText(/already been used/i)).toBeInTheDocument();
    });
  });

  it("surfaces API errors gracefully when decision submission fails", async () => {
    vi.spyOn(apiClient, "fetchPublicFacultyProposal").mockResolvedValue(sampleProposal);
    vi.spyOn(apiClient, "fetchPublicProposalDocuments").mockResolvedValue(sampleDocs);
    vi.spyOn(apiClient, "submitPublicFacultyDecision").mockRejectedValue(
      new apiClient.ApiError(500, "Server error saving decision"),
    );

    render(<PublicFacultyProposalReviewPage token="valid-tok" />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /approve request/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /approve request/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/server error saving decision/i);
    });
  });
});
