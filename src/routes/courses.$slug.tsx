import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  PlayCircle,
  Star,
  Users,
  BarChart,
  Layers,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { allCourses, findCourse, usePlatform } from "@/data/platform";
import type { Course } from "@/data/courses";
import { LevelBadge } from "@/components/courses/CourseCard";
import { useAuth } from "@/hooks/use-auth";
import { enroll, useEnrollments } from "@/hooks/use-enrollment";
import { fetchCourses, getStoredToken } from "@/lib/api-client";
import { mapBackendCourse } from "@/lib/backend-course-mapper";

export const Route = createFileRoute("/courses/$slug")({
  loader: ({ params }) => {
    const course = findCourse(params.slug);
    return { course: (course ?? null) as Course | null };
  },
  head: ({ loaderData }) => ({
    meta: loaderData?.course
      ? [
          { title: `${loaderData.course.title} — JAIN FET Learning Hub` },
          { name: "description", content: loaderData.course.description },
          { property: "og:title", content: loaderData.course.title },
          { property: "og:description", content: loaderData.course.description },
          { property: "og:type", content: "article" },
          { name: "twitter:card", content: "summary_large_image" },
        ]
      : [
          { title: "Course not found — JAIN FET Learning Hub" },
          { name: "robots", content: "noindex" },
        ],
  }),
  notFoundComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Course not found</h1>
      <Link to="/courses" className="mt-4 inline-block font-semibold text-primary">
        Browse all courses
      </Link>
    </div>
  ),
  component: CourseDetail,
});

function CourseDetail() {
  const { course: loaded } = Route.useLoaderData();
  const { slug } = Route.useParams();
  const state = usePlatform();
  const { token } = useAuth();

  const localCourse = loaded ?? allCourses(state).find((course) => course.slug === slug) ?? null;

  const [backendCourse, setBackendCourse] = useState<Course | null>(null);
  const [backendLoading, setBackendLoading] = useState(Boolean(token && !localCourse));
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (!token) {
      setBackendLoading(false);
      setBackendCourse(null);
      setBackendError(null);

      return () => {
        active = false;
      };
    }

    setBackendLoading(true);
    setBackendError(null);

    fetchCourses()
      .then((courses) => {
        if (!active) return;

        const match = courses.find(
          (course) => course.slug === slug && course.status.toUpperCase() === "PUBLISHED",
        );

        setBackendCourse(match ? mapBackendCourse(match) : null);
      })
      .catch((error: unknown) => {
        if (!active) return;

        setBackendCourse(null);
        setBackendError(
          error instanceof Error ? error.message : "Unable to load course details from the server.",
        );
      })
      .finally(() => {
        if (active) setBackendLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, token]);

  const currentBackendCourse = backendCourse?.slug === slug ? backendCourse : null;

  // Keep local course content while attaching its backend ID.
  const course =
    localCourse && currentBackendCourse
      ? { ...localCourse, backendId: currentBackendCourse.backendId }
      : (localCourse ?? currentBackendCourse);

  if (!course && backendLoading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-muted-foreground">Loading course...</p>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Course not found</h1>
        <Link to="/courses" className="mt-4 inline-block font-semibold text-primary">
          Browse all courses
        </Link>
      </div>
    );
  }

  return <CourseView course={course} backendError={backendError} />;
}

