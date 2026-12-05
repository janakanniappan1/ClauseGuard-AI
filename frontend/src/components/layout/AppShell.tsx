"use client";

import React, { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ClauseGuardLogo } from "@/components/brand/ClauseGuardLogo";
import { Sidebar } from "@/components/layout/Sidebar";

interface AppShellProps {
  username: string;
  children: React.ReactNode;
}

export function AppShell({ username, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!mobileOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  return (
    <div className="flex min-h-screen bg-[#F7F8F7] text-[#172B27]">
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
        <Sidebar username={username} />
      </div>

      {/* Smooth mobile slide-over drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={
                shouldReduceMotion ? { duration: 0 } : { duration: 0.2 }
              }
              className="fixed inset-0 bg-[#172B27]/30 backdrop-blur-[1px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={shouldReduceMotion ? false : { x: -248 }}
              animate={{ x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { x: -248 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 360, damping: 34 }
              }
              className="relative z-10 h-full"
            >
              <Sidebar
                username={username}
                onNavigate={() => setMobileOpen(false)}
                showCloseButton
                onClose={() => setMobileOpen(false)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E7EDE9] bg-white/95 px-4 py-3 backdrop-blur-xs lg:hidden">
          <ClauseGuardLogo />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="cg-transition inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E7EDE9] bg-white text-[#172B27] hover:bg-[#F7F8F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            <Menu className="h-5 w-5" aria-hidden={true} />
          </button>
        </header>

        {/* Main content container */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 sm:px-6 lg:px-7">
          {children}
        </main>
      </div>
    </div>
  );
}
