import type { BackendCourse } from "@/lib/api-client";
import type { Course, Level } from "@/data/courses";
import pythonThumbnail from "@/assets/course-python.jpg";

function mapLevel(level: string): Level {
  const normalized = level.trim().toLowerCase();

  if (normalized === "intermediate") return "Intermediate";
  if (normalized === "advanced") return "Advanced";

  return "Beginner";
}

export function mapBackendCourse(course: BackendCourse): Course {
  const description =
    course.description?.trim() || "A faculty-reviewed course created by a student.";

  const modules = [...(course.modules ?? [])]
    .sort((a, b) => a.order_index - b.order_index)
    .map((module) => ({
      title: module.title,
      lessons: [...(module.lessons ?? [])]
        .sort((a, b) => a.order_index - b.order_index)
        .map((lesson) => ({
          backendId: lesson.id,
          title: lesson.title,
          minutes: lesson.duration_minutes || 0,
          kind: "reading" as const,
          description: lesson.content || undefined,
        })),
    }));

  return {
    backendId: course.id,
    slug: course.slug,
    title: course.title,
    category: course.category,
    level: mapLevel(course.level),
    weeks: 0,
    type: "Student Creator",
    instructor: {
      name: "Student Creator",
      role: "Faculty-reviewed student course",
    },
    description,
    overview: description,
    keywords: [
      course.title,
      course.category,
      course.level,
      "student creator",
      "faculty reviewed",
    ],
    thumbnail: course.thumbnail_url || pythonThumbnail,
    learners: 0,
    rating: 0,
    addedOn: course.updated_at || course.created_at,
    outcomes: [],
    prerequisites: [],
    modules,
  };
}
