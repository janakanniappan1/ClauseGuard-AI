"use client";

import React, { useState } from "react";
import { X, Paperclip, ChevronRight, Info } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

interface AiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
}

const PROMPT_CHIPS = [
  "What are the key requirements?",
  "Do we have the required certificate?",
  "Show missing evidence",
];

export function AiAssistantPanel({ open, onClose }: AiAssistantPanelProps) {
  const shouldReduceMotion = useReducedMotion();
  const [inputValue, setInputValue] = useState("");
  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);

  function handleChipClick(prompt: string) {
    setInputValue(prompt);
    setPhaseNotice(
      "AI Assistant is scheduled for Phase 2 (Gemini backend integration). No automated responses are generated in Phase 1."
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inputValue.trim()) return;
    setPhaseNotice(
      "AI Assistant is scheduled for Phase 2 (Gemini backend integration). Your query was not sent."
    );
  }

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.aside
          aria-label="AI Assistant panel"
          initial={shouldReduceMotion ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: 0.25, ease: [0.22, 1, 0.36, 1] }
          }
          className="flex w-full shrink-0 flex-col rounded-[16px] border border-[#E7EDE9] bg-white shadow-[0_2px_10px_rgba(23,43,39,0.05)] xl:w-[300px]"
        >
          {/* Panel header */}
          <div className="flex items-start justify-between border-b border-[#E7EDE9] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#172B27]">
                AI Assistant
              </h2>
              <p className="mt-0.5 text-xs text-[#52615B]">
                Your intelligent tender companion
              </p>
            </div>
            <motion.button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant panel"
              whileHover={shouldReduceMotion ? undefined : { scale: 1.08 }}
              whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
              className="cg-transition rounded-[8px] p-1 text-[#52615B] hover:bg-[#F7F8F7] hover:text-[#172B27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </motion.button>
          </div>

          {/* Chat body */}
          <div className="flex flex-1 flex-col gap-4 p-4">
            {/* Welcome message bubble */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 0.35, delay: 0.2, ease: [0.22, 1, 0.36, 1] }
              }
              className="flex items-start gap-2.5"
            >
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#173F36] text-white"
                aria-hidden="true"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M12 2.5L4.5 5.75V11.5C4.5 16.45 7.7 20.95 12 22.25C16.3 20.95 19.5 16.45 19.5 11.5V5.75L12 2.5Z"
                    stroke="currentColor"
                    strokeWidth="2"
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
              <div className="rounded-[14px] rounded-tl-[4px] bg-[#F7F8F7] px-3.5 py-3 text-xs leading-relaxed text-[#172B27]">
                Hello! 👋 I&apos;m here to help you analyze this tender, find
                missing evidence and answer your questions.
              </div>
            </motion.div>

            {/* Try asking section */}
            <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/50 p-3.5">
              <p className="mb-2.5 text-xs font-medium text-[#52615B]">
                Try asking:
              </p>
              <div className="flex flex-col gap-2">
                {PROMPT_CHIPS.map((prompt) => (
                  <motion.button
                    key={prompt}
                    type="button"
                    onClick={() => handleChipClick(prompt)}
                    whileHover={shouldReduceMotion ? undefined : { x: 2 }}
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
                    className="cg-transition rounded-[10px] border border-[#E7EDE9] bg-white px-3 py-2 text-left text-xs font-medium text-[#172B27] hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
                  >
                    {prompt}
                  </motion.button>
                ))}
              </div>
            </div>

            {phaseNotice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-[10px] border border-[#E7EDE9] bg-[#E8F3EC]/70 px-3 py-2.5 text-[11px] leading-relaxed text-[#173F36]"
              >
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#28745C]" aria-hidden="true" />
                <span>{phaseNotice}</span>
              </div>
            )}
          </div>

          {/* Bottom input bar */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-[#E7EDE9] p-3.5"
          >
            <div className="flex flex-col gap-2 rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/65 p-2.5 focus-within:border-[#28745C] focus-within:bg-white">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask anything about this tender..."
                aria-label="Ask anything about this tender"
                className="w-full bg-transparent text-xs text-[#172B27] placeholder:text-[#52615B]/75 focus:outline-none"
              />
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setPhaseNotice(
                      "Document attachment will be enabled with Evidence Vault in Phase 2."
                    )
                  }
                  aria-label="Attach tender document"
                  className="cg-transition rounded-[8px] p-1.5 text-[#52615B] hover:bg-[#E8F3EC]/60 hover:text-[#173F36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
                >
                  <Paperclip className="h-4 w-4" aria-hidden="true" />
                </button>
                <motion.button
                  type="submit"
                  aria-label="Send message"
                  whileHover={shouldReduceMotion ? undefined : { scale: 1.05 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                  className="cg-transition flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#173F36] text-white hover:bg-[#28745C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </div>
            </div>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

