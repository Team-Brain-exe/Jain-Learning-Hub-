import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type React from "react";

vi.mock("@tanstack/react-router", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("@tanstack/react-router")),
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock("@/components/auth/VerifyLayout", () => ({
  VerifyLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  verifyHeadLinks: () => [],
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "s1", role: "learner" } }) }));

import * as api from "@/lib/api-client";
import { Certificates } from "@/routes/certificates.index";
import { VerifyResult } from "@/routes/verify.$certificateId";

const cert = {
  id: "c1",
  certificate_code: "JFET-REAL01",
  title: "Algorithms",
  certificate_type: "COURSE_COMPLETION",
  is_sample: false,
  issued_at: "2026-12-01T00:00:00Z",
} as api.BackendCertificate;

beforeEach(() => vi.restoreAllMocks());

describe("student certificates", () => {
  it("shows loading, then backend certificates", async () => {
    vi.spyOn(api, "fetchMyCertificates").mockResolvedValue([cert]);
    render(<Certificates />);
    expect(screen.getByText(/loading your certificates/i)).toBeInTheDocument();
    expect(await screen.findByText("JFET-REAL01")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    vi.spyOn(api, "fetchMyCertificates").mockResolvedValue([]);
    render(<Certificates />);
    expect(await screen.findByText(/no certificates have been issued/i)).toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    vi.spyOn(api, "fetchMyCertificates")
      .mockRejectedValueOnce(new api.ApiError(500, "boom"))
      .mockResolvedValue([cert]);
    render(<Certificates />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("JFET-REAL01")).toBeInTheDocument();
  });
});

describe("public verification", () => {
  const valid = {
    is_valid: true,
    certificate_code: "JFET-REAL01",
    recipient_name: "Asha",
    course_title: "Algorithms",
    certificate_type: "COURSE_COMPLETION",
    issued_at: "2026-12-01T00:00:00Z",
  };

  it("shows a valid certificate from the backend", async () => {
    vi.spyOn(api, "verifyCertificateByCode").mockResolvedValue(valid);
    render(<VerifyResult code="JFET-REAL01" />);
    expect(await screen.findByText("Certificate is valid.")).toBeInTheDocument();
    expect(screen.getByText("Asha")).toBeInTheDocument();
  });

  it("labels a sample certificate", async () => {
    vi.spyOn(api, "verifyCertificateByCode").mockResolvedValue({ ...valid, is_sample: true });
    render(<VerifyResult code="JFET-REAL01" />);
    expect(await screen.findByText("This is a sample certificate.")).toBeInTheDocument();
  });

  it("reports an unknown code as not found", async () => {
    vi.spyOn(api, "verifyCertificateByCode").mockRejectedValue(new api.ApiError(404, "no"));
    render(<VerifyResult code="BAD" />);
    expect(await screen.findByText("Certificate not found.")).toBeInTheDocument();
  });

  it("does not call a certificate invalid when the server is down", async () => {
    vi.spyOn(api, "verifyCertificateByCode").mockRejectedValue(new TypeError("offline"));
    render(<VerifyResult code="JFET-REAL01" />);
    expect(await screen.findByText("Verification is unavailable.")).toBeInTheDocument();
  });
});
