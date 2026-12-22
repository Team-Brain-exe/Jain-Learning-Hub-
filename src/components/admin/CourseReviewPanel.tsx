import { useCallback, useEffect, useState } from "react";

import { btnOutline, card, Empty } from "@/components/studio/ui";
import { ApiError, fetchFacultyDirectory, type FacultyDirectoryItem } from "@/lib/api-client";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Your session has expired. Sign in again.";
    if (error.status === 403) return "You don’t have permission to view the faculty directory.";
    return error.message;
  }
  return "Couldn’t reach the server. Check your connection and try again.";
}

/**
 * Real-data part of the admin course review section. The review queue and
 * reviewer assignment wait on backend endpoints that do not exist yet.
 */
export function CourseReviewPanel() {
  const [faculty, setFaculty] = useState<FacultyDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setFaculty(await fetchFacultyDirectory());
    } catch (e) {
      setFaculty([]);
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="font-semibold">Course review queue</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Submitted courses and reviewer assignment aren’t available yet. The server has no admin
          endpoint for them.
        </p>
      </section>

      <section className={card} aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Verified faculty directory</h2>
          <button className={btnOutline} disabled={loading} onClick={() => void load()}>
            {error ? "Try again" : "Refresh"}
          </button>
        </div>

        {loading ? (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            Loading faculty…
          </p>
        ) : error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        ) : faculty.length === 0 ? (
          <div className="mt-3">
            <Empty title="No active faculty in the directory" />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {faculty.map((f) => (
              <li key={f.id} className="py-3">
                <p className="font-medium">{f.name}</p>
                <p className="break-words text-xs text-muted-foreground">
                  {f.department}, {f.email}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
