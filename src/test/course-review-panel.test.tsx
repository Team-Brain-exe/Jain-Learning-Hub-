import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CourseReviewPanel } from "@/components/admin/CourseReviewPanel";
import { ApiError, fetchFacultyDirectory } from "@/lib/api-client";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  fetchFacultyDirectory: vi.fn(),
}));

const directory = vi.mocked(fetchFacultyDirectory);
const faculty = {
  id: "fac_1",
  name: "Dr. Asha Rao",
  email: "asha@jain.ac.in",
  department: "CSE",
  is_active: true,
};

describe("CourseReviewPanel", () => {
  beforeEach(() => {
    directory.mockReset();
  });

  it("shows loading, then the faculty returned by the backend", async () => {
    directory.mockResolvedValue([faculty]);
    render(<CourseReviewPanel />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading faculty");
    expect(await screen.findByText("Dr. Asha Rao")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    directory.mockResolvedValue([]);
    render(<CourseReviewPanel />);
    expect(await screen.findByText("No active faculty in the directory")).toBeInTheDocument();
  });

  it.each([
    [new ApiError(401, "x"), "session has expired"],
    [new ApiError(403, "x"), "don’t have permission"],
    [new TypeError("Failed to fetch"), "Couldn’t reach the server"],
  ])("explains %s", async (error, text) => {
    directory.mockRejectedValue(error);
    render(<CourseReviewPanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("retries after an error", async () => {
    directory.mockRejectedValueOnce(new ApiError(500, "Server error")).mockResolvedValue([faculty]);
    render(<CourseReviewPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Dr. Asha Rao")).toBeInTheDocument();
  });

  it("disables refresh while a request is in progress", () => {
    directory.mockReturnValue(new Promise(() => {}));
    render(<CourseReviewPanel />);
    const button = screen.getByRole("button", { name: "Refresh" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(directory).toHaveBeenCalledTimes(1);
  });
});
