"use client";

import React, { useEffect, useState } from "react";
import {
  FileBarChart2,
  Download,
  RefreshCw,
  Loader2,
  AlertCircle,
  ShieldAlert,
  CheckSquare,
  History,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { fetchTenders, TenderRecord } from "@/lib/tenders-api";
import {
  AuditEvent,
  BidReadinessReport,
  fetchAuditEvents,
  fetchBidReadinessReport,
  generateBidReadinessReport,
  ReadinessLabel,
} from "@/lib/phase5-api";

const READINESS_STYLES: Record<ReadinessLabel, string> = {
  "Evidence Ready for Review": "bg-[#E8F3EC] text-[#173F36]",
  "Action Required": "bg-[#FFF4E5] text-[#92400E]",
  "Significant Gaps Identified": "bg-[#FDECEC] text-[#8F1D1D]",
  "Insufficient Information": "bg-[#F7F8F7] text-[#52615B]",
};

export function ReportsWorkspace() {
  const [tenders, setTenders] = useState<TenderRecord[]>([]);
  const [selectedTenderId, setSelectedTenderId] = useState<string>("");
  const [report, setReport] = useState<BidReadinessReport | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [tRes, aRes] = await Promise.all([
          fetchTenders(),
          fetchAuditEvents(30),
        ]);
        setTenders(tRes.tenders);
        setAuditEvents(aRes);
        if (tRes.tenders.length > 0) {
          setSelectedTenderId(tRes.tenders[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load reports.");
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, []);

  useEffect(() => {
    if (!selectedTenderId) return;
    async function loadRep() {
      setError(null);
      try {
        const saved = await fetchBidReadinessReport(selectedTenderId);
        setReport(saved);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load report.");
      }
    }
    void loadRep();
  }, [selectedTenderId]);

  async function handleGenerate() {
    if (!selectedTenderId) return;
    setGenerating(true);
    setError(null);
    try {
      const [rep, events] = await Promise.all([
        generateBidReadinessReport(selectedTenderId),
        fetchAuditEvents(30),
      ]);
      setReport(rep);
      setAuditEvents(events);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Report generation failed."
      );
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
            <FileBarChart2 className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
            Phase 5 · Bid Readiness Report
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
            Bid Readiness Reports &amp; Audit Trail
          </h1>
          <p className="mt-1 text-sm text-[#52615B]">
            Transparent preparation reports with source citations and PDF
            export — no misleading percentages or win probabilities.
          </p>
        </div>

        {tenders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select tender for report"
              value={selectedTenderId}
              onChange={(e) => setSelectedTenderId(e.target.value)}
              className="rounded-[10px] border border-[#E7EDE9] bg-white px-3 py-2 text-xs font-medium text-[#172B27] focus:border-[#28745C] focus:outline-none"
            >
              {tenders.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#173F36] px-4 py-2 text-xs font-medium text-white hover:bg-[#28745C] disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>
                {report ? "Regenerate Report" : "Generate Readiness Report"}
              </span>
            </button>

            {selectedTenderId && (
              <a
                href={`/api/reports/${selectedTenderId}/pdf`}
                className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E7EDE9] bg-white px-4 py-2 text-xs font-medium text-[#173F36] hover:bg-[#E8F3EC]/50"
              >
                <Download className="h-3.5 w-3.5 text-[#28745C]" />
                <span>Download Report PDF</span>
              </a>
            )}
          </div>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] bg-[#FDECEC] px-4 py-3 text-xs text-[#7A1F1F]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Card>
          <div className="flex items-center justify-center py-12 text-xs text-[#52615B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading reports...
          </div>
        </Card>
      ) : !report ? (
        <Card>
          <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-8 text-center">
            <FileBarChart2 className="mx-auto mb-2 h-6 w-6 text-[#28745C]" />
            <p className="text-sm font-semibold text-[#172B27]">
              No Bid Readiness Report generated for this tender yet
            </p>
            <p className="mt-1 text-xs text-[#52615B]">
              Click &ldquo;Generate Readiness Report&rdquo; above to compile
              requirements, evidence matches, risks, and preparation steps.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Readiness Banner */}
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      READINESS_STYLES[report.readiness_label]
                    }`}
                  >
                    {report.readiness_label}
                  </span>
                  <span className="text-xs text-[#52615B]">
                    Generated: {new Date(report.generated_at).toLocaleString()} ·
                    Model: {report.model_name}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#172B27]">
                  {report.readiness_basis}
                </p>
                <p className="rounded-[10px] bg-[#F7F8F7] px-3 py-2 text-[11px] text-[#52615B]">
                  {report.disclaimer}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Total", value: report.summary.total_requirements },
                { label: "Matched", value: report.summary.matched },
                { label: "Missing", value: report.summary.missing },
                { label: "Unclear", value: report.summary.unclear },
                {
                  label: "Needs Review",
                  value: report.summary.needs_human_review,
                },
                {
                  label: "Not Verifiable",
                  value: report.summary.not_verifiable,
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/65 p-3"
                >
                  <p className="text-[11px] text-[#52615B]">{s.label}</p>
                  <p className="mt-0.5 text-lg font-semibold text-[#172B27]">
                    {s.value}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          {/* Checklist + Risks */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-[#28745C]" />
                <h2 className="text-sm font-semibold text-[#172B27]">
                  Actionable Preparation Checklist
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-[#172B27]">
                {report.preparation_checklist.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-[10px] border border-[#E7EDE9] bg-[#F7F8F7]/50 px-3 py-2"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#B45309]" />
                <h2 className="text-sm font-semibold text-[#172B27]">
                  Risks &amp; Expired Certificates
                </h2>
              </div>
              <div className="space-y-2 text-xs">
                {report.detected_risks.map((rk) => (
                  <div
                    key={rk.risk_id}
                    className="rounded-[10px] border border-[#E7EDE9] bg-[#FFF4E5]/60 p-3"
                  >
                    <p className="font-semibold text-[#172B27]">
                      [{rk.severity}] {rk.title}
                    </p>
                    <p className="mt-1 text-[#52615B]">{rk.explanation}</p>
                  </div>
                ))}
                {report.expired_certificates.map((ex) => (
                  <div
                    key={ex.document_id}
                    className="rounded-[10px] border border-[#E7EDE9] bg-[#FDECEC] p-3 text-[#7A1F1F]"
                  >
                    <p className="font-semibold">
                      Expired Certificate: {ex.filename}
                    </p>
                    <p className="mt-0.5">
                      Category: {ex.category} · Expiry: {ex.expiry_date || "N/A"}
                    </p>
                  </div>
                ))}
                {report.detected_risks.length === 0 &&
                  report.expired_certificates.length === 0 && (
                    <p className="text-[#52615B]">
                      No risks or expired certificates flagged.
                    </p>
                  )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Audit Trail */}
      <Card>
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-[#173F36]" />
          <h2 className="text-sm font-semibold text-[#172B27]">
            Workspace Audit Trail ({auditEvents.length})
          </h2>
        </div>
        {auditEvents.length === 0 ? (
          <p className="text-xs text-[#52615B]">No audit events recorded yet.</p>
        ) : (
          <div className="max-h-[240px] space-y-1.5 overflow-y-auto pr-1 text-xs">
            {auditEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E7EDE9] bg-[#F7F8F7]/50 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#E8F3EC] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#173F36]">
                    {ev.action_type}
                  </span>
                  <span className="font-mono text-[11px] text-[#52615B]">
                    {ev.record_id.slice(0, 8)}...
                  </span>
                </div>
                <span className="text-[11px] text-[#52615B]">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

