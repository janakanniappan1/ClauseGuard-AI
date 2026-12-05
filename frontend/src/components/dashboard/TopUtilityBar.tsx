"use client";

import React, { useState } from "react";
import { Bell, Search, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

interface TopUtilityBarProps {
  username: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  aiPanelOpen: boolean;
  onOpenAiPanel: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function TopUtilityBar({
  username,
  searchQuery,
  onSearchChange,
  aiPanelOpen,
  onOpenAiPanel,
}: TopUtilityBarProps) {
  const shouldReduceMotion = useReducedMotion();
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* Search bar */}
      <div className="relative w-full max-w-[360px] flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52615B]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search tenders, clauses..."
          aria-label="Search tenders and clauses"
          className="cg-transition w-full rounded-full border border-[#E7EDE9] bg-white py-2 pr-4 pl-10 text-sm text-[#172B27] shadow-[0_1px_2px_rgba(23,43,39,0.03)] placeholder:text-[#52615B]/75 focus:border-[#28745C] focus:ring-2 focus:ring-[#28745C]/15 focus:outline-none"
        />
      </div>

      {/* Right utility controls */}
      <div className="flex items-center gap-2.5">
        {!aiPanelOpen && (
          <motion.button
            type="button"
            onClick={onOpenAiPanel}
            whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
            className="cg-transition inline-flex items-center gap-1.5 rounded-full border border-[#E7EDE9] bg-white px-3.5 py-2 text-xs font-medium text-[#173F36] shadow-2xs hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
            <span>AI Assistant</span>
          </motion.button>
        )}

        {/* Notification bell */}
        <div className="relative">
          <motion.button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            whileHover={shouldReduceMotion ? undefined : { scale: 1.04 }}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
            className="cg-transition relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E7EDE9] bg-white text-[#172B27] shadow-2xs hover:bg-[#F7F8F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            <Bell className="h-4 w-4 text-[#52615B]" aria-hidden="true" />
          </motion.button>

          {notifOpen && (
            <div
              role="status"
              className="absolute right-0 z-30 mt-2 w-64 rounded-[14px] border border-[#E7EDE9] bg-white p-3.5 shadow-lg"
            >
              <p className="text-xs font-semibold text-[#172B27]">
                Notifications
              </p>
              <p className="mt-1 text-xs text-[#52615B]">
                No notifications yet. Compliance alerts will appear here once
                analyses run.
              </p>
            </div>
          )}
        </div>

        {/* Circular workspace avatar */}
        <div
          title={username}
          aria-label={`Workspace user ${username}`}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#28745C] text-xs font-semibold text-white shadow-2xs select-none"
        >
          {getInitials(username)}
        </div>
      </div>
    </div>
  );
}

