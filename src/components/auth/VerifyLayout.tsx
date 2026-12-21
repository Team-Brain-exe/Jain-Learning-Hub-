import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ArrowLeft, Award, BadgeCheck, Hash, QrCode } from "lucide-react";
import { AuthShowcase } from "./AuthShowcase";

/** Left-panel visual for verification: a mini certificate and the three steps. */
function VerifySteps() {
  const steps = [
    { icon: Hash, title: "Find the ID", body: "Printed under the QR code, like JFET-XXXXXX." },
    { icon: QrCode, title: "Scan or type it", body: "The QR code opens this page with the ID filled in." },
    { icon: BadgeCheck, title: "See the record", body: "Holder, course, issue date and who authorised it." },
  ];
  return (
    <div className="flex max-w-[520px] items-center gap-8">
      <div aria-hidden className="home-bob relative hidden w-44 shrink-0 -rotate-6 rounded-[18px] bg-white p-4 text-navy shadow-xl xl:block">
        <div className="pat-git h-2.5 w-full rounded-full" />
        <div className="mx-auto mt-4 grid h-10 w-10 place-items-center rounded-full bg-(--h-yel)"><Award className="h-5 w-5" /></div>
        <div className="mx-auto mt-3 h-2 w-24 rounded-full bg-navy/80" />
        <div className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-muted" />
        <div className="mt-4 flex items-end justify-between">
          <div className="h-1.5 w-12 rounded-full bg-muted" />
          <QrCode className="h-8 w-8 text-navy/70" />
        </div>
        <span className="absolute -right-4 -top-3 rotate-12 rounded-full bg-(--h-grn) px-2.5 py-1 text-[11px] font-bold text-navy shadow">Valid ✓</span>
      </div>
      <ol className="space-y-4">
        {steps.map(({ icon: I, title, body }, i) => (
          <li key={title} className="flex gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-white"><I className="h-4 w-4" aria-hidden /></span>
            <div>
              <p className="font-display font-bold text-white"><span className="text-(--h-yel)">{i + 1}.</span> {title}</p>
              <p className="text-sm text-white/75">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Split layout shared by /verify and /verify/:id — blue showcase left, the page's content right. */
export function VerifyLayout({ children }: { children: ReactNode }) {
  return (
    <div className="home grid min-h-screen bg-background lg:grid-cols-2">
      <AuthShowcase
        title="Trust, but"
        accent="verify."
        body="Anyone can confirm a JAIN FET Learning Hub certificate is genuine — no account needed."
        visual={<VerifySteps />}
      />
      <section className="relative flex flex-col px-5 py-6 sm:px-12 sm:py-8">
        <div className="flex justify-end">
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-muted-foreground transition hover:bg-(--h-blue-xl) hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <ArrowLeft className="h-4 w-4" />Back to the site
          </Link>
        </div>
        <div className="mx-auto my-auto w-full max-w-[440px] py-10">{children}</div>
        <p className="text-center text-xs text-muted-foreground">JAIN FET Learning Hub · Faculty of Engineering and Technology</p>
      </section>
    </div>
  );
}

export const verifyHeadLinks = (homeCss: string) => [
  { rel: "stylesheet", href: homeCss },
  { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap" },
];
