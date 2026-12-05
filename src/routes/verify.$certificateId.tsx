import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, BadgeX, Search } from "lucide-react";
import { usePlatform } from "@/data/platform";
import { fmtDate } from "@/components/studio/ui";
import { VerifyLayout, verifyHeadLinks } from "@/components/auth/VerifyLayout";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/verify/$certificateId")({
  head: () => ({
    meta: [{ title: "Certificate verification — JAIN FET Learning Hub" }, { name: "robots", content: "noindex" }],
    links: verifyHeadLinks(homeCss),
  }),
  component: Verify,
});

function Verify() {
  const { certificateId } = Route.useParams();
  const cert = usePlatform().certificates.find((c) => c.id.toLowerCase() === certificateId.toLowerCase());
  const ok = cert?.status === "issued";
  return (
    <VerifyLayout>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${ok ? "bg-(--h-grn-l) text-[oklch(0.42_0.13_152)]" : "bg-(--h-coral-l) text-[oklch(0.45_0.14_35)]"}`}>
        {ok ? <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> : <BadgeX className="h-3.5 w-3.5" aria-hidden />}
        {ok ? "Verified" : "No match"}
      </span>
      <h1 className="font-display mt-4 text-[clamp(36px,3.8vw,52px)] font-bold leading-[0.98] tracking-tight text-navy">
        {ok ? <>Certificate is <span className="text-[oklch(0.55_0.15_152)]">valid.</span></> : <>Certificate <span className="text-[oklch(0.6_0.16_35)]">not found.</span></>}
      </h1>

      {ok && cert ? (
        <dl className="mt-7 overflow-hidden rounded-[22px] border border-border bg-card shadow-card">
          <div className="pat-git h-2" aria-hidden />
          <div className="divide-y divide-border px-5">
            {[["Certificate ID", cert.id], ["Holder", cert.learnerName], ["Course", cert.courseTitle], ["Issued", fmtDate(cert.issuedAt)], ["Authorised by", cert.issuedBy ?? "—"]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className={`text-right font-semibold text-navy ${k === "Certificate ID" ? "font-mono" : ""}`}>{v}</dd>
              </div>
            ))}
          </div>
        </dl>
      ) : (
        <p className="mt-3 text-base text-muted-foreground">
          No issued certificate matches <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-sm text-navy">{certificateId}</span>. Check the ID and try again.
        </p>
      )}

      <Link to="/verify" className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-navy text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <Search className="h-4 w-4" />Verify another
      </Link>
      <p className="mt-6 text-center text-xs text-muted-foreground">Demo: verification reads certificates stored in this browser. A live deployment verifies against the university database.</p>
    </VerifyLayout>
  );
}
