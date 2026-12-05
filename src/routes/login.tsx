import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Building2, GraduationCap, KeyRound, PenLine, ShieldCheck, UserCheck } from "lucide-react";
import { JgiLogo } from "@/components/layout/Brand";
import { signIn, signInDemo, signOut, useAuth } from "@/hooks/use-auth";
import { homeFor, useAllCourses, usePlatform } from "@/data/platform";
import { ApiError } from "@/lib/api-client";
import { isStudentCourse } from "@/components/home/course-art";
import { useReducedMotion } from "@/components/home/motion-hooks";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign In — JAIN FET Learning Hub" },
      { name: "description", content: "Sign in to JAIN FET Learning Hub." },
      { property: "og:title", content: "Sign In — JAIN FET Learning Hub" },
      { property: "og:description", content: "Sign in to JAIN FET Learning Hub." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    // Homepage look: scoped palette, course patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>) => ({ review: typeof search.review === "string" ? search.review : undefined }),
  component: Login,
});

const icons = { learner: GraduationCap, creator: PenLine, reviewer: UserCheck, admin: ShieldCheck } as const;

const SEEDED_CREDENTIALS = [
  { role: "Student", email: "student101@example.com", pw: "TestPassword123!" },
  { role: "Faculty", email: "ramesh.rao@jainuniversity.ac.in", pw: "TestPassword123!" },
  { role: "Admin", email: "admin@demo.jain.edu", pw: "TestPassword123!" },
] as const;

/**
 * One dot per real lesson on the hub — white for faculty courses, yellow for student courses.
 * The dots fill in on load, then a ring wanders between lessons and the caption names it.
 * With reduced motion it shows the filled grid and a fixed caption.
 */
function LessonDots() {
  const courses = useAllCourses();
  const lessons = useMemo(
    () => courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => ({ course: c.title, lesson: l.title, minutes: l.minutes, student: isStudentCourse(c) })))),
    [courses],
  );
  const n = lessons.length;
  const reduced = useReducedMotion();
  const [filled, setFilled] = useState(n);
  const [ring, setRing] = useState(0);

  useEffect(() => {
    if (reduced) return setFilled(n);
    setFilled(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 2;
      setFilled(Math.min(n, i));
      if (i >= n) window.clearInterval(id);
    }, 30);
    return () => window.clearInterval(id);
  }, [reduced, n]);

  useEffect(() => {
    if (reduced || n === 0) return;
    const id = window.setInterval(() => setRing((r) => (r + 7 + Math.floor(Math.random() * 11)) % n), 1900);
    return () => window.clearInterval(id);
  }, [reduced, n]);

  const at = lessons[ring];
  const faculty = lessons.filter((l) => !l.student).length;

  return (
    <div>
      <div aria-hidden className="grid max-w-[460px] grid-cols-12 gap-[clamp(6px,0.9vw,11px)]">
        {lessons.map((l, i) => (
          <span
            key={i}
            className={`aspect-square rounded-full border-[1.5px] transition-all duration-300 ${
              i < filled ? (l.student ? "border-(--h-yel) bg-(--h-yel)" : "border-white bg-white") : "border-white/30"
            } ${i === ring && !reduced ? "scale-125 ring-4 ring-(--h-yel)" : ""}`}
          />
        ))}
      </div>
      <p className="mt-5 text-sm text-white/85">
        <span className="font-display text-lg font-bold text-white tabular-nums">{n}</span> lessons across {courses.length} courses
        <span className="mx-2 text-white/40">·</span>
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full bg-white" />{faculty} faculty</span>
        <span className="mx-1.5" />
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full bg-(--h-yel)" />{n - faculty} student</span>
      </p>
      {at && (
        <p className="mt-1.5 truncate font-mono text-xs text-white/65" aria-live="off">
          → {at.course} · {at.lesson} · {at.minutes} min
        </p>
      )}
    </div>
  );
}

