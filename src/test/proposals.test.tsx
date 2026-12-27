import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StudentProposalsPage } from "@/routes/proposals";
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

const sampleProposal = (
  overrides: Partial<apiClient.CourseProposalResponse> = {},
): apiClient.CourseProposalResponse => ({
  id: "prop-1",
  student_id: "stu-1",
  faculty_id: "fac-1",
  title: "Distributed Systems 101",
  description: "Hands-on introduction to distributed consensus and replication.",
  subject: "Computer Science",
  objectives: "Understand Raft and Paxos consensus algorithms.",
  planned_content: "Module 1: Clocks\nModule 2: Consensus",
  content_format: "mixed",
  sample_asset_id: null,
  status: "DRAFT",
  current_version: 1,
  latest_feedback: null,
  linked_permission_id: null,
  unlocked_course_id: null,
  submitted_at: null,
  reviewed_at: null,
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
  documents: [],
  versions: [],
  reviews: [],
  ...overrides,
});

describe("StudentProposalsPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "fetchFacultyDirectory").mockResolvedValue([
      {
        id: "fac-1",
        name: "Dr. Sharma",
        email: "sharma@jain.ac.in",
        department: "CSE",
        is_active: true,
      },
    ]);
  });

  it("submits a proposal with valid supporting documents and allows removing files before submission", async () => {
    vi.spyOn(apiClient, "fetchMyCourseProposals").mockResolvedValue([]);
    const createSpy = vi
      .spyOn(apiClient, "createCourseProposal")
      .mockResolvedValue(sampleProposal({ id: "prop-new" }));
    const uploadSpy = vi
      .spyOn(apiClient, "uploadCourseProposalDocuments")
      .mockResolvedValue([
        {
          id: "doc-1",
          proposal_id: "prop-new",
          version_number: 1,
          uploader_id: "stu-1",
          file_name: "syllabus.pdf",
          mime_type: "application/pdf",
          file_size_bytes: 1024,
          created_at: "2026-12-20T10:00:00Z",
        },
      ]);
    const submitSpy = vi
      .spyOn(apiClient, "submitCourseProposal")
      .mockResolvedValue(sampleProposal({ id: "prop-new", status: "PENDING" }));

    render(<StudentProposalsPage />);

    await waitFor(() => {
      expect(screen.getByText(/no proposals submitted yet/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/applied machine learning/i), {
      target: { value: "Distributed Systems 101" },
    });
    fireEvent.change(screen.getByPlaceholderText(/computer science/i), {
      target: { value: "Computer Science" },
    });
    fireEvent.change(screen.getByPlaceholderText(/summarize target audience/i), {
      target: { value: "Hands-on introduction to distributed consensus and replication." },
    });
    fireEvent.change(screen.getByPlaceholderText(/list what learners/i), {
      target: { value: "Understand Raft and Paxos consensus algorithms." },
    });
    fireEvent.change(screen.getByPlaceholderText(/module 1: introduction/i), {
      target: { value: "Module 1: Clocks and Ordering" },
    });

    const fileInput = screen.getByLabelText(/upload supporting documents/i);
    const pdfFile = new File(["pdf"], "syllabus.pdf", { type: "application/pdf" });
    const pptxFile = new File(["pptx"], "slides.pptx", {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });
    const badFile = new File(["exe"], "virus.exe", { type: "application/octet-stream" });

    fireEvent.change(fileInput, { target: { files: [pdfFile, pptxFile, badFile] } });

    // Unsupported file rejected, valid files displayed
    expect(screen.getByRole("alert")).toHaveTextContent(/unsupported file format: virus\.exe/i);
    expect(screen.getByText("syllabus.pdf")).toBeInTheDocument();
    expect(screen.getByText("slides.pptx")).toBeInTheDocument();

    // Remove slides.pptx before submission
    fireEvent.click(screen.getByRole("button", { name: /remove slides\.pptx/i }));
    expect(screen.queryByText("slides.pptx")).not.toBeInTheDocument();
    expect(screen.getByText("syllabus.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /submit for review/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(uploadSpy).toHaveBeenCalledWith("prop-new", [pdfFile]);
      expect(submitSpy).toHaveBeenCalledWith("prop-new");
    });
  });

  it("displays faculty feedback, rejection reasons, approval confirmation, and supports editing & resubmitting", async () => {
    vi.spyOn(apiClient, "fetchMyCourseProposals").mockResolvedValue([
      sampleProposal({
        id: "prop-changes",
        title: "Compiler Design",
        status: "CHANGES_REQUESTED",
        latest_feedback: "Please add more lab exercises in Module 2.",
      }),
      sampleProposal({
        id: "prop-rejected",
        title: "Outdated Topic",
        status: "REJECTED",
        latest_feedback: "Duplicates an existing core course.",
        reviews: [
          {
            id: "rev-1",
            proposal_id: "prop-rejected",
            version_number: 1,
            reviewer_id: "fac-1",
            action: "reject",
            comment: null,
            rejection_reason: "Duplicates an existing core course.",
            created_at: "2026-12-21T10:00:00Z",
          },
        ],
      }),
      sampleProposal({
        id: "prop-approved",
        title: "Cloud Native Architecture",
        status: "APPROVED",
        latest_feedback: "Well structured syllabus!",
        linked_permission_id: "perm-1",
        unlocked_course_id: "course-1",
      }),
    ]);

    const updateSpy = vi
      .spyOn(apiClient, "updateCourseProposal")
      .mockResolvedValue(sampleProposal({ id: "prop-changes", status: "CHANGES_REQUESTED" }));
    const resubmitSpy = vi
      .spyOn(apiClient, "resubmitCourseProposal")
      .mockResolvedValue(sampleProposal({ id: "prop-changes", status: "PENDING" }));

    render(<StudentProposalsPage />);

    await waitFor(() => {
      expect(screen.getByText("Compiler Design")).toBeInTheDocument();
    });

    // Statuses, feedback, rejection reason, and approval confirmation visible
    expect(screen.getByText("Changes Requested")).toBeInTheDocument();
    expect(screen.getByText(/please add more lab exercises/i)).toBeInTheDocument();
    expect(screen.getAllByText(/duplicates an existing core course/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/proposal approved! creator studio is now unlocked/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open creator studio/i })).toHaveAttribute(
      "href",
      "/creator/$id",
    );

    // Edit & resubmit flow for CHANGES_REQUESTED
    fireEvent.click(screen.getByRole("button", { name: /edit & revise/i }));
    fireEvent.change(screen.getByPlaceholderText(/module 1: introduction/i), {
      target: { value: "Module 1: Lexing\nModule 2: Parsing + Lab Exercises" },
    });
    fireEvent.click(screen.getByRole("button", { name: /resubmit proposal/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "prop-changes",
        expect.objectContaining({
          planned_content: "Module 1: Lexing\nModule 2: Parsing + Lab Exercises",
        }),
      );
      expect(resubmitSpy).toHaveBeenCalledWith("prop-changes");
    });
  });

  it("shows an expired session prompt when the backend returns 401", async () => {
    vi.spyOn(apiClient, "fetchMyCourseProposals").mockRejectedValue(
      new apiClient.ApiError(401, "Token expired"),
    );

    render(<StudentProposalsPage />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i);
    });
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
  });
});
