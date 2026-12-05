import React from "react";
import type { TenderStatus } from "@/lib/tenders-api";

const STATUS_STYLES: Record<
  TenderStatus,
  { bg: string; text: string; dot: string }
> = {
  Uploaded: {
    bg: "bg-[#F7F8F7]",
    text: "text-[#52615B]",
    dot: "bg-[#52615B]",
  },
  Processing: {
    bg: "bg-[#FFF4E5]",
    text: "text-[#92400E]",
    dot: "bg-[#D97706]",
  },
  Completed: {
    bg: "bg-[#E8F3EC]",
    text: "text-[#173F36]",
    dot: "bg-[#28745C]",
  },
  Failed: {
    bg: "bg-[#FDECEC]",
    text: "text-[#8F1D1D]",
    dot: "bg-[#DC2626]",
  },
};

export function TenderStatusBadge({ status }: { status: TenderStatus }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.Uploaded;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${style.bg} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

