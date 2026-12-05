import React from "react";

interface ClauseGuardLogoProps {
  compact?: boolean;
}

export function ClauseGuardLogo({ compact = false }: ClauseGuardLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#173F36] text-white shadow-xs"
        aria-hidden="true"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 2.5L4.5 5.75V11.5C4.5 16.45 7.7 20.95 12 22.25C16.3 20.95 19.5 16.45 19.5 11.5V5.75L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 12.1L11 14.3L15.4 9.7"
            stroke="#8ED3B4"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-[16px] font-semibold tracking-tight text-[#172B27]">
            ClauseGuard{" "}
            <span className="font-medium text-[#28745C]">AI</span>
          </span>
          <span className="mt-0.5 text-[11px] font-medium text-[#52615B]">
            Evidence Intelligence
          </span>
        </div>
      )}
    </div>
  );
}

