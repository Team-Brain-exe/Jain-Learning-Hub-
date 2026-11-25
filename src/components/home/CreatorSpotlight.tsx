import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useAllCourses } from "@/data/platform";
import { coursePattern, isStudentCourse } from "./course-art";
import { useAutoplay, useInView, useMotion } from "./motion-hooks";

type Mark = "done" | "wait" | "todo";
const MARK: Record<Mark, { sym: string; cls: string; label: string }> = {
  done: { sym: "✓", cls: "bg-(--h-grn-l) text-[oklch(0.42_0.13_152)]", label: "Done" },
  wait: { sym: "…", cls: "bg-(--h-yel-l) text-[oklch(0.45_0.12_80)]", label: "In progress" },
  todo: { sym: "+", cls: "bg-(--h-blue-xl) text-primary", label: "To do" },
};

/* The three stages a student course goes through, as the platform actually runs them. */
const STAGES = [
  {
    label: "Create",
    status: "Draft",
    pill: "bg-(--h-blue-xl) text-primary",
    cover: "pat-python",
    rows: [
      ["done", "Module 1", "· 3 lessons"],
      ["done", "Module 2", "· 4 lessons"],
      ["todo", "Final quiz", "· add questions"],
    ],
  },
  {
    label: "Review",
    status: "In review",
    pill: "bg-(--h-yel-l) text-[oklch(0.45_0.12_80)]",
    cover: "pat-dsa",
    rows: [
      ["done", "AI-assisted checks", "· possible issues flagged for the reviewer"],
      ["wait", "Faculty review", "· a faculty member decides"],
      ["todo", "Publish", "· after approval"],
    ],
  },
  {
    label: "Publish",
    status: "Published",
    pill: "bg-(--h-grn-l) text-[oklch(0.42_0.13_152)]",
    cover: "pat-mern",
    rows: [
      ["done", "Approved", "· by a faculty member"],
      ["done", "In the catalogue", "· under your name"],
      ["done", "Learners can enrol", ""],
    ],
  },
] as const;

const btn =
  "inline-flex h-14 items-center gap-2 rounded-full px-7 text-base font-semibold transition hover:-translate-y-px focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary";

/** Light panel: the pitch on the left, a mock course card that steps through review on the right. */
export function CreatorSpotlight() {
  const creators = useAllCourses().filter(isStudentCourse);
  const [stage, setStage] = useState(1);
  // the mock card walks through the stages on its own until the visitor picks one
  const { still } = useMotion();
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  const demo = useRef<HTMLDivElement>(null);
  const visible = useInView(demo, { once: false, threshold: 0.5 });
  const auto = playing && !held && visible && !still;
  useAutoplay(auto, 3200, () => setStage((s) => (s + 1) % STAGES.length));
  const s = STAGES[stage]!;

  return (
    <section id="creator" aria-labelledby="home-creator-title" className="px-2 pt-24 sm:px-4">
      <div className="home-dots mx-auto grid max-w-[1240px] items-center gap-12 rounded-[32px] border border-border bg-(--h-blue-xl) px-6 py-11 md:px-14 md:py-[72px] lg:grid-cols-2">
        <div className="min-w-0">
          <h2
            id="home-creator-title"
            className="font-display max-w-[12ch] text-[clamp(38px,5vw,66px)] font-bold leading-none"
          >
            Know something your juniors should? <span className="text-primary">Teach it here.</span>
          </h2>
          <p className="mt-5 max-w-[42ch] text-[17px] leading-relaxed text-muted-foreground">
            Build a course in Creator Studio, send it for review, and it goes live under your name
            once a faculty member approves it.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              to="/become-a-creator"
              className={`${btn} bg-primary text-primary-foreground hover:bg-navy`}
            >
              Become a course creator
            </Link>
            <Link
              to="/about"
              className={`${btn} border-[1.5px] border-border bg-card px-6 text-foreground hover:border-primary hover:bg-primary hover:text-primary-foreground`}
            >
              How review works <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {creators.length > 0 && (
            <>
              <p className="mb-2.5 mt-8 text-sm text-muted-foreground">Students who already did:</p>
              <ul className="flex flex-wrap gap-3.5">
                {creators.map((c) => (
                  <li key={c.slug}>
                    <Link
                      to="/courses/$slug"
                      params={{ slug: c.slug }}
                      className="inline-flex items-center gap-2.5 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-4 text-sm font-semibold text-foreground transition hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span
                        aria-hidden
                        className={`grid h-[34px] w-[34px] place-items-center rounded-full text-[13px] ${coursePattern(c.slug)}`}
                      />
                      {c.instructor.name.split(" ")[0]} · {c.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div
          ref={demo}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className="relative flex flex-col items-center gap-6 pt-2.5"
        >
          <div
            aria-hidden
            className="absolute left-1/2 top-2.5 h-[390px] w-[min(380px,90%)] -translate-x-1/2"
          >
            <span className="absolute inset-0 translate-x-[26px] translate-y-2.5 rotate-[7deg] rounded-[24px] bg-(--h-lav)" />
            <span className="absolute inset-0 -translate-x-[22px] translate-y-1 -rotate-[5deg] rounded-[24px] bg-(--h-yel)" />
          </div>
          <article
            aria-label={`Example course at the “${s.label}” stage`}
            aria-live={auto ? "off" : "polite"}
            className="relative w-[min(380px,90%)] rounded-[24px] border border-border bg-card p-3.5 pb-[22px] shadow-[0_30px_70px_oklch(0.3_0.08_258/0.18)]"
          >
            <div aria-hidden className={`relative h-[130px] rounded-[14px] ${s.cover}`}>
              {stage === 2 && (
                <span className="home-stamp font-display absolute -bottom-4 right-3.5 -rotate-[8deg] rounded-xl border-[3px] border-(--h-grn-d) bg-card px-4 py-2 text-sm font-extrabold uppercase tracking-[0.04em] text-[oklch(0.45_0.14_152)]">
                  Faculty reviewed
                </span>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2.5 px-2">
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${s.pill}`}>
                {s.status}
              </span>
              <span className="text-xs text-muted-foreground">By you</span>
            </div>
            <h3 className="font-display mt-2.5 px-2 text-2xl font-bold tracking-[-0.02em]">
              Your course title
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5 px-2">
              {s.rows.map(([mark, t, d]) => (
                <li key={t} className="flex items-center gap-3 text-sm">
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[13px] font-extrabold ${MARK[mark].cls}`}
                  >
                    <span aria-hidden>{MARK[mark].sym}</span>
                    <span className="sr-only">{MARK[mark].label}:</span>
                  </span>
                  <span>
                    <span className="font-semibold">{t}</span>{" "}
                    <span className="text-muted-foreground">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </article>
          <div
            role="group"
            aria-label="See each stage"
            className="relative inline-flex gap-1 rounded-full border border-border bg-card p-1.5"
          >
            {STAGES.map((st, i) => (
              <button
                key={st.label}
                type="button"
                aria-pressed={i === stage}
                onClick={() => {
                  setPlaying(false);
                  setStage(i);
                }}
                className={`h-[38px] rounded-full px-4 text-sm font-medium transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${i === stage ? "bg-primary text-primary-foreground" : "hover:bg-(--h-blue-xl)"}`}
              >
                <span className="font-normal tabular-nums">{i + 1}</span> {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
