"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FolderLock,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import type {
  MatchStatus,
  RequirementMatchingRecord,
} from "@/lib/phase4-api";

interface RequirementMatchingSectionProps {
  matching: RequirementMatchingRecord | null;
  loading: boolean;
  running: boolean;
  error: string | null;
  onRunMatching: () => void;
}

const MATCH_BADGE: Record<MatchStatus, string> = {
  MATCHED: "bg-[#E8F3EC] text-[#173F36]",
  MISSING: "bg-[#FDECEC] text-[#8F1D1D]",
  UNCLEAR: "bg-[#FFF4E5] text-[#92400E]",
  NEEDS_HUMAN_REVIEW: "bg-[#FFF4E5] text-[#92400E]",
  NOT_VERIFIABLE: "bg-[#F7F8F7] text-[#52615B]",
};

export function RequirementMatchingSection({
  matching,
  loading,
  running,
  error,
  onRunMatching,
}: RequirementMatchingSectionProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  function toggle(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const s = matching?.summary || {
    total: 0,
    matched: 0,
    missing: 0,
    unclear: 0,
    needs_human_review: 0,
    not_verifiable: 0,
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#172B27]">
            4. Evidence Vault Matching
          </h3>
          <p className="mt-0.5 text-xs text-[#52615B]">
            Evaluates tender requirements strictly against verified Evidence
            Vault documents. User-entered profile fields alone never mark a
            requirement matched.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/evidence-vault"
            className="cg-transition inline-flex items-center gap-1.5 rounded-[12px] border border-[#E7EDE9] bg-white px-3.5 py-2 text-xs font-medium text-[#173F36] hover:bg-[#E8F3EC]/50"
          >
            <FolderLock className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
            <span>Open Evidence Vault</span>
          </Link>

          <button
            type="button"
            onClick={onRunMatching}
            disabled={running}
            className="cg-transition inline-flex items-center gap-2 rounded-[12px] bg-[#173F36] px-4 py-2 text-xs font-medium text-white hover:bg-[#28745C] disabled:opacity-60"
          >
            {running ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Matching Evidence...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {matching ? "Re-run Evidence Matching" : "Match with Evidence Vault"}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[10px] bg-[#FDECEC] px-3.5 py-3 text-xs text-[#7A1F1F]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Counts */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Evaluated", value: s.total },
          { label: "Matched", value: s.matched },
          { label: "Missing", value: s.missing },
          { label: "Unclear", value: s.unclear },
          { label: "Needs Review", value: s.needs_human_review },
          { label: "Not Verifiable", value: s.not_verifiable },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/65 p-3"
          >
            <p className="text-[11px] text-[#52615B]">{stat.label}</p>
            <p className="mt-0.5 text-lg font-semibold text-[#172B27]">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {loading && !matching ? (
        <p className="py-8 text-center text-xs text-[#52615B]">
          Loading matching results...
        </p>
      ) : !matching || matching.matches.length === 0 ? (
        <div className="mt-4 rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/60 p-6 text-center text-xs text-[#52615B]">
          Click &ldquo;Match with Evidence Vault&rdquo; to evaluate each
          requirement against your uploaded supporting PDFs.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {matching.matches.map((m) => {
            const isOpen = Boolean(expanded[m.requirement_id]);
            return (
              <div
                key={m.requirement_id}
                className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/45 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#E8F3EC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#173F36]">
                        {m.requirement_id}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          MATCH_BADGE[m.match_status]
                        }`}
                      >
                        {m.match_status}
                      </span>
                      <span className="text-[11px] text-[#52615B]">
                        {m.confidence} confidence
                      </span>
                    </div>
                    <h4 className="mt-2 text-sm font-semibold text-[#172B27]">
                      {m.requirement_title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#52615B]">
                      {m.explanation}
                    </p>
                    {m.evidence_document_names.length > 0 && (
                      <p className="mt-1.5 text-[11px] font-medium text-[#173F36]">
                        Sources: {m.evidence_document_names.join(", ")}
                        {m.evidence_page_numbers.length > 0
                          ? ` (Pages: ${m.evidence_page_numbers.join(", ")})`
                          : ""}
                      </p>
                    )}
                  </div>

                  {m.supporting_excerpts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggle(m.requirement_id)}
                      className="rounded-[8px] border border-[#E7EDE9] bg-white p-1.5 text-[#52615B] hover:text-[#172B27]"
                      aria-expanded={isOpen}
                      aria-label={`Toggle excerpts for ${m.requirement_title}`}
                    >
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>

                {isOpen && m.supporting_excerpts.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-[#E7EDE9] pt-3 text-xs">
                    {m.supporting_excerpts.map((ex, idx) => (
                      <blockquote
                        key={idx}
                        className="rounded-[8px] border-l-2 border-[#28745C] bg-white px-3 py-2 text-[#172B27] italic"
                      >
                        &ldquo;{ex}&rdquo;
                      </blockquote>
                    ))}
                  </div>
                )}

                {m.human_review_reason && (
                  <p className="mt-2 rounded-[8px] bg-[#FFF4E5] px-3 py-2 text-[11px] text-[#7A4F01]">
                    <span className="font-semibold">Human Review Note:</span>{" "}
                    {m.human_review_reason}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

