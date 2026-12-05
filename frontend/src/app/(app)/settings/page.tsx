"use client";

import React, { useEffect, useState } from "react";
import {
  RefreshCw,
  Server,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";

interface BackendStatus {
  status: string;
  service: string;
  phase: string;
  environment: string;
  integrations: {
    supabase_configured: boolean;
    gemini_configured: boolean;
    gemini_model: string;
  };
}

export default function SettingsPage() {
  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

  const [statusData, setStatusData] = useState<BackendStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchBackendStatus() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/v1/status`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Backend responded with status ${res.status}`);
      }
      const data = (await res.json()) as BackendStatus;
      setStatusData(data);
    } catch (err) {
      setStatusData(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the FastAPI backend."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchBackendStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-1">
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
          Phase 1 Workspace
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
          Settings
        </h1>
        <p className="text-sm text-[#52615B] sm:text-[15px]">
          Workspace environment, backend connectivity, and security status.
        </p>
      </header>

      {/* Backend connectivity card */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8F3EC] text-[#173F36]">
              <Server className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172B27]">
                FastAPI Backend Connection
              </h2>
              <p className="mt-0.5 text-xs text-[#52615B]">
                Live check against <code className="font-mono">{apiBase}/api/v1/status</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchBackendStatus}
            disabled={loading}
            className="cg-transition inline-flex items-center gap-2 rounded-[12px] border border-[#E7EDE9] bg-white px-3.5 py-2 text-xs font-medium text-[#172B27] hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/40 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{loading ? "Checking..." : "Refresh status"}</span>
          </button>
        </div>

        <div className="mt-5">
          {loading && !statusData && (
            <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-4 text-sm text-[#52615B]">
              Checking backend health...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[12px] border border-[#E7EDE9] bg-[#FDECEC] p-4 text-sm text-[#7A1F1F]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">Backend unreachable</p>
                <p className="mt-0.5 text-xs">{error}</p>
              </div>
            </div>
          )}

          {statusData && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 rounded-[12px] bg-[#E8F3EC] px-4 py-3 text-sm text-[#173F36]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#28745C]" aria-hidden="true" />
                <span className="font-medium">
                  Connected to {statusData.service} ({statusData.status})
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-3.5">
                  <p className="text-xs text-[#52615B]">Environment</p>
                  <p className="mt-1 text-sm font-semibold text-[#172B27]">
                    {statusData.environment}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-3.5">
                  <p className="text-xs text-[#52615B]">Phase</p>
                  <p className="mt-1 text-sm font-semibold text-[#172B27]">
                    {statusData.phase}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-3.5">
                  <p className="text-xs text-[#52615B]">Supabase</p>
                  <p className="mt-1 text-sm font-semibold text-[#172B27]">
                    {statusData.integrations.supabase_configured
                      ? "Configured"
                      : "Pending setup"}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-3.5">
                  <p className="text-xs text-[#52615B]">Gemini AI</p>
                  <p className="mt-1 text-sm font-semibold text-[#172B27]">
                    {statusData.integrations.gemini_configured
                      ? `Configured (${statusData.integrations.gemini_model})`
                      : "Pending setup"}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Security note */}
      <Card>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8F3EC] text-[#173F36]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#172B27]">
              Security & Secrets Policy
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#52615B]">
              Demo credentials, session signing secrets, Supabase service role
              keys, and Google Gemini API keys are stored strictly in
              server-side environment variables and are never exposed to browser
              JavaScript.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}

