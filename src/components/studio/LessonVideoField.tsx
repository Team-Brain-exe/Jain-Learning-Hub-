import { useEffect, useId, useRef, useState } from "react";
import { LessonVideo } from "@/components/courses/LessonVideo";
import { fetchMediaAsset, formatApiError, resolveMediaUrl, uploadCourseVideo } from "@/lib/api-client";
import { btnGhost, btnOutline, input } from "@/components/studio/ui";

interface Props {
  assetId: string | null;
  permissionId: string;
  courseId: string;
  disabled?: boolean;
  unsavedHint?: string;
  /** Receives a finalized asset id, or null to remove the video. */
  onChange: (assetId: string | null) => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}

export function LessonVideoField({
  assetId,
  permissionId,
  courseId,
  disabled,
  unsavedHint,
  onChange,
  onBusyChange,
}: Props) {
  const inputId = useId();
  const controller = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  // Leaving the page or removing the lesson cancels the upload.
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => setPreview(null), [assetId]);

  async function upload(selected: File) {
    const current = new AbortController();
    controller.current = current;
    setFile(selected);
    setBusy(true);
    setError("");
    setMessage("");
    onBusyChange?.(true);
    try {
      const asset = await uploadCourseVideo(selected, permissionId, courseId, current.signal);
      if (current.signal.aborted) return;
      if (asset.upload_status !== "FINALIZED") throw new Error("The upload did not finish.");
      await onChange(asset.id);
      setFile(null);
      setMessage(`${selected.name} uploaded.`);
    } catch (err) {
      if (current.signal.aborted) setMessage("Upload cancelled.");
      else setError(formatApiError(err, "Unable to upload the video."));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function view(id: string) {
    setError("");
    try {
      const asset = await fetchMediaAsset(id);
      if (!asset.signed_url) throw new Error("This video is not ready to view.");
      setPreview(resolveMediaUrl(asset.signed_url));
    } catch (err) {
      setError(formatApiError(err, "Unable to load the video."));
    }
  }

  async function remove() {
    setError("");
    setMessage("");
    try {
      await onChange(null);
      setFile(null);
    } catch (err) {
      setError(formatApiError(err, "Unable to remove the video."));
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-sm font-semibold">
        {assetId ? "Replace lesson video" : "Lesson video"}
      </label>
      <input
        id={inputId}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        className={input}
        disabled={disabled || busy}
        onChange={(e) => {
          const selected = e.target.files?.[0];
          e.target.value = "";
          if (selected) void upload(selected);
        }}
      />
      <p className="text-xs text-muted-foreground">MP4, WebM or MOV, up to 250 MB.</p>

      {busy && (
        <div className="flex items-center gap-2 text-sm">
          <span role="status">Uploading {file?.name}…</span>
          <button type="button" className={btnGhost} onClick={() => controller.current?.abort()}>
            Cancel upload
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="text-sm text-destructive">
          {error}
          {file && (
            <button type="button" className={btnGhost} disabled={disabled} onClick={() => void upload(file)}>
              Try again
            </button>
          )}
        </div>
      )}
      {message && !busy && (
        <p role="status" className="text-sm">
          {message} {message.endsWith("uploaded.") && unsavedHint}
        </p>
      )}

      {assetId && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>A video is attached.</span>
          <button type="button" className={btnOutline} onClick={() => void view(assetId)}>
            View video
          </button>
          {!disabled && !busy && (
            <button type="button" className={btnGhost} onClick={() => void remove()}>
              Remove video
            </button>
          )}
        </div>
      )}
      {preview && <LessonVideo url={preview} title="Lesson video" />}
    </div>
  );
}
