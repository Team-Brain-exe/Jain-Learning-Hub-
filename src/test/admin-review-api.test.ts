import { afterEach, describe, expect, it, vi } from "vitest";

import { assignCourseReviewer, fetchAdminReviewQueue } from "@/lib/api-client";

describe("admin course review API", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the agreed paths, method and body", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response("[]"));
    vi.stubGlobal("fetch", fetchMock);

    await fetchAdminReviewQueue("SUBMITTED");
    await assignCourseReviewer("c1", "fac_1");

    expect(fetchMock.mock.calls[0]?.[0]).toContain(
      "/api/courses/admin/review-queue?status=SUBMITTED",
    );
    expect(fetchMock.mock.calls[1]?.[0]).toContain("/api/courses/admin/c1/reviewer");
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ reviewer_id: "fac_1" }),
    });
  });
});
