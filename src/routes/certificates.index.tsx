import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Award, CheckCircle2, Clock, ChevronRight, Circle, Compass, FileCheck2, ShieldCheck } from "lucide-react";
import { bestAttempt, eligibility, getQuiz, requestCertificate, useAllCourses, usePlatform } from "@/data/platform";
import { courseProgress } from "@/data/courses";
import { useAuth } from "@/hooks/use-auth";
import { useLearner } from "@/hooks/use-enrollment";
import { fmtDate, RequireRole } from "@/components/studio/ui";
import { coursePattern } from "@/components/home/course-art";
import { fetchMyCertificates, formatApiError, type BackendCertificate } from "@/lib/api-client";
import { toast } from "sonner";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/certificates/")({
  head: () => ({
    meta: [{ title: "Certificates — JAIN FET Learning Hub" }, { name: "description", content: "Your course-completion certificates and eligibility." }],
    // Homepage look: scoped palette, course patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap" },
    ],
  }),
  component: () => <RequireRole roles={["learner", "creator", "reviewer", "admin"]}><Certificates /></RequireRole>,
});

const pillNavy =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-navy px-5 text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";
const pillOutline =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-5 text-sm font-semibold text-navy transition hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function SectionTitle({ id, icon, tint, title, count, unit = "course" }: { id: string; icon: ReactNode; tint: string; title: string; count: number; unit?: string }) {
  return (
    <div className="flex items-end justify-between pb-1">
      <div className="flex items-center gap-2">
        <span aria-hidden className={`grid h-9 w-9 place-items-center rounded-full ${tint}`}>{icon}</span>
        <h2 id={id} className="font-display text-2xl font-bold text-navy sm:text-[28px]">{title}</h2>
      </div>
      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
        {count} {count === 1 ? unit : `${unit}s`}
      </span>
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${ok ? "bg-(--h-grn-l) text-[oklch(0.42_0.13_152)]" : "bg-muted text-muted-foreground"}`}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Circle className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </li>
  );
}

export function Certificates() {
  const { user } = useAuth();
  const state = usePlatform();
  const learner = useLearner();
  const courses = useAllCourses().filter((c) => learner.enrolled.includes(c.slug));
  // Only students have certificates of their own on the backend.
  const isStudent = user!.role === "learner" || user!.role === "creator";
  const [certs, setCerts] = useState<BackendCertificate[] | null>(isStudent ? null : []);
  const [loadError, setLoadError] = useState("");

  async function load() {
    setLoadError("");
    setCerts(null);
    try {
      setCerts(await fetchMyCertificates());
    } catch (err) {
      setLoadError(formatApiError(err, "Unable to load your certificates."));
    }
  }

  useEffect(() => {
    if (isStudent) void load();
  }, [isStudent]);

  const mine = state.certificates.filter((c) => c.learnerId === user!.id);
  const issued = certs ?? [];

  return (
    <div className="home min-h-screen bg-background">
      <div className="mx-auto max-w-7xl space-y-8 px-2 pb-16 pt-2 sm:space-y-10 sm:px-4 sm:pt-3">
        {/* Hero */}
        <section aria-labelledby="cert-title" className="relative overflow-hidden rounded-[28px] bg-primary p-6 text-white sm:p-10">
          <div aria-hidden className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 -rotate-6 lg:block">
            <div className="relative h-36 w-52 rounded-[18px] bg-white p-4 shadow-xl">
              <div className="pat-python h-3 w-full rounded-full" />
              <div className="mx-auto mt-4 grid h-10 w-10 place-items-center rounded-full bg-(--h-yel) text-navy"><Award className="h-5 w-5" /></div>
              <div className="mx-auto mt-3 h-2 w-28 rounded-full bg-navy/80" />
              <div className="mx-auto mt-2 h-1.5 w-20 rounded-full bg-muted" />
            </div>
            <div className="pat-dsa absolute -bottom-6 -left-8 h-16 w-16 rounded-[14px] shadow-lg" />
            <div className="pat-git absolute -right-6 -top-6 h-14 w-14 rounded-[14px] shadow-lg" />
          </div>
          <div className="relative max-w-2xl lg:pr-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy">Certificates</span>
              <span className="text-xs font-medium text-white/75">JAIN FET Academic Hub</span>
            </div>
            <h1 id="cert-title" className="font-display mt-4 text-[clamp(32px,3.6vw,50px)] font-bold leading-[0.98]">
              Your <span className="text-(--h-yel)">certificates</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
              Certificates are issued by the university. Pilot rule: finish every lesson and pass the assessment.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-(--h-yel) px-3 py-1.5 text-navy"><Award className="h-3.5 w-3.5" />{certs ? `${issued.length} issued` : "Issued certificates"}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-white"><FileCheck2 className="h-3.5 w-3.5" />{courses.length} enrolled</span>
            </div>
          </div>
        </section>

        {/* Issued certificates first: they're the reward */}
        <section aria-labelledby="issued-heading">
          <SectionTitle id="issued-heading" icon={<Award className="h-4 w-4" />} tint="bg-[oklch(0.95_0.07_95)] text-[oklch(0.45_0.12_80)]" title="Issued" count={issued.length} unit="certificate" />
          {loadError ? (
            <div role="alert" className="mt-4 rounded-[22px] border border-border bg-card p-5 text-sm">
              <p className="text-destructive">{loadError}</p>
              <button type="button" className={`${pillOutline} mt-3`} onClick={() => void load()}>Try again</button>
            </div>
          ) : !certs ? (
            <p role="status" className="mt-4 text-sm text-muted-foreground">Loading your certificates…</p>
          ) : !certs.length ? (
            <p className="mt-4 rounded-[22px] border border-border bg-card p-5 text-sm text-muted-foreground">No certificates have been issued to you yet.</p>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="list">
              {certs.map((m) => (
                <li key={m.id} className="relative overflow-hidden rounded-[22px] border border-border bg-(--h-yel-l) p-5 shadow-card">
                  <div className="flex items-start gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-(--h-yel) text-navy"><Award className="h-6 w-6" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[oklch(0.45_0.12_80)]">
                        {m.is_sample ? "Sample, " : ""}{m.certificate_type === "PEER_EDUCATOR" ? "Peer educator" : "Certificate of completion"}
                      </p>
                      <h3 className="font-display mt-0.5 line-clamp-2 text-lg font-bold leading-snug text-navy">{m.title}</h3>
                    </div>
                  </div>
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div className="min-w-0 text-xs text-muted-foreground">
                      <p className="truncate font-mono text-navy/80">{m.certificate_code}</p>
                      <p>Issued {fmtDate(m.issued_at)}</p>
                    </div>
                    <Link to="/verify/$certificateId" params={{ certificateId: m.certificate_code }} className={pillNavy}>
                      Verify <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Eligibility */}
        <section aria-labelledby="eligibility-heading">
          <SectionTitle id="eligibility-heading" icon={<ShieldCheck className="h-4 w-4" />} tint="bg-[oklch(0.93_0.04_258)] text-primary" title="Eligibility" count={courses.length} />
          {!courses.length ? (
            <div className="home-dots mt-4 rounded-[28px] border border-border bg-card p-8 text-center sm:p-14">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-(--h-yel) text-navy"><Award className="h-7 w-7" /></div>
              <h3 className="font-display mt-4 text-[clamp(24px,3vw,32px)] font-bold leading-tight text-navy">No enrolled courses</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">Enroll in a course to start working toward a certificate.</p>
              <Link to="/courses" className={`${pillNavy} mt-6 h-12 px-6`}><Compass className="h-4 w-4" />Explore Courses</Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {courses.map((c) => {
                const p = courseProgress(c, learner.completed[c.slug]);
                const quiz = getQuiz(c.slug, state);
                const best = bestAttempt(state.attempts, user!.id, c.slug);
                const el = eligibility({ totalLessons: p.total, doneLessons: p.done, hasQuiz: !!quiz, quizPassed: !!best?.passed });
                const cert = mine.find((m) => m.slug === c.slug && m.status !== "rejected");
                return (
                  <div key={c.slug} className="flex gap-4 rounded-[22px] border border-border bg-card p-2 pr-4 shadow-card">
                    <div aria-hidden className={`hidden w-24 shrink-0 rounded-[16px] sm:block ${coursePattern(c.slug)}`} />
                    <div className="min-w-0 flex-1 py-2 pl-2 sm:pl-0">
                      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-primary">{c.category}</p>
                      <p className="font-display mt-0.5 line-clamp-1 text-base font-bold leading-snug text-foreground">{c.title}</p>

                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Lessons: ${p.percent}%`}>
                          <div className="h-full rounded-full bg-[oklch(0.72_0.17_152)]" style={{ width: `${p.percent}%` }} />
                        </div>
                        <span className="text-xs font-bold text-foreground">{p.percent}%</span>
                      </div>

                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        <Check ok={p.done === p.total}>Lessons {p.done}/{p.total}</Check>
                        {quiz ? (
                          <Check ok={!!best?.passed}>Assessment {best ? `best ${best.score}% (pass ${quiz.passMark}%)` : "not attempted"}</Check>
                        ) : (
                          <li className="inline-flex items-center rounded-full bg-(--h-blue-xl) px-2.5 py-1 text-xs font-semibold text-muted-foreground">No assessment required</li>
                        )}
                      </ul>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {quiz && !best?.passed && <Link to="/learn/$slug/quiz" params={{ slug: c.slug }} className={pillOutline}>Take assessment</Link>}
                        {cert?.status === "issued" ? (
                          <Link to="/certificates/$certId" params={{ certId: cert.id }} className={pillNavy}><Award className="h-4 w-4 text-(--color-gold)" />View demo certificate</Link>
                        ) : cert?.status === "requested" ? (
                          <span className="inline-flex h-10 items-center gap-1.5 rounded-full bg-(--h-yel-l) px-4 text-xs font-semibold text-[oklch(0.45_0.12_80)]"><Clock className="h-3.5 w-3.5" />Awaiting university authorisation</span>
                        ) : (
                          <button
                            className={pillNavy}
                            disabled={!el.eligible}
                            onClick={() => { const e = requestCertificate(user!, c, best?.score); e ? toast.error(e) : toast.success("Certificate requested", { description: "An administrator will review it." }); }}
                          >
                            Request certificate (demo)
                          </button>
                        )}
                      </div>
                      {!el.eligible && <p className="mt-2 text-xs text-muted-foreground">{el.reasons.join(" ")}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
