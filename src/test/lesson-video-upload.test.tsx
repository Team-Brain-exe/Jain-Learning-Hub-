import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LessonVideoField } from "@/components/studio/LessonVideoField";
import { uploadCourseVideo } from "@/lib/api-client";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const session = { asset_id: "asset-1", upload_url: "/api/uploads/storage/asset-1?sig=x" };
const video = () => new File(["data"], "intro.mp4", { type: "video/mp4" });

function setup(onChange = vi.fn()) {
  const onBusyChange = vi.fn();
  const view = render(
    <LessonVideoField
      assetId={null}
      permissionId="perm-1"
      courseId="course-1"
      onChange={onChange}
      onBusyChange={onBusyChange}
    />,
  );
  return { onChange, onBusyChange, ...view };
}
const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText("Lesson video"), { target: { files: [file] } });

describe("lesson video upload", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("requests, uploads, finalizes, then attaches the asset", async () => {
    fetchMock
      .mockResolvedValueOnce(reply(session))
      .mockResolvedValueOnce(reply({}))
      .mockResolvedValueOnce(reply({ id: "asset-1", upload_status: "FINALIZED" }));
    const { onChange, onBusyChange } = setup();
    choose(video());
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("asset-1"));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toMatchObject({
      permission_id: "perm-1",
      course_id: "course-1",
    });
    await waitFor(() => expect(onBusyChange.mock.calls).toEqual([[true], [false]]));
  });

  it.each([
    ["upload", [reply(session), reply({}, 500)]],
    ["finalize", [reply(session), reply({}), reply({ detail: "Size mismatch" }, 400)]],
  ])("does not attach anything when %s fails, and can retry", async (_step, replies) => {
    for (const r of replies) fetchMock.mockResolvedValueOnce(r);
    const { onChange } = setup();
    choose(video());
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("explains an expired upload link and does not attach", async () => {
    fetchMock.mockResolvedValueOnce(reply(session)).mockResolvedValueOnce(reply({}, 403));
    const { onChange } = setup();
    choose(video());
    expect(await screen.findByRole("alert")).toHaveTextContent("upload link expired");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not attach a cancelled upload", async () => {
    fetchMock.mockImplementation(
      (_url, init: RequestInit) =>
        new Promise((_res, reject) =>
          init.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    );
    const { onChange } = setup();
    choose(video());
    fireEvent.click(await screen.findByRole("button", { name: "Cancel upload" }));
    expect(await screen.findByText("Upload cancelled.")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("rejects unsupported, empty and oversized files without calling the server", async () => {
    const big = video();
    Object.defineProperty(big, "size", { value: 251 * 1024 * 1024 });
    await expect(uploadCourseVideo(new File(["x"], "a.avi", { type: "video/avi" }), "p")).rejects.toThrow("MP4");
    await expect(uploadCourseVideo(new File([], "a.mp4", { type: "video/mp4" }), "p")).rejects.toThrow("empty");
    await expect(uploadCourseVideo(big, "p")).rejects.toThrow("250 MB");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
