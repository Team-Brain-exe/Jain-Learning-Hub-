import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CourseReviewPanel } from "@/components/admin/CourseReviewPanel";
import {
  ApiError,
  assignCourseReviewer,
  fetchAdminReviewQueue,
  fetchFacultyDirectory,
  type AdminReviewQueueItem,
} from "@/lib/api-client";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  assignCourseReviewer: vi.fn(),
  fetchAdminReviewQueue: vi.fn(),
  fetchFacultyDirectory: vi.fn(),
}));

const queue = vi.mocked(fetchAdminReviewQueue);
const assign = vi.mocked(assignCourseReviewer);

const course: AdminReviewQueueItem = {
  id: "c1",
  title: "Signals",
  slug: "signals",
  category: "ECE",
  status: "FACULTY_REVIEW",
  creator_id: "s1",
  creator_name: "Meera",
  creator_email: "meera@jain.ac.in",
  created_at: "2026-12-01T10:00:00",
  updated_at: null,
  faculty_reviewer_id: null,
  faculty_reviewer_name: null,
  faculty_reviewer_email: null,
  review_remarks: null,
};
const result = {
  course_id: "c1",
  status: "FACULTY_REVIEW",
  reviewer_id: "fac_1",
  reviewer_name: "Dr Rao",
  reviewer_email: "rao@jain.ac.in",
  changed: true,
};

async function choose() {
  fireEvent.change(await screen.findByLabelText("Reviewer for Signals"), {
    target: { value: "fac_1" },
  });
}

describe("CourseReviewPanel", () => {
  beforeEach(() => {
    queue.mockReset().mockResolvedValue([course]);
    assign.mockReset().mockResolvedValue(result);
    vi.mocked(fetchFacultyDirectory).mockResolvedValue([
      { id: "fac_1", name: "Dr Rao", email: "rao@jain.ac.in", department: "CSE", is_active: true },
    ]);
  });

  it("shows loading, then the queue", async () => {
    render(<CourseReviewPanel />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading review queue");
    expect(await screen.findByText("Signals")).toBeInTheDocument();
    expect(screen.getByText("Reviewer: Unassigned")).toBeInTheDocument();
  });

  it("shows an empty queue", async () => {
    queue.mockResolvedValue([]);
    render(<CourseReviewPanel />);
    expect(await screen.findByText("No courses waiting for review")).toBeInTheDocument();
  });

  it("retries after a network error", async () => {
    queue.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<CourseReviewPanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent("reach the server");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Signals")).toBeInTheDocument();
  });

  it("assigns and updates the row from the response", async () => {
    render(<CourseReviewPanel />);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    expect(await screen.findByText("Reviewer: Dr Rao")).toBeInTheDocument();
    expect(assign).toHaveBeenCalledWith("c1", "fac_1");
    expect(screen.getByRole("status")).toHaveTextContent("Dr Rao is now reviewing");
  });

  it("reassigns an existing reviewer", async () => {
    queue.mockResolvedValue([
      { ...course, faculty_reviewer_id: "old", faculty_reviewer_name: "Dr Old" },
    ]);
    render(<CourseReviewPanel />);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Reassign" }));
    expect(await screen.findByText("Reviewer: Dr Rao")).toBeInTheDocument();
  });

  it.each([
    [400, "Reviewer is not eligible", "Reviewer is not eligible"],
    [403, "Forbidden", "don’t have permission"],
  ])("explains a %i on assignment", async (status, detail, shown) => {
    assign.mockRejectedValue(new ApiError(status, detail));
    render(<CourseReviewPanel />);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(shown);
  });

  it("reloads the queue after a conflict and keeps the message", async () => {
    assign.mockRejectedValue(new ApiError(409, "Assignment not allowed"));
    render(<CourseReviewPanel />);
    await choose();
    queue.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    expect(await screen.findByText("No courses waiting for review")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Assignment not allowed");
  });

  it("sends only one request on a double click", async () => {
    assign.mockReturnValue(new Promise(() => {}));
    render(<CourseReviewPanel />);
    await choose();
    const button = screen.getByRole("button", { name: "Assign" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
  });

  it("requests the chosen status filter", async () => {
    render(<CourseReviewPanel />);
    await screen.findByText("Signals");
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "SUBMITTED" },
    });
    expect(queue).toHaveBeenLastCalledWith("SUBMITTED");
  });
});
