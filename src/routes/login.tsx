import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Building2, GraduationCap, KeyRound, PenLine, ShieldCheck, UserCheck } from "lucide-react";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { signIn, signInDemo, signOut, useAuth } from "@/hooks/use-auth";
import { homeFor, usePlatform } from "@/data/platform";
import { ApiError } from "@/lib/api-client";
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
  validateSearch: (search: Record<string, unknown>) => ({ review: typeof search["review"] === "string" ? search["review"] : undefined }),
  component: Login,
});

const icons = { learner: GraduationCap, creator: PenLine, reviewer: UserCheck, admin: ShieldCheck } as const;

const SEEDED_CREDENTIALS = [
  { role: "Student", email: "student101@example.com", pw: "TestPassword123!" },
  { role: "Faculty", email: "ramesh.rao@jainuniversity.ac.in", pw: "TestPassword123!" },
  { role: "Admin", email: "admin@demo.jain.edu", pw: "TestPassword123!" },
] as const;


export function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { review } = Route.useSearch();
  const { user, token } = useAuth();
  const users = usePlatform().users;
  const field =
    "mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!email.trim() || !pw) {
      const msg = "Please enter both email and password.";
      setAuthError(msg);
      toast.error(msg);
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
      setAuthError(message);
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
      <AuthShowcase
        title="Every lesson,"
        accent="in one place."
        body="Courses by JAIN FET faculty, and by senior students whose courses faculty have reviewed. Pick up right where you left off."
      />

      {/* Right: sign in */}
      <section className="relative flex flex-col px-5 py-6 sm:px-12 sm:py-8">
        <div className="flex justify-end">
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-muted-foreground transition hover:bg-(--h-blue-xl) hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <ArrowLeft className="h-4 w-4" />Back to the site
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-10">
          <span className="inline-flex items-center rounded-full bg-(--h-yel) px-3 py-1 text-xs font-semibold text-navy">
            {user ? (token ? "Signed in (University account)" : "Demo mode (Offline)") : "Sign in"}
          </span>
          <h1 className="font-display mt-4 text-[clamp(38px,4vw,56px)] font-bold leading-[0.98] tracking-tight text-navy">
            {user ? <>Hi, <span className="text-primary">{user.name.split(/\s+/)[0]}.</span></> : <>Welcome <span className="text-primary">back.</span></>}
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            {user
              ? token
                ? "Signed in with your backend university account. Switch account below or sign out."
                : "Currently browsing in offline demo mode. Sign in with your university account or switch demo roles below."
              : "Sign in with your university account."}
          </p>

          {authError && (
            <div role="alert" className="mt-5 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {authError}
            </div>
          )}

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
