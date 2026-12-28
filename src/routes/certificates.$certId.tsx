import { createFileRoute, Link } from "@tanstack/react-router";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Award, Printer, ShieldCheck } from "lucide-react";
import { usePlatform } from "@/data/platform";
import { JgiLogo } from "@/components/layout/Brand";
import { fmtDate, RequireRole } from "@/components/studio/ui";
import { coursePattern } from "@/components/home/course-art";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/certificates/$certId")({
  head: () => ({
    meta: [{ title: "Certificate — JAIN FET Learning Hub" }, { name: "robots", content: "noindex" }],
    // Homepage look: scoped palette, course patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap" },
    ],
  }),
  component: () => <RequireRole roles={["learner", "creator", "reviewer", "admin"]}><View /></RequireRole>,
});

const pillNavy =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-navy px-5 text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const pillOutline =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-5 text-sm font-semibold text-navy transition hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function View() {
  const { certId } = Route.useParams();
  const cert = usePlatform().certificates.find((c) => c.id === certId && c.status === "issued");

  if (!cert)
    return (
      <div className="home min-h-screen bg-background px-2 pt-2 sm:px-4 sm:pt-3">
        <div className="home-dots mx-auto max-w-xl rounded-[28px] border border-border bg-card p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-(--h-yel) text-navy"><Award className="h-7 w-7" /></div>
          <h1 className="font-display mt-4 text-2xl font-bold text-navy">Certificate not found or not yet issued</h1>
          <Link to="/certificates" className={`${pillNavy} mt-6`}><ArrowLeft className="h-4 w-4" />Back to certificates</Link>
        </div>
      </div>
    );

  const url = typeof window !== "undefined" ? `${window.location.origin}/verify/${cert.id}` : `/verify/${cert.id}`;

  return (
    <div className="home min-h-screen bg-background print:bg-white">
      <div className="mx-auto max-w-5xl px-2 pb-16 pt-2 sm:px-4 sm:pt-3 print:p-0">
        {/* Toolbar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-primary p-3 pl-4 text-white print:hidden">
          <Link to="/certificates" className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-white/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <ArrowLeft className="h-4 w-4" />Certificates
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link to="/verify/$certificateId" params={{ certificateId: cert.id }} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/40 px-4 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10">
              <ShieldCheck className="h-4 w-4" />Verify page
            </Link>
            <button className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-semibold text-navy transition hover:bg-(--h-yel)" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />Print / Save as PDF
            </button>
          </div>
        </div>

        <p className="mb-4 rounded-[22px] border border-border bg-(--h-yel-l) p-3 text-center text-sm font-semibold text-navy">
          Demo certificate stored in this browser. It is not an issued university certificate.
        </p>

        {/* The certificate */}
        <article className="relative overflow-hidden rounded-[28px] border border-border bg-card shadow-card print:rounded-none print:border-0 print:shadow-none">
          <div aria-hidden className={`h-3 w-full ${coursePattern(cert.slug)} [print-color-adjust:exact]`} />
          <div className="m-3 rounded-[20px] border-2 border-navy/15 px-6 py-10 text-center sm:m-5 sm:px-12 sm:py-12">
            <JgiLogo className="mx-auto h-16 w-16" />
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">JAIN Faculty of Engineering and Technology</p>

            <span className="mt-8 inline-flex items-center gap-1.5 rounded-full bg-(--h-yel) px-3 py-1 text-xs font-semibold text-navy [print-color-adjust:exact]">
              <Award className="h-3.5 w-3.5" />Certificate of Completion
            </span>

            <p className="mt-8 text-muted-foreground">This certifies that</p>
            <p className="font-display mt-2 text-[clamp(30px,4.4vw,48px)] font-bold leading-tight text-navy">{cert.learnerName}</p>
            <div aria-hidden className="mx-auto mt-3 h-1 w-24 rounded-full bg-(--h-yel) [print-color-adjust:exact]" />
            <p className="mt-6 text-muted-foreground">has successfully completed the course</p>
            <p className="font-display mt-2 text-2xl font-bold text-primary sm:text-3xl">{cert.courseTitle}</p>
            {cert.quizScore !== undefined && (
              <span className="mt-4 inline-flex rounded-full bg-(--h-grn-l) px-3 py-1 text-xs font-semibold text-[oklch(0.42_0.13_152)] [print-color-adjust:exact]">
                Assessment score: {cert.quizScore}%
              </span>
            )}

            <div className="mt-12 grid items-end gap-6 text-left text-sm sm:grid-cols-[1fr_auto]">
              <dl className="grid grid-cols-2 gap-4 rounded-[18px] bg-(--h-blue-xl) p-4 [print-color-adjust:exact]">
                <div><dt className="text-xs text-muted-foreground">Issued on</dt><dd className="font-semibold text-navy">{fmtDate(cert.issuedAt)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Authorised by</dt><dd className="font-semibold text-navy">{cert.issuedBy}</dd></div>
              </dl>
              <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:text-right">
                <div className="rounded-[14px] border border-border bg-white p-2"><QRCodeSVG value={url} size={88} /></div>
                <div>
                  <p className="font-mono text-xs font-semibold text-navy">{cert.id}</p>
                  <p className="text-xs text-muted-foreground">Verify at /verify/{cert.id}</p>
                </div>
              </div>
            </div>

            <p className="mt-10 text-xs text-muted-foreground">Demo certificate — layout and wording pending institutional approval.</p>
          </div>
        </article>

        <div className="mt-6 flex justify-center print:hidden">
          <Link to="/certificates" className={pillOutline}>All certificates</Link>
        </div>
      </div>
    </div>
  );
}