/** Bottom strip: who teaches what, scrolling (static under reduced motion via home.css). */
function CourseTicker() {
  const courses = useAllCourses();
  const row = (copy: boolean) =>
    courses.map((c) => (
      <span key={`${copy}-${c.slug}`} aria-hidden={copy || undefined} className={`inline-flex items-center gap-2.5 px-5 ${copy ? "home-marquee-copy" : ""}`}>
        <i className={`inline-block h-2 w-2 rounded-full ${isStudentCourse(c) ? "bg-(--h-yel)" : "bg-white"}`} />
        <span className="font-semibold text-white">{c.instructor.name}</span>
        <span className="text-white/60">{c.title}</span>
      </span>
    ));
  return (
    <div className="home-marquee bg-navy py-3.5 text-sm" style={{ ["--marquee-duration" as string]: "60s" }}>
      <div className="home-marquee-track">{row(false)}{row(true)}</div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const { review } = Route.useSearch();
  const { user } = useAuth();
  const users = usePlatform().users;
  const field =
    "mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !pw) {
      toast.error("Please enter both email and password.");
      return;
    }
    setIsSubmitting(true);
    try {
      const loggedInUser = await signIn(email.trim(), pw);
      toast.success(`Signed in as ${loggedInUser.name}`);
      if (review && loggedInUser.role === "reviewer") navigate({ to: "/faculty/review/$id", params: { id: review } });
      else navigate({ to: homeFor(loggedInUser.role) });
    } catch (err: unknown) {
      const message = err instanceof ApiError ? err.message : "Failed to sign in. Please verify your credentials.";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillCredentials = (seededEmail: string, seededPw: string) => {
    setEmail(seededEmail);
    setPw(seededPw);
  };

  const go = (id: string) => {
    const u = users.find((x) => x.id === id)!;
    signInDemo(id);
    toast.success(`Signed in as ${u.name}`, { description: `Demo ${u.role} account.` });
    navigate({ to: homeFor(u.role) });
  };

  return (
    <div className="home grid min-h-screen bg-background lg:grid-cols-2">
      {/* Left: the hub, alive */}
      <section aria-label="About JAIN FET Learning Hub" className="relative flex flex-col overflow-hidden bg-primary text-white lg:sticky lg:top-0 lg:h-screen">
        {/* floating course tiles */}
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
          <div className="home-bob pat-python absolute right-[9%] top-[9%] h-20 w-20 rotate-6 rounded-[18px] shadow-lg" />
          <div className="home-bob pat-git absolute right-[30%] top-[6%] h-12 w-12 -rotate-6 rounded-[14px] shadow-lg [animation-delay:-1.4s]" />
          <div className="home-bob pat-dsa absolute right-[7%] top-[24%] h-14 w-14 -rotate-3 rounded-[14px] shadow-lg [animation-delay:-2.6s]" />
        </div>

        <div className="relative flex flex-1 flex-col px-6 pb-8 pt-6 sm:px-12 sm:pt-10">
          <Link to="/" className="inline-flex w-fit items-center gap-2.5 rounded-full bg-white py-1.5 pl-1.5 pr-4 text-navy shadow-sm transition hover:bg-(--h-yel) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <JgiLogo className="h-9 w-9" />
            <span className="font-display text-sm font-bold">JAIN × Learning Hub</span>
          </Link>

          <div className="mt-auto pt-14">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Faculty of Engineering and Technology</span>
            <h2 className="font-display mt-4 max-w-lg text-[clamp(40px,5vw,72px)] font-bold leading-[0.95] tracking-tight">
              Every lesson,<br /><span className="text-(--h-yel)">in one place.</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-white/80">
              Courses by JAIN FET faculty, and by senior students whose courses faculty have reviewed. Pick up right where you left off.
            </p>
            <div className="mt-10 hidden sm:block">
              <LessonDots />
            </div>
          </div>
        </div>
        <CourseTicker />
      </section>

      {/* Right: sign in */}
      <section className="relative flex flex-col px-5 py-6 sm:px-12 sm:py-8">
        <div className="flex justify-end">
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-muted-foreground transition hover:bg-(--h-blue-xl) hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <ArrowLeft className="h-4 w-4" />Back to the site
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-10">
          <span className="inline-flex items-center rounded-full bg-(--h-yel) px-3 py-1 text-xs font-semibold text-navy">
            {user ? "Signed in" : "Sign in"}
          </span>
          <h1 className="font-display mt-4 text-[clamp(38px,4vw,56px)] font-bold leading-[0.98] tracking-tight text-navy">
            {user ? <>Hi, <span className="text-primary">{user.name.split(/\s+/)[0]}.</span></> : <>Welcome <span className="text-primary">back.</span></>}
          </h1>
          <p className="mt-3 text-base text-muted-foreground">{user ? "Switch account below or sign out." : "Sign in with your university account."}</p>

          {/* Quick autofill chips for testing live backend auth */}
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <KeyRound className="h-3.5 w-3.5 text-primary" />Test accounts:
            </span>
            {SEEDED_CREDENTIALS.map((cred) => (
              <button
                key={cred.role}
                type="button"
                onClick={() => fillCredentials(cred.email, cred.pw)}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-navy transition hover:border-primary hover:bg-(--h-blue-xl) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {cred.role}
              </button>
            ))}
          </div>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
            <label className="block text-sm font-semibold text-navy">
              Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="student101@example.com" autoComplete="email" className={field} />
            </label>
            <label className="block text-sm font-semibold text-navy">
              Password
              <input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••••••" autoComplete="current-password" className={field} />
            </label>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-12 w-full rounded-full bg-navy text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              {isSubmitting ? "Signing In..." : "Sign In"}
            </button>
          </form>

          <p className="mt-4 text-center text-sm text-muted-foreground">
            New to JAIN Learning Hub?{" "}
            <Link to="/register" className="font-semibold text-primary hover:underline">Create Account</Link>
          </p>

          <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
          </div>

          <button disabled className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold text-muted-foreground">
            <Building2 className="h-4 w-4" />University account (SSO) — coming soon
          </button>

          <div className="home-dots mt-6 rounded-[22px] border border-border bg-card p-4">
            <p className="font-display text-base font-bold text-navy">Demo accounts</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Demo mode only: data stays in this browser. Pick a role to walk through the offline workflow.</p>
            <div className="mt-3 grid gap-2">
              {users.map((u) => {
                const I = icons[u.role];
                return (
                  <button
                    key={u.id}
                    onClick={() => go(u.id)}
                    className="flex items-center gap-2.5 rounded-2xl border border-border bg-card px-3 py-2 text-left text-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-(--h-blue-xl) text-primary"><I className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-navy">{u.name}</span>
                      <span className="block text-xs capitalize text-muted-foreground">{u.role}{u.creatorType ? ` · ${u.creatorType}` : ""}</span>
                    </span>
                    {user?.id === u.id && <span className="rounded-full bg-(--h-grn-l) px-2 py-0.5 text-[11px] font-semibold text-[oklch(0.42_0.13_152)]">Active</span>}
                  </button>
                );
              })}
            </div>
            {user && (
              <button onClick={() => { signOut(); toast.success("Signed out"); }} className="mt-3 text-sm font-semibold text-primary hover:underline">
                Sign out
              </button>
            )}
            {!user && (
              <Link to="/my-learning" className="mt-1 inline-flex min-h-10 items-center text-xs text-muted-foreground underline">
                Continue as guest
              </Link>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">JAIN FET Learning Hub · Faculty of Engineering and Technology</p>
      </section>
    </div>
  );
}
