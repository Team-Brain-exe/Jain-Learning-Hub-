import { localId } from "@/lib/local-id";
import { useMemo, useSyncExternalStore } from "react";

// Demo lesson Q&A, kept in this browser only until a backend exists.
// Lesson ids are positional ("<module>-<lesson>"), so threads can drift if a course is reordered.
const KEY = "jain-lesson-qa-v1";

export interface QaReply {
  id: string;
  author: string;
  text: string;
  created: string;
}

export interface QaThread {
  id: string;
  course: string;
  lesson: string;
  author: string;
  title: string;
  body: string;
  created: string;
  replies: QaReply[];
}

const EMPTY: QaThread[] = [];
const listeners = new Set<() => void>();
let cache: QaThread[] | null = null;

function read(): QaThread[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(parsed) ? (parsed as QaThread[]) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: QaThread[]) {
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
export function _resetQaStore() {
  cache = null;
}

export function askQuestion(
  course: string,
  lesson: string,
  author: string,
  title: string,
  body: string,
): QaThread | null {
  const t = title.trim();
  if (!t) return null;
  const thread: QaThread = {
    id: localId(),
    course,
    lesson,
    author,
    title: t,
    body: body.trim(),
    created: new Date().toISOString(),
    replies: [],
  };
  write([...read(), thread]);
  return thread;
}

export function addReply(threadId: string, author: string, text: string) {
  const clean = text.trim();
  const all = read();
  if (!clean || !all.some((t) => t.id === threadId)) return;
  const reply: QaReply = {
    id: localId(),
    author,
    text: clean,
    created: new Date().toISOString(),
  };
  write(all.map((t) => (t.id === threadId ? { ...t, replies: [...t.replies, reply] } : t)));
}

/** Questions for one lesson, newest first. */
export function useLessonQa(course: string, lesson: string): QaThread[] {
  const all = useSyncExternalStore(subscribe, read, () => EMPTY);
  return useMemo(
    () => all.filter((t) => t.course === course && t.lesson === lesson).reverse(),
    [all, course, lesson],
  );
}
