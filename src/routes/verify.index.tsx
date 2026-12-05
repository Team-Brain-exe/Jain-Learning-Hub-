import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { VerifyLayout, verifyHeadLinks } from "@/components/auth/VerifyLayout";
import homeCss from "@/components/home/home.css?url";

export const Route = createFileRoute("/verify/")({
  head: () => ({
    meta: [{ title: "Verify a certificate — JAIN FET Learning Hub" }, { name: "description", content: "Check the authenticity of a JAIN FET Learning Hub certificate." }],
    links: verifyHeadLinks(homeCss),
  }),
  component: () => {
    const [code, setCode] = useState("");
    const navigate = useNavigate();
    return (
      <VerifyLayout>
        <span className="inline-flex items-center rounded-full bg-(--h-yel) px-3 py-1 text-xs font-semibold text-navy">Verify</span>
        <h1 className="font-display mt-4 text-[clamp(38px,4vw,56px)] font-bold leading-[0.98] tracking-tight text-navy">
          Check a <span className="text-primary">certificate.</span>
        </h1>
        <p className="mt-3 text-base text-muted-foreground">Enter the certificate ID printed on the certificate (e.g. JFET-XXXXXX).</p>
        <form className="mt-7 space-y-3" onSubmit={(e) => { e.preventDefault(); if (code.trim()) navigate({ to: "/verify/$certificateId", params: { certificateId: code.trim() } }); }}>
          <label className="block text-sm font-semibold text-navy">
            Certificate ID
            <input
              className="mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 font-mono text-sm uppercase tracking-wider outline-none transition placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="JFET-…"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button className="h-12 w-full rounded-full bg-navy text-sm font-semibold text-navy-foreground transition hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Verify</button>
        </form>
        <p className="mt-6 flex items-center justify-center gap-1.5 rounded-full bg-(--h-blue-xl) px-4 py-2.5 text-center text-xs font-medium text-navy">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
          No sign-in needed to verify.
        </p>
      </VerifyLayout>
    );
  },
});
