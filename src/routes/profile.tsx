import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Award, BookOpen, ChevronRight, GraduationCap, LogOut, Mail, Save, UserRound } from "lucide-react";
import { updateProfile, usePlatform } from "@/data/platform";
import { signOut, useAuth } from "@/hooks/use-auth";
import { useLearner } from "@/hooks/use-enrollment";
import { RequireRole } from "@/components/studio/ui";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [{ title: "Profile — JAIN FET Learning Hub" }, { name: "robots", content: "noindex" }],
    // Homepage look: scoped palette, course patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap" },
    ],
  }),
  component: () => <RequireRole roles={["learner", "creator", "reviewer", "admin"]}><Profile /></RequireRole>,
});

const fieldInput =
  "mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";
const linkCls =
  "group flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-semibold text-foreground transition hover:bg-(--h-blue-xl) hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
}

function Profile() {
  const { user } = useAuth();
  const [name, setName] = useState(user!.name);
  const [dept, setDept] = useState(user!.department ?? "");
  const navigate = useNavigate();
  const learner = useLearner();
  const issued = usePlatform().certificates.filter((c) => c.learnerId === user!.id && c.status === "issued").length;

  return (
    <div className="home min-h-screen bg-background">
      <div className="mx-auto max-w-6xl space-y-6 px-2 pb-16 pt-2 sm:space-y-8 sm:px-4 sm:pt-3">
        {/* Hero */}
        <section aria-labelledby="profile-title" className="relative overflow-hidden rounded-[28px] bg-primary p-6 text-white sm:p-10">
          <div aria-hidden className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 rotate-6 grid-cols-2 gap-3 opacity-90 lg:grid">
            <div className="pat-ml h-16 w-16 rounded-[14px] shadow-lg" />
            <div className="pat-mern h-16 w-16 rounded-[14px] shadow-lg" />
            <div className="pat-dbms h-16 w-16 rounded-[14px] shadow-lg" />
            <div className="pat-python h-16 w-16 rounded-[14px] shadow-lg" />
          </div>
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center lg:pr-48">
            <div aria-hidden className="font-display grid h-20 w-20 shrink-0 place-items-center rounded-full bg-(--h-yel) text-3xl font-bold text-navy ring-4 ring-white/25">
              {initials(name || user!.name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy">Account</span>
                <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold capitalize text-white">{user!.role}</span>
              </div>
              <h1 id="profile-title" className="font-display mt-3 break-words text-[clamp(30px,3.4vw,46px)] font-bold leading-[1.02]">
                Profile <span className="text-(--h-yel)">settings</span>
              </h1>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-white/80"><Mail className="h-4 w-4" />{user!.email}</p>
            </div>
          </div>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
          {/* Form */}
          <form
            className="rounded-[22px] border border-border bg-card p-5 shadow-card sm:p-8"
            onSubmit={(e) => { e.preventDefault(); if (name.trim().length < 2) return void toast.error("Enter your name."); updateProfile(user!.id, { name: name.trim(), department: dept.trim() }); toast.success("Profile updated"); }}
          >
            <div className="flex items-center gap-2">
              <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-[oklch(0.93_0.04_258)] text-primary"><UserRound className="h-4 w-4" /></span>
              <h2 className="font-display text-2xl font-bold text-navy">Your details</h2>
            </div>
            <div className="mt-6 space-y-5">
              <label className="block text-sm font-semibold text-navy">
                Full name
                <span className="ml-2 rounded-full bg-(--h-yel-l) px-2 py-0.5 text-[11px] font-semibold text-[oklch(0.45_0.12_80)]">shown on certificates</span>
                <input className={fieldInput} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-navy">
                Programme / department
                <input className={fieldInput} value={dept} onChange={(e) => setDept(e.target.value)} placeholder="e.g. B.Tech CSE" />
              </label>
              <label className="block text-sm font-semibold text-navy">
                Email
                <input className={fieldInput} value={user!.email} disabled />
              </label>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button className="inline-flex h-12 items-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Save className="h-4 w-4" />Save changes
              </button>
              <p className="text-xs text-muted-foreground">Role: <span className="font-semibold capitalize text-foreground">{user!.role}</span></p>
            </div>
          </form>

          {/* Sidebar */}
          <aside aria-label="Account overview" className="space-y-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[22px] bg-(--h-blue-xl) p-4">
                <BookOpen className="h-5 w-5 text-primary" aria-hidden />
                <p className="font-display mt-2 text-3xl font-bold text-navy">{learner.enrolled.length}</p>
                <p className="text-xs font-semibold text-muted-foreground">Enrolled courses</p>
              </div>
              <div className="rounded-[22px] bg-(--h-yel-l) p-4">
                <Award className="h-5 w-5 text-[oklch(0.45_0.12_80)]" aria-hidden />
                <p className="font-display mt-2 text-3xl font-bold text-navy">{issued}</p>
                <p className="text-xs font-semibold text-muted-foreground">Certificates</p>
              </div>
            </div>

            <nav aria-label="Account links" className="rounded-[22px] border border-border bg-card p-3 shadow-card">
              <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-navy/70">Quick links</p>
              <ul>
                <li><Link to="/my-learning" className={linkCls}><span className="flex items-center gap-2.5"><GraduationCap className="h-4 w-4 text-primary" />My Learning</span><ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" /></Link></li>
                <li><Link to="/certificates" className={linkCls}><span className="flex items-center gap-2.5"><Award className="h-4 w-4 text-[oklch(0.45_0.12_80)]" />Certificates</span><ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" /></Link></li>
              </ul>
            </nav>

            <button
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-destructive transition hover:border-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
              onClick={() => { signOut(); toast.success("Signed out"); navigate({ to: "/" }); }}
            >
              <LogOut className="h-4 w-4" />Sign out
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
