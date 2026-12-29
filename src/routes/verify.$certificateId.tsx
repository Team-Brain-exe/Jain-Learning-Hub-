import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BadgeCheck, BadgeX, Search } from "lucide-react";
import { ApiError, verifyCertificateByCode, type CertificatePublicVerification } from "@/lib/api-client";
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
  return <VerifyResult key={certificateId} code={certificateId} />;
}

type Result =
  | { state: "loading" | "invalid" | "unavailable" }
  | { state: "valid"; cert: CertificatePublicVerification };

export function VerifyResult({ code }: { code: string }) {
  const [result, setResult] = useState<Result>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setResult({ state: "loading" });
    verifyCertificateByCode(code)
      .then((cert) => {
        if (active) setResult(cert.is_valid ? { state: "valid", cert } : { state: "invalid" });
      })
      .catch((err) => {
        // Only "not found" means the code is bad. Anything else means we could not check.
        const invalid = err instanceof ApiError && err.status === 404;
        if (active) setResult({ state: invalid ? "invalid" : "unavailable" });
      });
    return () => {
      active = false;
    };
  }, [code, attempt]);

  const ok = result.state === "valid";
  const badge = {
    loading: "Checking",
    valid: result.state === "valid" && result.cert.is_sample ? "Sample" : "Verified",
    invalid: "No match",
    unavailable: "Not checked",
  }[result.state];
  const heading = {
    loading: "Checking certificate…",
    valid:
      result.state === "valid" && result.cert.is_sample
        ? "This is a sample certificate."
        : "Certificate is valid.",
    invalid: "Certificate not found.",
    unavailable: "Verification is unavailable.",
  }[result.state];

  return (
    <VerifyLayout>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${ok ? "bg-(--h-grn-l) text-[oklch(0.42_0.13_152)]" : "bg-(--h-coral-l) text-[oklch(0.45_0.14_35)]"}`}>
        {ok ? <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> : <BadgeX className="h-3.5 w-3.5" aria-hidden />}
        {badge}
      </span>
      <h1 aria-live="polite" className="font-display mt-4 text-[clamp(36px,3.8vw,52px)] font-bold leading-[0.98] tracking-tight text-navy">
        {heading}
      </h1>

      {result.state === "valid" && (
        <dl className="mt-7 overflow-hidden rounded-[22px] border border-border bg-card shadow-card">
          <div className="pat-git h-2" aria-hidden />
          <div className="divide-y divide-border px-5">
            {[
              ["Certificate ID", result.cert.certificate_code],
              ["Holder", result.cert.recipient_name],
              ["Course", result.cert.course_title],
              ["Type", result.cert.certificate_type === "PEER_EDUCATOR" ? "Peer educator" : "Course completion"],
              ["Issued", fmtDate(result.cert.issued_at)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className={`text-right font-semibold text-navy ${k === "Certificate ID" ? "font-mono" : ""}`}>{v}</dd>
              </div>
            ))}
          </div>
        </dl>
      )}
      {result.state === "invalid" && (
        <p className="mt-3 text-base text-muted-foreground">
          No issued certificate matches <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-sm text-navy">{code}</span>. Check the ID and try again.
        </p>
      )}
      {result.state === "unavailable" && (
        <div role="alert" className="mt-3 text-base text-muted-foreground">
          <p>We could not reach the certificate registry. This does not mean the certificate is invalid.</p>
          <button type="button" className="mt-2 font-semibold text-primary underline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      <Link to="/verify" className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-navy text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <Search className="h-4 w-4" />Verify another
      </Link>
    </VerifyLayout>
  );
}
