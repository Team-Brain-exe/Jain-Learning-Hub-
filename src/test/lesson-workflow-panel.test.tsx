import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LessonWorkflowPanel } from "@/components/studio/LessonWorkflowPanel";
import * as apiClient from "@/lib/api-client";

vi.mock("@tanstack/react-router", () => ({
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

const baseCourse: apiClient.BackendCourse = {
  id: "course-1",
  creator_id: "stu-1",
  permission_id: "perm-1",
  title: "Algorithms Studio",
  slug: "algorithms-studio",
  description: "Incremental algorithms course.",
  category: "academic",
  level: "intermediate",
  status: "DRAFT",
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
  modules: [
    {
      id: "mod-1",
      course_id: "course-1",
      title: "Module 1: Searching",
      description: "Core search algorithms",
      order_index: 0,
      lessons: [
        {
          id: "les-draft",
          module_id: "mod-1",
          title: "Linear Search",
          content: "Scan items sequentially.",
          duration_minutes: 15,
          order_index: 0,
        },
        {
          id: "les-approved",
          module_id: "mod-1",
          title: "Binary Search",
          content: "Divide sorted array in half.",
          duration_minutes: 20,
          order_index: 1,
        },
      ],
    },
  ],
};

describe("LessonWorkflowPanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "fetchLessonVersions").mockResolvedValue([]);
  });

  it("creates modules and saves individual lesson drafts incrementally", async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    const createModSpy = vi
      .spyOn(apiClient, "createCourseModule")
      .mockResolvedValue({
        id: "mod-2",
        course_id: "course-1",
        title: "Module 2: Sorting",
        order_index: 1,
      });
    const createLesSpy = vi
      .spyOn(apiClient, "createModuleLesson")
      .mockResolvedValue({
        id: "ver-new",
        lesson_id: "les-new",
        version_number: 1,
        title: "Jump Search",
        content: "Block-based search.",
        duration_minutes: 12,
        status: "DRAFT",
        is_live: false,
      });

    render(<LessonWorkflowPanel course={baseCourse} onCourseReload={reload} />);

    // Add module
    fireEvent.change(screen.getByPlaceholderText(/module 1: foundations/i), {
      target: { value: "Module 2: Sorting" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add module/i }));

    await waitFor(() => {
      expect(createModSpy).toHaveBeenCalledWith("course-1", {
        title: "Module 2: Sorting",
        description: null,
      });
    });

    // Add lesson draft
    fireEvent.change(screen.getByPlaceholderText(/new lesson title/i), {
      target: { value: "Jump Search" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add lesson draft/i }));

    await waitFor(() => {
      expect(createLesSpy).toHaveBeenCalledWith("mod-1", {
        title: "Jump Search",
        content: null,
        duration_minutes: 10,
      });
    });
  });

  it("supports independent lesson submission, version history, publishing, and scheduling while blocking unapproved lessons", async () => {
    const reload = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(apiClient, "fetchLessonVersions").mockImplementation(async (lessonId) => {
      if (lessonId === "les-approved") {
        return [
          {
            id: "ver-1",
            lesson_id: "les-approved",
            version_number: 1,
            title: "Binary Search",
            content: "Old draft",
            duration_minutes: 20,
            status: "CHANGES_REQUESTED",
            feedback: "Add complexity proof.",
            is_live: false,
          },
          {
            id: "ver-2",
            lesson_id: "les-approved",
            version_number: 2,
            title: "Binary Search",
            content: "Divide sorted array in half (O(log n)).",
            duration_minutes: 20,
            status: "APPROVED",
            feedback: "Looks great!",
            is_live: false,
          },
        ];
      }
      return [
        {
          id: "ver-draft-1",
          lesson_id: "les-draft",
          version_number: 1,
          title: "Linear Search",
          content: "Scan items sequentially.",
          duration_minutes: 15,
          status: "DRAFT",
          is_live: false,
        },
      ];
    });

    const submitSpy = vi
      .spyOn(apiClient, "submitLessonForReview")
      .mockResolvedValue({
        id: "ver-draft-1",
        lesson_id: "les-draft",
        version_number: 1,
        title: "Linear Search",
        content: "Scan items sequentially.",
        duration_minutes: 15,
        status: "IN_REVIEW",
        is_live: false,
      });

    const publishSpy = vi
      .spyOn(apiClient, "publishLessonVersion")
      .mockResolvedValue({
        id: "ver-2",
        lesson_id: "les-approved",
        version_number: 2,
        title: "Binary Search",
        content: "Divide sorted array in half (O(log n)).",
        duration_minutes: 20,
        status: "APPROVED",
        feedback: "Looks great!",
        is_live: true,
        published_at: "2026-12-26T14:00:00Z",
      });

    render(<LessonWorkflowPanel course={baseCourse} onCourseReload={reload} />);

    // Open Version History for both lessons to load versions
    const historyButtons = screen.getAllByRole("button", { name: /version history/i });
    fireEvent.click(historyButtons[0]!);
    fireEvent.click(historyButtons[1]!);

    await waitFor(() => {
      expect(screen.getAllByText(/approved \(unpublished\)/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/add complexity proof/i)).toBeInTheDocument();
    });

    // Unapproved lesson (Linear Search) has Publish Now disabled
    const publishButtons = screen.getAllByRole("button", { name: /publish now/i });
    expect(publishButtons[0]).toBeDisabled();
    expect(publishButtons[1]).toBeEnabled();

    // Submit Linear Search independently
    const submitButtons = screen.getAllByRole("button", { name: /submit for review/i });
    fireEvent.click(submitButtons[0]!);
    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith("les-draft");
    });

    // Publish Binary Search immediately
    fireEvent.click(publishButtons[1]!);
    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith("ver-2");
    });
    expect(screen.getByText(/^published lessons \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/^unpublished lessons \(1\)/i)).toBeInTheDocument();
  });

  it("allows scheduling and cancelling scheduled publication for approved lessons", async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    const futureDate = "2027-01-15T10:30";

    vi.spyOn(apiClient, "fetchLessonVersions").mockImplementation(async (id) => id !== "les-approved" ? [] : [
      {
        id: "ver-app",
        lesson_id: "les-approved",
        version_number: 1,
        title: "Binary Search",
        content: "Content",
        duration_minutes: 20,
        status: "APPROVED",
        is_live: false,
      },
    ]);

    const scheduleSpy = vi
      .spyOn(apiClient, "publishLessonVersion")
      .mockResolvedValue({
        id: "ver-app",
        lesson_id: "les-approved",
        version_number: 1,
        title: "Binary Search",
        content: "Content",
        duration_minutes: 20,
        status: "APPROVED",
        is_live: false,
        publish_at: "2027-01-15T05:00:00Z",
      });

    const cancelSpy = vi
      .spyOn(apiClient, "cancelLessonSchedule")
      .mockResolvedValue({
        id: "ver-app",
        lesson_id: "les-approved",
        version_number: 1,
        title: "Binary Search",
        content: "Content",
        duration_minutes: 20,
        status: "APPROVED",
        is_live: false,
        publish_at: null,
      });

    render(<LessonWorkflowPanel course={baseCourse} onCourseReload={reload} />);

    // Load versions for Binary Search
    const historyButtons = screen.getAllByRole("button", { name: /version history/i });
    fireEvent.click(historyButtons[1]!);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /schedule publication/i })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: /schedule publication/i }));
    fireEvent.change(screen.getByLabelText(/publish date & time/i), {
      target: { value: futureDate },
    });
    fireEvent.click(screen.getByRole("button", { name: /confirm schedule/i }));

    await waitFor(() => {
      expect(scheduleSpy).toHaveBeenCalledWith("ver-app", expect.any(String));
      expect(screen.getByText(/scheduled to publish on/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /cancel schedule/i }));
    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith("ver-app");
    });
  });
});

