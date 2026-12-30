
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Circle, ShieldCheck } from "lucide-react";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { ApiError, apiRequest } from "@/lib/api-client";
import { signIn } from "@/hooks/use-auth";
import { homeFor } from "@/data/platform";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [{ title: "Create Account — JAIN FET Learning Hub" }],
    // Homepage look: scoped palette, course patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap" },
    ],
  }),
  component: Register,
});

export function Register() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [registeredNeedsLogin, setRegisteredNeedsLogin] = useState(false);

  const field =
    "mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20";

  // Live hints for the two password rules the form already enforces on submit.
  const longEnough = password.length >= 12 && password.length <= 128;
  const matches = confirmPassword.length > 0 && password === confirmPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setRegisteredNeedsLogin(false);

    if (password !== confirmPassword) {
      const msg = "Passwords do not match.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (password.length < 12 || password.length > 128) {
      const msg = "Password must contain 12 to 128 characters.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);

    try {
      await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });
    } catch (error) {
      const msg =
        error instanceof ApiError
          ? error.message
          : "Unable to create account. Please try again.";
      setErrorMessage(msg);
      toast.error(msg);
      setLoading(false);
      return;
    }

    try {
      const user = await signIn(email.trim(), password);
      toast.success("Account created successfully!");
      navigate({ to: homeFor(user.role) });
    } catch {
      const msg =
        "Your account was created, but automatic sign-in failed. Please sign in manually.";
      setRegisteredNeedsLogin(true);
      setErrorMessage(msg);
      toast.info(msg);
    } finally {
      setLoading(false);
    }
  }

  const hint = (ok: boolean, text: string) => (
    <li className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${ok ? "bg-(--h-grn-l) text-[oklch(0.42_0.13_152)]" : "bg-muted text-muted-foreground"}`}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Circle className="h-3.5 w-3.5" aria-hidden />}
      {text}
    </li>
  );

  return (
    <div className="home grid min-h-screen bg-background lg:grid-cols-2">
      <AuthShowcase
        title="Start learning,"
        accent="today."
        body="Create a student account to enroll in courses, track every lesson you finish and earn certificates the university authorises."
      />

      {/* Right: create account */}
      <section className="relative flex flex-col px-5 py-6 sm:px-12 sm:py-8">
        <div className="flex justify-end">
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-muted-foreground transition hover:bg-(--h-blue-xl) hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <ArrowLeft className="h-4 w-4" />Back to the site
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-10">
          <span className="inline-flex items-center rounded-full bg-(--h-yel) px-3 py-1 text-xs font-semibold text-navy">Create account</span>
          <h1 className="font-display mt-4 text-[clamp(38px,4vw,56px)] font-bold leading-[0.98] tracking-tight text-navy">
            Join the <span className="text-primary">hub.</span>
          </h1>
          <p className="mt-3 text-base text-muted-foreground">Register as a student to start learning.</p>

          {errorMessage && (
            <div role="alert" className="mt-5 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <p>{errorMessage}</p>
              {registeredNeedsLogin && (
                <Link
                  to="/login"
                  search={{ review: undefined }}
                  className="mt-1.5 inline-block font-semibold text-primary underline"
                >
                  Go to Sign In
                </Link>
              )}
            </div>
          )}

          <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
            <label className="block text-sm font-semibold text-navy">
              Full Name
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={100} required autoComplete="name" placeholder="Your full name" />
            </label>

            <label className="block text-sm font-semibold text-navy">
              Email
              <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="Your university email" />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-navy">
                Password
                <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={12} maxLength={128} required autoComplete="new-password" placeholder="At least 12 characters" />
              </label>
              <label className="block text-sm font-semibold text-navy">
                Confirm Password
                <input className={field} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required autoComplete="new-password" placeholder="Re-enter password" />
              </label>
            </div>

            <ul className="flex flex-wrap gap-1.5" aria-label="Password requirements">
              {hint(longEnough, "12 to 128 characters")}
              {hint(matches, "Passwords match")}
            </ul>

            <button
              type="submit"
              disabled={loading}
              className="h-12 w-full rounded-full bg-navy text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            to="/login"
            search={{ review: undefined }}
            className="font-semibold text-primary hover:underline"
          >
            Sign In
          </Link>
        </p>

          <p className="mt-6 flex items-center justify-center gap-1.5 rounded-full bg-(--h-blue-xl) px-4 py-2.5 text-center text-xs font-medium text-navy">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
            Faculty accounts require separate verification.
          </p>
        </div>

        <p className="text-center text-xs text-muted-foreground">JAIN FET Learning Hub · Faculty of Engineering and Technology</p>
      </section>
    </div>
  );
}
