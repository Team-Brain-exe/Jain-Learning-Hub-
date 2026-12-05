import { localId } from "@/lib/local-id";
import { useMemo, useSyncExternalStore } from "react";

// Personal lesson notes, kept in this browser only (same pattern as use-enrollment.ts).
// Lesson ids are positional ("<module>-<lesson>"), so notes can drift if a course is reordered.
const KEY = "jain-lesson-notes-v1";

export interface LessonNote {
  id: string;
  course: string;
  lesson: string;
  text: string;
  /** Optional position in the video, in seconds. Typed by the learner. */
  at?: number | undefined;
  created: string;
  updated?: string | undefined;
}

const EMPTY: LessonNote[] = [];
const listeners = new Set<() => void>();
let cache: LessonNote[] | null = null;

function read(): LessonNote[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(parsed) ? (parsed as LessonNote[]) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: LessonNote[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: keep the in-memory copy */
  }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** Test helper: forget the in-memory cache so the next read hits localStorage. */
export function _resetNotesStore() {
  cache = null;
}

/** "" → undefined (no timestamp); "m:ss" or "h:mm:ss" → seconds; anything else → null. */
export function parseTimestamp(input: string): number | null | undefined {
  const s = input.trim();
  if (!s) return undefined;
  const m = /^(?:(\d+):)?(\d+):(\d{2})$/.exec(s);
  if (!m) return null;
  const [, h, mins, secs] = m;
  if (Number(secs) > 59 || (h !== undefined && Number(mins) > 59)) return null;
  return Number(h ?? 0) * 3600 + Number(mins) * 60 + Number(secs);
}

export function formatTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function addNote(
  course: string,
  lesson: string,
  text: string,
  at?: number,
): LessonNote | null {
  const clean = text.trim();
  if (!clean) return null;
  const note: LessonNote = {
    id: localId(),
    course,
    lesson,
    text: clean,
    at,
    created: new Date().toISOString(),
  };
  write([...read(), note]);
  return note;
}

export function updateNote(id: string, text: string, at?: number) {
  const clean = text.trim();
  if (!clean) return;
  write(
    read().map((n) =>
      n.id === id ? { ...n, text: clean, at, updated: new Date().toISOString() } : n,
    ),
  );
}

export function deleteNote(id: string) {
  write(read().filter((n) => n.id !== id));
}

/** All notes for a course, newest first. */
export function useCourseNotes(course: string): LessonNote[] {
  const all = useSyncExternalStore(subscribe, read, () => EMPTY);
  return useMemo(() => all.filter((n) => n.course === course).reverse(), [all, course]);
}
