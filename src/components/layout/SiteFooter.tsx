import { Link } from "@tanstack/react-router";
import { ArrowRight, Mail, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { categories } from "@/data/courses";
import { JgiLogo } from "./Brand";

/** Homepage accent colours, shown as a row of small pills above the closing line. */
const STRIPE = [
  "oklch(0.87 0.17 92)",
  "oklch(0.72 0.17 152)",
  "oklch(0.68 0.15 262)",
  "oklch(0.76 0.14 35)",
  "oklch(0.82 0.1 295)",
  "oklch(0.8 0.11 200)",
];

const linkCls =
  "text-sm text-white/70 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-gold) rounded-sm";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-white/45">
        {title}
      </p>
      <ul className="mt-4 space-y-3">{children}</ul>
    </nav>
  );
}

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="px-2 pb-2 sm:px-4 sm:pb-4">
      <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[28px] bg-navy text-white">
        {/* white dot grid, strongest at the top and fading out behind the links */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: "radial-gradient(rgb(255 255 255 / 0.24) 1.3px, transparent 1.7px)",
            backgroundSize: "20px 20px",
            maskImage: "linear-gradient(to bottom, black 0%, black 35%, transparent 85%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 35%, transparent 85%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-6 sm:px-10">
          {/* closing call to action */}
          <div className="flex flex-col gap-8 border-b border-white/10 py-12 lg:flex-row lg:items-end lg:justify-between lg:py-14">
            <div className="max-w-2xl">
              <div aria-hidden className="mb-6 flex gap-1.5">
                {STRIPE.map((c) => (
                  <span key={c} className="h-1.5 w-8 rounded-full" style={{ background: c }} />
                ))}
              </div>
              <p
                className="text-[clamp(30px,4vw,52px)] font-bold leading-[1.02] tracking-[-0.035em]"
                style={{ fontFamily: '"Inter Tight", var(--font-sans)' }}
              >
                Learn from the people who teach you.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/courses"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-navy transition hover:bg-(--color-gold)"
              >
                Explore courses <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/become-a-creator"
                className="inline-flex h-12 items-center rounded-full border border-white/30 px-6 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10"
              >
                Become a creator
              </Link>
            </div>
          </div>

          {/* brand + link groups */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.4fr_repeat(4,1fr)] lg:gap-8">
            <div className="col-span-2 lg:col-span-1">
              <Link
                to="/"
                aria-label="JAIN × Learning Hub, home"
                className="inline-flex items-center gap-3 rounded-2xl bg-white py-2 pl-3 pr-4 text-navy"
              >
                <JgiLogo className="h-8 w-[72px]" />
                <span aria-hidden className="text-navy/40">
                  ×
                </span>
                <span className="font-bold tracking-tight">Learning Hub</span>
              </Link>
              <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/70">
                Courses by JAIN FET faculty, and by senior students whose courses faculty have
                reviewed.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-white/70">
                <li className="flex gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-white/45" />
                  <span>
                    Faculty of Engineering and Technology, JAIN (Deemed-to-be University), Bengaluru
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-white/45" />
                  <span>
                    learninghub@example.edu
                    <span className="block text-xs text-white/45">placeholder address</span>
                  </span>
                </li>
              </ul>
            </div>

            <Column title="Learn">
              <li>
                <Link to="/courses" className={linkCls}>
                  All courses
                </Link>
              </li>
              <li>
                <Link to="/" hash="paths" className={linkCls}>
                  Learning paths
                </Link>
              </li>
              <li>
                <Link to="/my-learning" className={linkCls}>
                  My learning
                </Link>
              </li>
              <li>
                <Link to="/verify" className={linkCls}>
                  Verify a certificate
                </Link>
              </li>
            </Column>

            <Column title="Teach">
              <li>
                <Link to="/become-a-creator" className={linkCls}>
                  Start teaching
                </Link>
              </li>
              <li>
                <Link to="/creator" className={linkCls}>
                  Creator studio
                </Link>
              </li>
              <li>
                <Link to="/about" className={linkCls}>
                  How review works
                </Link>
              </li>
            </Column>

            <Column title="Subjects">
              {categories.slice(0, 5).map((c) => (
                <li key={c.name}>
                  <Link to="/courses" search={{ category: c.name }} className={linkCls}>
                    {c.name}
                  </Link>
                </li>
              ))}
            </Column>

            <Column title="Support">
              <li>
                <Link to="/about" hash="help" className={linkCls}>
                  Help centre
                </Link>
              </li>
              <li>
                <Link to="/about" className={linkCls}>
                  About the hub
                </Link>
              </li>
            </Column>
          </div>
        </div>

        <div className="relative border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-6 py-5 text-xs text-white/50 sm:px-10">
            <p>© {year} JAIN FET Learning Hub. All rights reserved.</p>
            <p>
              Official university branding and certification are subject to institutional approval.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
