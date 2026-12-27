import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LessonReviewQueue } from "@/components/faculty/LessonReviewQueue";
import * as api from "@/lib/api-client";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const row: api.PendingLessonReview = {
  id: "ver-1",
  lesson_id: "les-1",
  version_number: 2,
  title: "Binary Search",
  content: "Halve the range.",
  duration_minutes: 20,
  status: "IN_REVIEW",
  is_live: false,
  course_id: "course-1",
  course_title: "Algorithms",
  module_title: "Searching",
};

describe("LessonReviewQueue", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api, "fetchPendingLessonReviews").mockResolvedValue([row]);
  });

  it("approves a lesson and removes it from the queue", async () => {
    const review = vi.spyOn(api, "reviewLessonVersion").mockResolvedValue(row);
    render(<LessonReviewQueue />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(() => expect(review).toHaveBeenCalledWith("ver-1", { decision: "approve" }));
    expect(await screen.findByText(/no lessons are waiting/i)).toBeInTheDocument();
  });

  it("needs feedback before requesting changes or rejecting", async () => {
    const review = vi.spyOn(api, "reviewLessonVersion").mockResolvedValue(row);
    render(<LessonReviewQueue />);
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));
    expect(review).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Add a proof." } });
    fireEvent.click(screen.getByRole("button", { name: "Request changes" }));
    await waitFor(() =>
      expect(review).toHaveBeenCalledWith("ver-1", {
        decision: "request_changes",
        feedback: "Add a proof.",
      }),
    );
  });

  it("offers a retry when loading fails", async () => {
    vi.spyOn(api, "fetchPendingLessonReviews")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue([row]);
    render(<LessonReviewQueue />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Binary Search")).toBeInTheDocument();
  });
});
