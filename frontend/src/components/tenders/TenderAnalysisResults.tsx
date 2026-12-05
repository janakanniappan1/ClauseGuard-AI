"use client";

import React, { useMemo, useState } from "react";
import {
  Sparkles,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  AlertCircle,
  Info,
  ShieldAlert,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TenderStatusBadge } from "@/components/tenders/TenderStatusBadge";
import { RequirementMatchingSection } from "@/components/tenders/RequirementMatchingSection";
import type { RequirementMatchingRecord } from "@/lib/phase4-api";
import type {
  RequirementCategory,
  TenderAnalysisRecord,
  TenderRecord,
} from "@/lib/tenders-api";

interface TenderAnalysisResultsProps {
  tender: TenderRecord;
  analysis: TenderAnalysisRecord | null;
  loading: boolean;
  analyzing: boolean;
  error: string | null;
  onRunAnalysis: () => void;
  onJumpToPage: (pageNumber: number) => void;
  matching: RequirementMatchingRecord | null;
  loadingMatching: boolean;
  runningMatching: boolean;
  matchingError: string | null;
  onRunMatching: () => void;
}

const CATEGORY_TABS: Array<{ key: "All" | RequirementCategory; label: string }> = [
  { key: "All", label: "All" },
  { key: "Eligibility", label: "Eligibility" },
  { key: "Financial", label: "Financial" },
  { key: "Technical", label: "Technical" },
  { key: "MandatoryDocuments", label: "Mandatory Documents" },
  { key: "ImportantDates", label: "Important Dates" },
];

const SEVERITY_BADGE: Record<string, string> = {
  High: "bg-[#FDECEC] text-[#8F1D1D]",
  Medium: "bg-[#FFF4E5] text-[#92400E]",
  Low: "bg-[#E8F3EC] text-[#173F36]",
};

