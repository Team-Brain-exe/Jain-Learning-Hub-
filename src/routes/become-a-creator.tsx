import { createFileRoute, Link } from "@tanstack/react-router";
import { Bot, FileUp, PenLine, UserCheck } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/become-a-creator")({
  head: () => ({
    meta: [
      { title: "Become a Creator — JAIN FET Learning Hub" },
      {
        name: "description",
        content: "Share your knowledge by creating faculty-reviewed courses.",
      },
      { property: "og:title", content: "Become a Creator — JAIN FET Learning Hub" },
      {
        property: "og:description",
        content: "Share your knowledge by creating faculty-reviewed courses.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Creator,
});

function Creator() {
  const { user } = useAuth();

  const steps = [
    [PenLine, "Submit your proposal", "Explain what you intend to teach and upload supporting documents."],
    [FileUp, "Faculty permission", "Faculty reviews your proposal and decides whether to grant creator access."],
    [Bot, "Create and verify", "Build your course and run AI-assisted checks."],
    [UserCheck, "Final faculty approval", "Faculty reviews your completed course before publication."],
  ] as const;

  const isCreator = user?.role === "creator";
  const isStudent = user?.role === "learner";

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <span className="text-sm font-semibold text-primary">
        Creator Studio
      </span>

      <h1 className="mt-4 text-4xl font-extrabold tracking-tight">
        Knowledge is better when shared.
      </h1>

      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Turn what you know into something others can learn. Start by submitting
        a teaching proposal to faculty. Once approved, create your course,
        complete AI verification, and submit it for final faculty approval.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-4">
        {steps.map(([Icon, title, description]) => (
          <div
            key={title}
            className="rounded-xl border border-border bg-card p-5 shadow-card"
          >
            <Icon className="h-6 w-6 text-primary" />
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {description}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        {isCreator ? (
          <Link
            to="/creator"
            className="inline-flex h-12 items-center rounded-md bg-primary px-6 font-semibold text-primary-foreground"
          >
            Open Creator Studio
          </Link>
        ) : isStudent ? (
          <>
            <Link
              to="/proposals"
              className="inline-flex h-12 items-center rounded-md bg-primary px-6 font-semibold text-primary-foreground"
            >
              Submit Course Proposal
            </Link>
            <Link
              to="/my-permissions"
              className="inline-flex h-12 items-center rounded-md border border-primary px-6 font-semibold text-primary"
            >
              My Permissions
            </Link>
          </>
        ) : user ? (
          <p className="rounded-md border border-border px-5 py-3 text-sm text-muted-foreground">
            Creator permission requests are available to student accounts.
          </p>
        ) : (
          <Link
            to="/login"
            search={{ review: undefined }}
            className="inline-flex h-12 items-center rounded-md bg-primary px-6 font-semibold text-primary-foreground"
          >
            Sign in to get started
          </Link>
        )}

        <Link
          to="/courses"
          className="inline-flex h-12 items-center rounded-md border border-primary px-6 font-semibold text-primary"
        >
          Explore Courses
        </Link>
      </div>
    </div>
  );
}