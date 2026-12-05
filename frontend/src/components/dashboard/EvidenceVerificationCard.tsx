"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const RING_RADIUS = 40;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function EvidenceVerificationCard() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.section
      aria-label="Evidence Verification"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: 0.4, delay: 0.3, ease: [0.22, 1, 0.36, 1] }
      }
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              y: -2,
              boxShadow: "0 10px 24px -8px rgba(23, 63, 54, 0.08)",
            }
      }
      className="cg-transition flex h-full flex-col justify-between rounded-[16px] border border-[#E7EDE9] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,39,0.04)]"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-[#172B27]">
          Evidence Verification
        </h2>
      </div>

      <div className="flex flex-1 items-center justify-between gap-4 py-2">
        {/* Animated circular verification ring */}
        <div className="flex flex-col items-center">
          <div className="relative flex h-24 w-24 items-center justify-center">
            <svg
              viewBox="0 0 100 100"
              className="h-24 w-24 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r={RING_RADIUS}
                stroke="#E7EDE9"
                strokeWidth="8"
                fill="none"
              />
              {/* Animated subtle indicator arc (0 verified in Phase 1 empty state) */}
              <motion.circle
                cx="50"
                cy="50"
                r={RING_RADIUS}
                stroke="#28745C"
                strokeOpacity="0.25"
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={RING_CIRCUMFERENCE}
                initial={
                  shouldReduceMotion
                    ? { strokeDashoffset: RING_CIRCUMFERENCE * 0.92 }
                    : { strokeDashoffset: RING_CIRCUMFERENCE }
                }
                animate={{ strokeDashoffset: RING_CIRCUMFERENCE * 0.92 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }
                }
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-semibold tracking-tight text-[#172B27]">
                0/0
              </span>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] leading-tight text-[#52615B]">
            Requirements Matched
          </p>
        </div>

        {/* Status breakdown */}
        <div className="flex-1 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#52615B]">
              <span className="h-2 w-2 rounded-full bg-[#28745C]" />
              Matched
            </span>
            <span className="font-semibold text-[#172B27]">0</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#52615B]">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />
              Needs Review
            </span>
            <span className="font-semibold text-[#172B27]">0</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[#52615B]">
              <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
              Missing
            </span>
            <span className="font-semibold text-[#172B27]">0</span>
          </div>
        </div>
      </div>

      {/* Bottom status pill */}
      <Link
        href="/evidence-vault"
        className="cg-transition mt-3 flex items-center justify-center gap-2 rounded-full bg-[#E8F3EC] px-3.5 py-2 text-xs font-medium text-[#173F36] hover:bg-[#DCECE2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
        <span>Upload evidence to begin verification</span>
      </Link>
    </motion.section>
  );
}

