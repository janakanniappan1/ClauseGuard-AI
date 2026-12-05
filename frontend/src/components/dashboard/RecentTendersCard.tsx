"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, FileSearch, FileText, RefreshCw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { TenderStatusBadge } from "@/components/tenders/TenderStatusBadge";
import { formatBytes, TenderRecord } from "@/lib/tenders-api";

interface RecentTendersCardProps {
  tenders?: TenderRecord[];
  loading?: boolean;
  retryingId?: string | null;
  onRetry?: (tenderId: string) => void;
}

export function RecentTendersCard({
  tenders = [],
  loading = false,
  retryingId = null,
  onRetry,
}: RecentTendersCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const visibleTenders = tenders.slice(0, 3);

  return (
    <motion.section
      aria-label="Recent Tenders"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: 0.4, delay: 0.25, ease: [0.22, 1, 0.36, 1] }
      }
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              y: -2,
              boxShadow: "0 10px 24px -8px rgba(23, 63, 54, 0.08)",
            }
      }
      className="cg-transition flex h-full flex-col rounded-[16px] border border-[#E7EDE9] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,39,0.04)]"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-[#172B27]">
          Recent Tenders
        </h2>
        <Link
          href="/tender-analysis"
          className="cg-transition inline-flex items-center gap-1 text-xs font-medium text-[#28745C] hover:text-[#173F36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading && visibleTenders.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 px-5 py-10 text-xs text-[#52615B]">
          Loading tenders...
        </div>
      ) : visibleTenders.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 px-5 py-7 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#E8F3EC] text-[#173F36]">
            <FileSearch className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-[#172B27]">
            No tender records yet
          </h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#52615B]">
            Upload a GeM, CPPP, or PSU tender document to extract eligibility
            clauses and review readiness status here.
          </p>
          <Link
            href="/tender-analysis"
            className="cg-transition mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-1.5 text-xs font-medium text-[#173F36] shadow-2xs hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            <span>Analyse a Tender</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center space-y-2.5">
          {visibleTenders.map((t) => (
            <div
              key={t.id}
              className="cg-transition flex items-center justify-between gap-3 rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/50 px-3.5 py-3 hover:bg-[#F7F8F7]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#E8F3EC] text-[#173F36]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <Link
                    href="/tender-analysis"
                    className="block truncate text-sm font-semibold text-[#172B27] hover:text-[#28745C]"
                  >
                    {t.title}
                  </Link>
                  <p className="truncate text-[11px] text-[#52615B]">
                    {t.original_filename} · {formatBytes(t.file_size_bytes)}
                    {t.page_count > 0 ? ` · ${t.page_count} pages` : ""}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <TenderStatusBadge status={t.status} />
                {t.status === "Failed" && onRetry && (
                  <button
                    type="button"
                    onClick={() => onRetry(t.id)}
                    disabled={retryingId === t.id}
                    aria-label={`Retry processing ${t.title}`}
                    className="cg-transition rounded-[8px] border border-[#E7EDE9] bg-white p-1.5 text-[#92400E] hover:bg-[#FFF4E5] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        retryingId === t.id ? "animate-spin" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.section>
  );
}
