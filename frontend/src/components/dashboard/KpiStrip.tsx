"use client";

import React from "react";
import { FileText, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { TenderCounts } from "@/lib/tenders-api";

interface KpiItem {
  label: string;
  value: string;
  subtext: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  iconBg: string;
  iconColor: string;
}

interface KpiStripProps {
  counts?: TenderCounts;
}

export function KpiStrip({ counts }: KpiStripProps) {
  const shouldReduceMotion = useReducedMotion();

  const total = counts?.total ?? 0;
  const completed = counts?.completed ?? 0;
  const failed = counts?.failed ?? 0;

  const items: KpiItem[] = [
    {
      label: "Total Tenders",
      value: String(total),
      subtext: total === 0 ? "No tenders yet" : `${total} uploaded`,
      icon: FileText,
      iconBg: "bg-[#E8F3EC]",
      iconColor: "text-[#28745C]",
    },
    {
      label: "Analyzed",
      value: String(completed),
      subtext: completed === 0 ? "Awaiting run" : "Text extracted",
      icon: CheckCircle2,
      iconBg: "bg-[#E8F3EC]",
      iconColor: "text-[#173F36]",
    },
    {
      label: "Action Required",
      value: String(failed),
      subtext: failed === 0 ? "No gaps flagged" : "Needs retry",
      icon: AlertTriangle,
      iconBg: "bg-[#FFF4E5]",
      iconColor: "text-[#B45309]",
    },
    {
      label: "Success Rate",
      value: "—",
      subtext: "Phase 3 AI pending",
      icon: ShieldCheck,
      iconBg: "bg-[#E8F3EC]",
      iconColor: "text-[#28745C]",
    },
  ];

  return (
    <section aria-label="Tender summary metrics">
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.35,
                      delay: 0.08 + idx * 0.06,
                      ease: [0.22, 1, 0.36, 1],
                    }
              }
              whileHover={
                shouldReduceMotion
                  ? undefined
                  : {
                      y: -2,
                      boxShadow: "0 8px 20px -6px rgba(23, 63, 54, 0.1)",
                    }
              }
              className="cg-transition flex items-center gap-3.5 rounded-[14px] border border-[#E7EDE9] bg-white p-4 shadow-[0_1px_3px_rgba(23,43,39,0.04)]"
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${item.iconBg} ${item.iconColor}`}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#52615B]">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight text-[#172B27]">
                  {item.value}
                </p>
                <p className="truncate text-[11px] text-[#52615B]">
                  {item.subtext}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