describe("LessonWorkflowPanel on first load", () => {
  it("shows saved drafts and keeps a live lesson listed as published", async () => {
    const version = {
      lesson_id: "les-draft",
      title: "Linear Search",
      duration_minutes: 15,
    };
    vi.spyOn(apiClient, "fetchLessonVersions").mockImplementation(async (id) =>
      id === "les-draft"
        ? [
            { ...version, id: "v1", version_number: 1, status: "APPROVED", is_live: true },
            {
              ...version,
              id: "v2",
              version_number: 2,
              content: "Unpublished rewrite",
              status: "DRAFT",
              is_live: false,
            },
          ]
        : [],
    );

    render(<LessonWorkflowPanel course={baseCourse} onCourseReload={vi.fn()} />);

    expect(await screen.findByDisplayValue("Unpublished rewrite")).toBeInTheDocument();
    expect(screen.getByText(/^published lessons \(1\)/i)).toBeInTheDocument();
  });
});

describe("LessonWorkflowPanel video", () => {
  it("saves a finalized upload against the lesson it was chosen for", async () => {
    vi.spyOn(apiClient, "fetchLessonVersions").mockResolvedValue([]);
    vi.spyOn(apiClient, "uploadCourseVideo").mockResolvedValue({
      id: "asset-9",
      upload_status: "FINALIZED",
    } as apiClient.BackendMediaAsset);
    const save = vi.spyOn(apiClient, "updateLessonDraft").mockResolvedValue({
      id: "v9",
      lesson_id: "les-draft",
      version_number: 1,
      title: "Linear Search",
      duration_minutes: 15,
      status: "DRAFT",
      is_live: false,
      media_asset_id: "asset-9",
    });

    render(<LessonWorkflowPanel course={baseCourse} onCourseReload={vi.fn()} />);
    const [first] = await screen.findAllByLabelText("Lesson video");
    await waitFor(() => expect(first).toBeEnabled());
    fireEvent.change(first!, {
      target: { files: [new File(["x"], "a.mp4", { type: "video/mp4" })] },
    });

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith("les-draft", { media_asset_id: "asset-9" }),
    );
  });
});