function CourseView({ course, backendError }: { course: Course; backendError: string | null }) {
  const enrolled = useEnrollments().includes(course.slug);
  const [open, setOpen] = useState<number[]>([0]);
  const [enrolling, setEnrolling] = useState(false);

  const total = course.modules.reduce((count, module) => count + module.lessons.length, 0);

  const onEnroll = async () => {
    if (enrolling) return;

    setEnrolling(true);

    try {
      await enroll(course.slug, course.backendId);

      toast.success(`You're enrolled in ${course.title}`, {
        description: getStoredToken()
          ? "Your enrollment has been saved to your account."
          : "Demo enrollment saved on this device. Find it in My Learning.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Enrollment failed. Please try again.");
    } finally {
      setEnrolling(false);
    }
  };

  const instructorInitials = course.instructor.name
    .replace(/^(Dr\.|Prof\.)\s/, "")
    .split(" ")
    .map((part) => part[0])
    .join("");

  return (
    <div>
      <section className="border-b border-border bg-secondary">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_380px]">
          <div>
            <nav className="text-sm text-muted-foreground">
              <Link to="/courses" className="hover:text-primary">
                Courses
              </Link>{" "}
              ›{" "}
              <Link
                to="/courses"
                search={{ category: course.category }}
                className="hover:text-primary"
              >
                {course.category}
              </Link>
            </nav>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {course.title}
            </h1>

            <p className="mt-4 max-w-2xl text-lg text-foreground/80">{course.description}</p>

            <div className="mt-6 flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-navy text-sm font-bold text-navy-foreground">
                {instructorInitials}
              </span>
              <div>
                <p className="text-sm">
                  Instructor:{" "}
                  <span className="font-semibold text-primary">{course.instructor.name}</span>
                </p>
                <p className="text-xs text-muted-foreground">{course.instructor.role}</p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              {enrolled ? (
                <Link
                  to="/my-learning"
                  className="inline-flex h-12 items-center gap-2 rounded-md bg-success px-8 font-semibold text-primary-foreground"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  Enrolled · Go to My Learning
                </Link>
              ) : (
                <button
                  onClick={onEnroll}
                  disabled={enrolling || (!!getStoredToken() && !course.backendId)}
                  className="inline-flex h-12 items-center rounded-md bg-primary px-8 font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {enrolling ? "Enrolling..." : "Enroll in Course"}
                </button>
              )}
            </div>

            <p className="mt-3 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">
                {course.learners.toLocaleString()}
              </span>{" "}
              already enrolled
            </p>
            {backendError && getStoredToken() && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                Enrollment is unavailable: {backendError}
              </p>
            )}
          </div>

          <img
            src={course.thumbnail}
            alt={course.title}
            width={1024}
            height={640}
            className="hidden aspect-[16/10] w-full rounded-xl border border-border object-cover shadow-card lg:block"
          />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="-mt-px grid grid-cols-2 divide-border rounded-b-xl border border-t-0 border-border bg-card shadow-card md:grid-cols-4 md:divide-x">
          {[
            [Layers, `${course.modules.length} modules`, `${total} lessons`],
            [BarChart, `${course.level} level`, course.category],
            [
              Clock,
              course.weeks > 0 ? `${course.weeks} weeks` : "Self-paced",
              "Learn at your own pace",
            ],
            [Star, course.rating ? `${course.rating} rating` : "New course", course.type],
          ].map(([Icon, title, subtitle]) => {
            const IconComponent = Icon as typeof Star;

            return (
              <div key={title as string} className="flex items-start gap-3 p-5">
                <IconComponent className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <p className="font-semibold">{title as string}</p>
                  <p className="text-sm text-muted-foreground">{subtitle as string}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          {course.outcomes.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-xl font-bold">What you'll learn</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {course.outcomes.map((outcome) => (
                  <li key={outcome} className="flex gap-2.5 text-sm">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                    {outcome}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="text-xl font-bold">About this course</h2>
            <p className="mt-3 text-foreground/80">{course.overview}</p>
          </section>

          {course.prerequisites.length > 0 && (
            <section>
              <h2 className="text-xl font-bold">Prerequisites</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-foreground/80">
                {course.prerequisites.map((prerequisite) => (
                  <li key={prerequisite}>{prerequisite}</li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <div className="flex items-end justify-between">
              <h2 className="text-xl font-bold">Course curriculum</h2>
              <button
                onClick={() =>
                  setOpen(
                    open.length === course.modules.length
                      ? []
                      : course.modules.map((_, index) => index),
                  )
                }
                className="text-sm font-semibold text-primary"
              >
                {open.length === course.modules.length ? "Collapse all" : "Expand all"}
              </button>
            </div>

            {course.modules.length === 0 ? (
              <p className="mt-4 rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                Course lessons have not been added yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {course.modules.map((module, index) => {
                  const isOpen = open.includes(index);
                  const minutes = module.lessons.reduce(
                    (count, lesson) => count + lesson.minutes,
                    0,
                  );

                  return (
                    <div key={module.title}>
                      <button
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpen(isOpen ? open.filter((item) => item !== index) : [...open, index])
                        }
                        className="flex w-full items-center justify-between gap-4 p-5 text-left transition hover:bg-muted"
                      >
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground">
                            MODULE {index + 1}
                          </p>
                          <p className="mt-0.5 font-semibold">{module.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {module.lessons.length} lessons · {minutes} min
                          </p>
                        </div>

                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-primary transition ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <ul className="border-t border-border bg-background px-5 py-2">
                          {module.lessons.map((lesson) => (
                            <li
                              key={lesson.title}
                              className="flex items-center justify-between py-2.5 text-sm"
                            >
                              <span className="flex items-center gap-2.5">
                                <PlayCircle className="h-4 w-4 text-primary" />
                                {lesson.title}
                              </span>
                              <span className="text-muted-foreground">{lesson.minutes} min</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <LevelBadge level={course.level} />

            <p className="mt-3 font-bold">{course.title}</p>

            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              {course.learners.toLocaleString()} learners
            </p>

            {enrolled ? (
              <Link
                to="/my-learning"
                className="mt-5 flex h-11 items-center justify-center rounded-md bg-success text-sm font-semibold text-primary-foreground"
              >
                Enrolled · Go to My Learning
              </Link>
            ) : (
              <button
                onClick={onEnroll}
                disabled={enrolling || (!!getStoredToken() && !course.backendId)}
                className="mt-5 h-11 w-full rounded-md bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {enrolling ? "Enrolling..." : "Enroll in Course"}
              </button>
            )}

            <p className="mt-3 text-xs text-muted-foreground">
              {getStoredToken()
                ? "Your enrollment is synced with your account."
                : "Demo enrollment — saved on this device only."}
            </p>
          </div>

          {course.type === "Student Creator" && (
            <div className="rounded-xl border border-border bg-card p-5 text-sm">
              <p className="font-semibold text-success">Faculty reviewed</p>
              <p className="mt-1 text-muted-foreground">
                Created by a student and approved by faculty after AI-assisted checks.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
