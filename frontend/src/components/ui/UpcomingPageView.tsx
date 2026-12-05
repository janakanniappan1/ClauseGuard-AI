import React from "react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

interface UpcomingCapability {
  title: string;
  description: string;
}

interface UpcomingPageViewProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  capabilities: UpcomingCapability[];
  actionLabel?: string;
  actionHref?: string;
}

export function UpcomingPageView({
  title,
  subtitle,
  icon,
  emptyTitle,
  emptyDescription,
  capabilities,
  actionLabel,
  actionHref,
}: UpcomingPageViewProps) {
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-1">
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
          Phase 1 Workspace
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
          {title}
        </h1>
        <p className="text-sm text-[#52615B] sm:text-[15px]">{subtitle}</p>
      </header>

      <Card>
        <EmptyState
          icon={icon}
          badgeText="Coming in next phase"
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={actionLabel}
          actionHref={actionHref}
        />
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-[#172B27]">
          Planned capabilities
        </h2>
        <p className="mt-1 text-sm text-[#52615B]">
          This module is scaffolded and ready for backend and AI integration in
          subsequent phases.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map((cap) => (
            <div
              key={cap.title}
              className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7] p-4"
            >
              <h3 className="text-sm font-semibold text-[#172B27]">
                {cap.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#52615B]">
                {cap.description}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

