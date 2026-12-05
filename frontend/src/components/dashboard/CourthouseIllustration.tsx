"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";

export function CourthouseIllustration() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      aria-hidden="true"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={
        shouldReduceMotion
          ? { opacity: 1 }
          : {
              opacity: 1,
              y: [0, -5, 0],
            }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : {
              opacity: { duration: 0.6, ease: "easeOut" },
              y: {
                duration: 6,
                repeat: Infinity,
                ease: "easeInOut",
              },
            }
      }
      className="pointer-events-none select-none"
    >
      <svg
        viewBox="0 0 360 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="cg-sky-wash" x1="0" y1="0" x2="360" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E8F3EC" stopOpacity="0" />
            <stop offset="55%" stopColor="#D7EAE0" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#C4DFD1" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="cg-stone" x1="180" y1="30" x2="180" y2="195" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DCE8E2" />
            <stop offset="100%" stopColor="#B8CEC3" />
          </linearGradient>
          <linearGradient id="cg-shadow" x1="180" y1="70" x2="180" y2="190" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DA392" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#5B8573" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Soft atmospheric sage hills */}
        <path
          d="M20 198C75 162 130 174 190 154C250 134 300 120 358 136V220H0L20 198Z"
          fill="url(#cg-sky-wash)"
        />
        <ellipse cx="295" cy="176" rx="46" ry="26" fill="#B7D2C5" fillOpacity="0.45" />
        <ellipse cx="82" cy="184" rx="34" ry="18" fill="#C4DBD0" fillOpacity="0.4" />

        {/* Left & Right Wing Walls */}
        <rect x="66" y="104" width="46" height="82" rx="1" fill="#E3ECE7" stroke="#8FAD9F" strokeWidth="1.2" />
        <rect x="248" y="104" width="46" height="82" rx="1" fill="#D5E3DC" stroke="#8FAD9F" strokeWidth="1.2" />

        {/* Wing Windows */}
        {[116, 144].map((y) => (
          <g key={y}>
            <rect x="76" y={y} width="10" height="16" rx="1" fill="#89A89A" fillOpacity="0.45" />
            <rect x="93" y={y} width="10" height="16" rx="1" fill="#89A89A" fillOpacity="0.45" />
            <rect x="257" y={y} width="10" height="16" rx="1" fill="#7D9D8E" fillOpacity="0.45" />
            <rect x="274" y={y} width="10" height="16" rx="1" fill="#7D9D8E" fillOpacity="0.45" />
          </g>
        ))}

        {/* Central Portico Backdrop */}
        <rect x="112" y="88" width="136" height="98" fill="url(#cg-shadow)" />

        {/* Triangular Classical Pediment */}
        <path
          d="M100 84L180 42L260 84H100Z"
          fill="#EBF2EE"
          stroke="#7E9E90"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M116 80L180 48L244 80H116Z"
          fill="#D4E3DB"
          stroke="#8FAD9F"
          strokeWidth="1"
        />
        {/* Pediment emblem */}
        <circle cx="180" cy="68" r="5" fill="#8BA99B" fillOpacity="0.55" />

        {/* Entablature / Architrave */}
        <rect x="106" y="84" width="148" height="11" rx="1" fill="url(#cg-stone)" stroke="#7E9E90" strokeWidth="1.2" />

        {/* Six Fluted Classical Columns */}
        {[118, 141, 164, 187, 210, 233].map((x) => (
          <g key={x}>
            <rect x={x - 1} y="95" width="11" height="4" rx="0.5" fill="#C7D9D0" stroke="#7E9E90" strokeWidth="0.9" />
            <rect x={x} y="99" width="9" height="82" fill="#EEF4F0" stroke="#85A496" strokeWidth="1" />
            <line x1={x + 3} y1="101" x2={x + 3} y2="179" stroke="#A6BFB3" strokeWidth="0.7" />
            <line x1={x + 6} y1="101" x2={x + 6} y2="179" stroke="#A6BFB3" strokeWidth="0.7" />
            <rect x={x - 1} y="181" width="11" height="4" rx="0.5" fill="#C7D9D0" stroke="#7E9E90" strokeWidth="0.9" />
          </g>
        ))}

        {/* Central Entrance Arch */}
        <path
          d="M170 185V152C170 146.477 174.477 142 180 142C185.523 142 190 146.477 190 152V185H170Z"
          fill="#5B8070"
          fillOpacity="0.4"
        />

        {/* Three-Tiered Stone Steps */}
        <rect x="96" y="185" width="168" height="5" rx="1" fill="#DCE8E2" stroke="#85A496" strokeWidth="1" />
        <rect x="86" y="190" width="188" height="5" rx="1" fill="#D1E0D8" stroke="#85A496" strokeWidth="1" />
        <rect x="76" y="195" width="208" height="6" rx="1" fill="#C5D8CE" stroke="#85A496" strokeWidth="1" />

        {/* Subtle Foreground Foliage */}
        <circle cx="62" cy="182" r="14" fill="#9BBAA9" fillOpacity="0.5" />
        <circle cx="76" cy="187" r="10" fill="#88AB99" fillOpacity="0.5" />
        <circle cx="298" cy="182" r="15" fill="#9BBAA9" fillOpacity="0.5" />
        <circle cx="283" cy="188" r="11" fill="#88AB99" fillOpacity="0.5" />
      </svg>
    </motion.div>
  );
}

