"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileSearch,
  FolderLock,
  FileBarChart2,
  Sparkles,
  Building2,
  Settings,
  LogOut,
  Loader2,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { ClauseGuardLogo } from "@/components/brand/ClauseGuardLogo";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Tender Analysis", href: "/tender-analysis", icon: FileSearch },
  { label: "Evidence Vault", href: "/evidence-vault", icon: FolderLock },
  { label: "Reports", href: "/reports", icon: FileBarChart2 },
  { label: "AI Assistant", href: "/ai-assistant", icon: Sparkles },
  { label: "Company Profile", href: "/company-profile", icon: Building2 },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface SidebarProps {
  username: string;
  onNavigate?: () => void;
  showCloseButton?: boolean;
  onClose?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function Sidebar({
  username,
  onNavigate,
  showCloseButton = false,
  onClose,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <aside
      aria-label="Primary navigation"
      className="flex h-full w-[248px] flex-col border-r border-[#E7EDE9] bg-white"
    >
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-[#E7EDE9] px-5 py-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
        >
          <ClauseGuardLogo />
        </Link>
        {showCloseButton && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="cg-transition rounded-[10px] p-1.5 text-[#52615B] hover:bg-[#F7F8F7] hover:text-[#172B27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden={true} />
          </button>
        )}
      </div>

      {/* Navigation links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={`cg-transition relative flex items-center gap-3 rounded-[12px] px-3.5 py-2.5 text-[14px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C] ${
                isActive
                  ? "text-[#173F36]"
                  : "text-[#52615B] hover:bg-[#F7F8F7] hover:text-[#172B27]"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 380, damping: 32 }
                  }
                  className="absolute inset-0 rounded-[12px] bg-[#E8F3EC]"
                  aria-hidden="true"
                />
              )}
              {isActive && (
                <span
                  className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-[#28745C]"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`relative z-10 h-[18px] w-[18px] shrink-0 ${
                  isActive ? "text-[#28745C]" : "text-[#52615B]"
                }`}
                aria-hidden={true}
              />
              <span className="relative z-10 truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Workspace identity & logout */}
      <div className="border-t border-[#E7EDE9] p-3">
        <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#173F36] text-xs font-semibold text-white"
              aria-hidden="true"
            >
              {getInitials(username)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#172B27]">
                {username}
              </p>
              <p className="truncate text-xs text-[#52615B]">
                Demo Workspace
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="cg-transition mt-3 flex w-full items-center justify-center gap-2 rounded-[10px] border border-[#E7EDE9] bg-white px-3 py-2 text-xs font-medium text-[#172B27] hover:border-[#28745C]/30 hover:bg-[#E8F3EC]/50 hover:text-[#173F36] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
          >
            {loggingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden={true} />
            ) : (
              <LogOut className="h-3.5 w-3.5" aria-hidden={true} />
            )}
            <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

