import { useSyncExternalStore } from "react";
import {
  enrollInCourse,
  recordLessonProgress,
  fetchMyEnrollments,
  fetchCourses,
  fetchCourseProgress,
  getStoredToken,
} from "@/lib/api-client";
import { flattenLessons, type Course } from "@/data/courses";

// Learner state kept in this browser and synchronized with backend API when authenticated.
const KEY = "jfet-learner-v2";
const LEGACY = "jfet-enrollments";

export interface LearnerState {
  enrolled: string[];
  completed: Record<string, string[]>;
  last: Record<string, string>;
  accessed: Record<string, number>;
}

const EMPTY: LearnerState = {
  enrolled: [],
  completed: {},
  last: {},
  accessed: {},
};

const listeners = new Set<() => void>();
let cache: LearnerState | null = null;

function read(): LearnerState {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;

  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      cache = { ...EMPTY, ...JSON.parse(raw) };
    } else {
      cache = {
        ...EMPTY,
        enrolled: JSON.parse(localStorage.getItem(LEGACY) || "[]"),
      };
    }
  } catch {
    cache = EMPTY;
  }

  return cache!;
}

function write(next: LearnerState) {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

export const enroll = (slug: string, courseId?: string) => {
  const state = read();

  write({
    ...state,
    enrolled: Array.from(new Set([...state.enrolled, slug])),
    accessed: {
      ...state.accessed,
      [slug]: state.accessed[slug] ?? Date.now(),
    },
  });

  if (getStoredToken()) {
    enrollInCourse(courseId ?? slug).catch(() => {
      // Keep the local state available if the API request fails.
    });
  }
};

export const setLessonComplete = (
  slug: string,
  lessonId: string,
  done: boolean,
  backendLessonId?: string,
) => {
  const state = read();
  const current = new Set(state.completed[slug] ?? []);

  if (done) current.add(lessonId);
  else current.delete(lessonId);

  write({
    ...state,
    completed: {
      ...state.completed,
      [slug]: [...current],
    },
  });

  // Only backend lessons have UUIDs accepted by the progress endpoint.
  if (getStoredToken() && backendLessonId) {
    recordLessonProgress(backendLessonId, done).catch(() => {
      // Keep the local state available if the API request fails.
    });
  }
};

export const syncEnrollmentsFromApi = async (): Promise<string[]> => {
  if (!getStoredToken()) return [];

  try {
    const [enrollments, courses] = await Promise.all([
      fetchMyEnrollments(),
      fetchCourses(),
    ]);

    const slugByCourseId = new Map(
      courses.map((course) => [course.id, course.slug]),
    );

    const syncedSlugs = enrollments
      .map((enrollment) => slugByCourseId.get(enrollment.course_id))
      .filter((slug): slug is string => Boolean(slug));

    const knownBackendSlugs = new Set(courses.map((course) => course.slug));
    const state = read();

    // Remove stale backend course entries but preserve local/demo enrollments.
    const localOnlySlugs = state.enrolled.filter(
      (slug) => !knownBackendSlugs.has(slug),
    );

    write({
      ...state,
      enrolled: Array.from(new Set([...localOnlySlugs, ...syncedSlugs])),
    });

    return syncedSlugs;
  } catch {
    // Ignore network or authentication errors.
    return [];
  }
};

export const syncCourseProgressFromApi = async (course: Course) => {
  if (!course.backendId || !getStoredToken()) return;

  try {
    const progress = await fetchCourseProgress(course.backendId);
    const backendCompletedIds = new Set(progress.completed_lesson_ids ?? []);

    const completedLessonIds = flattenLessons(course)
      .filter(
        (lesson) =>
          Boolean(lesson.backendId) &&
          backendCompletedIds.has(lesson.backendId!),
      )
      .map((lesson) => lesson.id);

    const state = read();

    write({
      ...state,
      completed: {
        ...state.completed,
        [course.slug]: completedLessonIds,
      },
    });
  } catch {
    // Leave the existing local progress untouched if the API is unavailable.
  }
};

export const visitLesson = (slug: string, lessonId: string) => {
  const state = read();

  write({
    ...state,
    enrolled: state.enrolled.includes(slug)
      ? state.enrolled
      : [...state.enrolled, slug],
    last: {
      ...state.last,
      [slug]: lessonId,
    },
    accessed: {
      ...state.accessed,
      [slug]: Date.now(),
    },
  });
};

const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
};

export function useLearner() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useEnrollments() {
  return useLearner().enrolled;
}
