import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  badgeText?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  badgeText,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/60 px-6 py-10 text-center">
      <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#E8F3EC] text-[#173F36]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      {badgeText && (
        <span className="mb-2 inline-flex items-center rounded-full bg-[#E8F3EC] px-2.5 py-0.5 text-xs font-medium text-[#173F36]">
          {badgeText}
        </span>
      )}
      <h3 className="text-[15px] font-semibold text-[#172B27]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#52615B]">
        {description}
      </p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="cg-transition mt-5 inline-flex items-center justify-center rounded-[12px] border border-[#E7EDE9] bg-white px-4 py-2 text-sm font-medium text-[#173F36] shadow-2xs hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

