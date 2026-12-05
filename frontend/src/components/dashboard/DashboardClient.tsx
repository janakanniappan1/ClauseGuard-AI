"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { TopUtilityBar } from "@/components/dashboard/TopUtilityBar";
import { CourthouseIllustration } from "@/components/dashboard/CourthouseIllustration";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { RecentTendersCard } from "@/components/dashboard/RecentTendersCard";
import { EvidenceVerificationCard } from "@/components/dashboard/EvidenceVerificationCard";
import { QuickActionsCard } from "@/components/dashboard/QuickActionsCard";
import { AiAssistantPanel } from "@/components/dashboard/AiAssistantPanel";
import {
  fetchTenders,
  retryTenderProcessing,
  TenderCounts,
  TenderRecord,
} from "@/lib/tenders-api";

interface DashboardClientProps {
  username: string;
}

export function DashboardClient({ username }: DashboardClientProps) {
  const shouldReduceMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState("");
  const [aiPanelOpen, setAiPanelOpen] = useState(true);

  const [tenders, setTenders] = useState<TenderRecord[]>([]);
  const [counts, setCounts] = useState<TenderCounts | undefined>(undefined);
  const [loadingTenders, setLoadingTenders] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  async function loadTenders() {
    setLoadingTenders(true);
    try {
      const data = await fetchTenders();
      setTenders(data.tenders);
      setCounts(data.counts);
    } catch {
      // Keep empty state gracefully if backend is offline
    } finally {
      setLoadingTenders(false);
    }
  }

  useEffect(() => {
    void loadTenders();
  }, []);

  async function handleRetry(tenderId: string) {
    setRetryingId(tenderId);
    try {
      await retryTenderProcessing(tenderId);
      await loadTenders();
    } finally {
      setRetryingId(null);
    }
  }

  const filteredTenders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tenders;
    return tenders.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.original_filename.toLowerCase().includes(q)
    );
  }, [tenders, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Top utility bar */}
      <TopUtilityBar
        username={username}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        aiPanelOpen={aiPanelOpen}
        onOpenAiPanel={() => setAiPanelOpen(true)}
      />

      {/* Center workspace + Right AI Assistant 2-column split (3rd column alongside Sidebar) */}
      <div className="flex flex-col items-start gap-5 xl:flex-row">
        {/* Center Workspace */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Open, borderless atmospheric sage-green Hero */}
          <motion.section
            aria-label="Workspace welcome"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
            }
            className="relative overflow-hidden rounded-[20px] px-2 py-4 sm:px-3 sm:py-5"
            style={{
              background:
                "linear-gradient(115deg, rgba(247,248,247,0.6) 0%, rgba(232,243,236,0.45) 55%, rgba(215,234,224,0.65) 100%)",
            }}
          >
            {/* Right-aligned classical building illustration */}
            <div className="pointer-events-none absolute -right-4 bottom-0 hidden h-[210px] w-[340px] opacity-90 sm:block md:right-0">
              <CourthouseIllustration />
            </div>

            <div className="relative z-10 max-w-xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36] shadow-2xs">
                <span>Welcome back, {username}!</span>
                <span aria-hidden="true">👋</span>
              </span>

              <h1 className="text-3xl font-semibold tracking-tight text-[#172B27] sm:text-[38px] sm:leading-[1.12]">
                Tender management,
                <br />
                <span className="text-[#28745C]">made effortless.</span>
              </h1>

              <p className="max-w-lg text-sm leading-relaxed text-[#52615B] sm:text-[15px]">
                Understand requirements. Verify evidence. Prepare with
                confidence.
              </p>
            </div>
          </motion.section>

          {/* Four compact horizontal KPI cards */}
          <KpiStrip counts={counts} />

          {/* Asymmetric middle section: ~60% Recent Tenders + ~40% Evidence Verification */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <RecentTendersCard
                tenders={filteredTenders}
                loading={loadingTenders}
                retryingId={retryingId}
                onRetry={handleRetry}
              />
            </div>
            <div className="lg:col-span-5">
              <EvidenceVerificationCard />
            </div>
          </div>

          {/* Bottom Quick Actions */}
          <QuickActionsCard onAskAssistant={() => setAiPanelOpen(true)} />
        </div>

        {/* Right AI Assistant panel (~300px on desktop) */}
        <AiAssistantPanel
          open={aiPanelOpen}
          onClose={() => setAiPanelOpen(false)}
        />
      </div>
    </div>
  );
}