export function TenderAnalysisResults({
  tender,
  analysis,
  loading,
  analyzing,
  error,
  onRunAnalysis,
  onJumpToPage,
  matching,
  loadingMatching,
  runningMatching,
  matchingError,
  onRunMatching,
}: TenderAnalysisResultsProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | RequirementCategory
  >("All");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const filteredRequirements = useMemo(() => {
    if (!analysis?.requirements) return [];
    if (selectedCategory === "All") return analysis.requirements;
    return analysis.requirements.filter((r) => r.category === selectedCategory);
  }, [analysis, selectedCategory]);

  function toggleExpand(reqId: string) {
    setExpandedIds((prev) => ({ ...prev, [reqId]: !prev[reqId] }));
  }

  const overviewFields = analysis?.overview
    ? [
        { label: "Tender Title", value: analysis.overview.tender_title },
        { label: "Reference / ID", value: analysis.overview.tender_reference_id },
        {
          label: "Issuing Organisation",
          value: analysis.overview.issuing_organisation,
        },
        { label: "Department", value: analysis.overview.department },
        { label: "Tender Type", value: analysis.overview.tender_type },
        { label: "Published Date", value: analysis.overview.published_date },
        {
          label: "Submission Deadline",
          value: analysis.overview.submission_deadline,
        },
        { label: "Opening Date", value: analysis.overview.opening_date },
        { label: "Delivery Period", value: analysis.overview.delivery_period },
        { label: "Work Location", value: analysis.overview.work_location },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Analysis Control Bar */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#172B27]">
                AI Tender Intelligence — {tender.title}
              </h2>
              {analysis && <TenderStatusBadge status={analysis.status} />}
            </div>
            <p className="mt-1 text-xs text-[#52615B]">
              {analysis
                ? `Model: ${analysis.model_name} · Version: ${analysis.analysis_version} · ${analysis.requirement_count} requirements · ${analysis.risk_count} risks`
                : "Run structured Gemini analysis on the extracted PDF pages with page-level source traceability."}
            </p>
          </div>

          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={analyzing || tender.status !== "Completed"}
            className="cg-transition inline-flex items-center gap-2 rounded-[12px] bg-[#173F36] px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#28745C] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Analyzing Pages...</span>
              </>
            ) : analysis?.status === "Failed" || analysis?.status === "Completed" ? (
              <>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>
                  {analysis.status === "Failed" ? "Retry Analysis" : "Re-run Analysis"}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Analyze with Gemini AI</span>
              </>
            )}
          </button>
        </div>

        {(error || analysis?.error_message) && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-[#E7EDE9] bg-[#FDECEC] px-3.5 py-3 text-sm text-[#7A1F1F]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error || analysis?.error_message}</span>
          </div>
        )}
      </Card>

      {loading && !analysis && (
        <Card>
          <div className="flex items-center justify-center py-8 text-xs text-[#52615B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            Loading saved analysis...
          </div>
        </Card>
      )}

      {!loading && !analysis && !error && (
        <Card>
          <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-8 text-center">
            <Sparkles
              className="mx-auto mb-2.5 h-6 w-6 text-[#28745C]"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-[#172B27]">
              No AI analysis run yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#52615B]">
              Click &ldquo;Analyze with Gemini AI&rdquo; above to extract Tender
              Overview, Eligibility, Financial, Technical, Mandatory Documents,
              Important Dates, and Risk Alerts.
            </p>
          </div>
        </Card>
      )}

      {analysis && analysis.status === "Completed" && (
        <>
          {/* Extraction / Analysis Limitations */}
          {analysis.limitations && analysis.limitations.length > 0 && (
            <div
              role="note"
              className="rounded-[14px] border border-[#E7EDE9] bg-[#FFF4E5] px-4 py-3.5 text-xs text-[#7A4F01]"
            >
              <div className="flex items-center gap-2 font-semibold">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Document Extraction &amp; Scope Limitations</span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {analysis.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 1. Tender Overview */}
          <Card>
            <h3 className="text-base font-semibold text-[#172B27]">
              1. Tender Overview
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {overviewFields.map((item) => (
                <div
                  key={item.label}
                  className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/65 p-3"
                >
                  <p className="text-[11px] font-medium text-[#52615B]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#172B27]">
                    {item.value || "Not specified"}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          {/* 2-6. Requirements Explorer */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#172B27]">
                  2. Extracted Requirements ({analysis.requirements.length})
                </h3>
                <p className="text-xs text-[#52615B]">
                  Click any page reference to jump directly to the supporting
                  source page.
                </p>
              </div>
            </div>

            {/* Category filter pills */}
            <div className="mt-4 flex flex-wrap gap-2">
              {CATEGORY_TABS.map((tab) => {
                const count =
                  tab.key === "All"
                    ? analysis.requirements.length
                    : analysis.requirements.filter((r) => r.category === tab.key)
                        .length;
                const active = selectedCategory === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedCategory(tab.key)}
                    className={`cg-transition rounded-full px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C] ${
                      active
                        ? "bg-[#173F36] text-white"
                        : "border border-[#E7EDE9] bg-[#F7F8F7] text-[#52615B] hover:bg-[#E8F3EC]/60 hover:text-[#173F36]"
                    }`}
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-3">
              {filteredRequirements.length === 0 ? (
                <p className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/60 py-6 text-center text-xs text-[#52615B]">
                  No requirements found in this category.
                </p>
              ) : (
                filteredRequirements.map((req) => {
                  const expanded = Boolean(expandedIds[req.requirement_id]);
                  return (
                    <div
                      key={req.requirement_id}
                      className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/45 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#E8F3EC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#173F36]">
                              {req.requirement_id}
                            </span>
                            <span className="rounded-full border border-[#E7EDE9] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52615B]">
                              {req.category}
                            </span>
                            <span className="rounded-full bg-[#E8F3EC]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#173F36]">
                              {req.classification}
                            </span>
                            <span className="rounded-full border border-[#E7EDE9] bg-white px-2 py-0.5 text-[11px] text-[#52615B]">
                              {req.confidence} confidence
                            </span>
                            {req.needs_human_review && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4E5] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                Human Review
                              </span>
                            )}
                          </div>
                          <h4 className="mt-2 text-sm font-semibold text-[#172B27]">
                            {req.title}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-[#52615B]">
                            {req.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onJumpToPage(req.page_number)}
                            className="cg-transition inline-flex items-center gap-1 rounded-[8px] border border-[#28745C]/30 bg-[#E8F3EC] px-2.5 py-1 text-xs font-medium text-[#173F36] hover:bg-[#DCECE2]"
                          >
                            <span>Page {req.page_number}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleExpand(req.requirement_id)}
                            aria-expanded={expanded}
                            aria-label={`Toggle details for ${req.title}`}
                            className="cg-transition rounded-[8px] border border-[#E7EDE9] bg-white p-1.5 text-[#52615B] hover:text-[#172B27]"
                          >
                            {expanded ? (
                              <ChevronUp className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-3 space-y-2 border-t border-[#E7EDE9] pt-3 text-xs">
                          {req.clause_reference && (
                            <p className="text-[#52615B]">
                              <span className="font-semibold text-[#172B27]">
                                Clause Reference:
                              </span>{" "}
                              {req.clause_reference}
                            </p>
                          )}
                          <div>
                            <p className="font-semibold text-[#172B27]">
                              Supporting Source Excerpt (Page {req.page_number}):
                            </p>
                            <blockquote className="mt-1 rounded-[8px] border-l-2 border-[#28745C] bg-white px-3 py-2 text-[#172B27] italic">
                              &ldquo;{req.source_excerpt}&rdquo;
                            </blockquote>
                          </div>
                          {req.needs_human_review && req.human_review_reason && (
                            <p className="rounded-[8px] bg-[#FFF4E5] px-3 py-2 text-[#7A4F01]">
                              <span className="font-semibold">Review Note:</span>{" "}
                              {req.human_review_reason}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {/* 7. Risk & Ambiguity Alerts */}
          <Card>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#B45309]" aria-hidden="true" />
              <h3 className="text-base font-semibold text-[#172B27]">
                3. Risk &amp; Ambiguity Alerts ({analysis.risks.length})
              </h3>
            </div>

            {analysis.risks.length === 0 ? (
              <p className="mt-3 rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/60 py-6 text-center text-xs text-[#52615B]">
                No major risks or missing-attachment flags detected in the
                extracted text.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {analysis.risks.map((risk) => (
                  <div
                    key={risk.risk_id}
                    className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/45 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#52615B]">
                          {risk.risk_id}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            SEVERITY_BADGE[risk.severity] || SEVERITY_BADGE.Medium
                          }`}
                        >
                          {risk.severity} Severity
                        </span>
                        <h4 className="text-sm font-semibold text-[#172B27]">
                          {risk.title}
                        </h4>
                      </div>

                      {risk.page_number && (
                        <button
                          type="button"
                          onClick={() => onJumpToPage(risk.page_number!)}
                          className="cg-transition inline-flex items-center gap-1 rounded-[8px] border border-[#E7EDE9] bg-white px-2.5 py-1 text-xs font-medium text-[#173F36] hover:bg-[#E8F3EC]/60"
                        >
                          <span>Page {risk.page_number}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-[#52615B]">
                      {risk.explanation}
                    </p>
                    <p className="mt-2 rounded-[8px] bg-white px-3 py-2 text-xs text-[#172B27]">
                      <span className="font-semibold">Suggested Verification:</span>{" "}
                      {risk.suggested_action}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 4. Evidence Vault Requirement Matching */}
          <RequirementMatchingSection
            matching={matching}
            loading={loadingMatching}
            running={runningMatching}
            error={matchingError}
            onRunMatching={onRunMatching}
          />
        </>
      )}
    </div>
  );
}

