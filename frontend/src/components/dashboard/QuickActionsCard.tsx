"use client";

import React from "react";
import Link from "next/link";
import { Upload, Search, MessageSquare, BarChart3 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

interface QuickAction {
  title: string;
  subtitle: string;
  href: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  onClick?: () => void;
}

interface QuickActionsCardProps {
  onAskAssistant?: () => void;
}

export function QuickActionsCard({ onAskAssistant }: QuickActionsCardProps) {
  const shouldReduceMotion = useReducedMotion();

  const actions: QuickAction[] = [
    {
      title: "Upload Tender",
      subtitle: "(PDF, DOCX)",
      href: "/tender-analysis",
      icon: Upload,
    },
    {
      title: "Analyze with AI",
      subtitle: "Instantly",
      href: "/tender-analysis",
      icon: Search,
    },
    {
      title: "Ask Assistant",
      subtitle: "Get answers",
      href: "/ai-assistant",
      icon: MessageSquare,
      onClick: onAskAssistant,
    },
    {
      title: "View Reports",
      subtitle: "Insights & Export",
      href: "/reports",
      icon: BarChart3,
    },
  ];

  return (
    <motion.section
      aria-label="Quick Actions"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: 0.4, delay: 0.35, ease: [0.22, 1, 0.36, 1] }
      }
      className="rounded-[16px] border border-[#E7EDE9] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,39,0.04)]"
    >
      <h2 className="mb-3.5 text-[15px] font-semibold text-[#172B27]">
        Quick Actions
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {actions.map((action) => {
          const Icon = action.icon;
          const content = (
            <motion.div
              whileHover={
                shouldReduceMotion
                  ? undefined
                  : { y: -2, borderColor: "rgba(40, 116, 92, 0.35)" }
              }
              whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
              className="cg-transition flex h-full flex-col items-center justify-center rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/50 px-3 py-4 text-center hover:bg-[#E8F3EC]/45"
            >
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-[8px] text-[#172B27]">
                <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
              </div>
              <span className="text-xs font-semibold text-[#172B27]">
                {action.title}
              </span>
              <span className="mt-0.5 text-[11px] text-[#52615B]">
                {action.subtitle}
              </span>
            </motion.div>
          );

          if (action.onClick) {
            return (
              <button
                key={action.title}
                type="button"
                onClick={action.onClick}
                className="h-full w-full rounded-[12px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={action.title}
              href={action.href}
              className="h-full rounded-[12px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
            >
              {content}
            </Link>
          );
        })}
      </div>
    </motion.section>
  );
}

