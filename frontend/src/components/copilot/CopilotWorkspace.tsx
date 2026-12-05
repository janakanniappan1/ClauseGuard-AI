"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  Send,
  Trash2,
  Loader2,
  AlertCircle,
  AlertTriangle,
  FileText,
  ExternalLink,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { fetchTenderDetail, fetchTenders, TenderRecord } from "@/lib/tenders-api";
import { fetchEvidenceDetail } from "@/lib/phase4-api";
import {
  askCopilotQuestion,
  clearCopilotMessages,
  CopilotMessage,
  CopilotSourceReference,
  fetchCopilotMessages,
} from "@/lib/phase5-api";

const SUGGESTED_QUESTIONS = [
  "What documents are mandatory for this tender?",
  "Which requirements are currently missing or unclear?",
  "Does the uploaded evidence prove the required experience?",
  "What should the company prepare before submitting a bid?",
];

export function CopilotWorkspace() {
  const [tenders, setTenders] = useState<TenderRecord[]>([]);
  const [selectedTenderId, setSelectedTenderId] = useState<string>("");
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sourcePreview, setSourcePreview] = useState<{
    title: string;
    pageNumber: number | null;
    text: string;
  } | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const res = await fetchTenders();
        setTenders(res.tenders);
        if (res.tenders.length > 0) {
          setSelectedTenderId(res.tenders[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load tenders.");
      } finally {
        setLoading(false);
      }
    }
    void init();
  }, []);

  useEffect(() => {
    if (!selectedTenderId) return;
    async function loadMessages() {
      setError(null);
      setSourcePreview(null);
      try {
        const msgs = await fetchCopilotMessages(selectedTenderId);
        setMessages(msgs);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load chat.");
      }
    }
    void loadMessages();
  }, [selectedTenderId]);

  async function submitQuestion(text: string) {
    if (!selectedTenderId || !text.trim()) return;
    setAsking(true);
    setError(null);
    try {
      const res = await askCopilotQuestion(selectedTenderId, text.trim());
      setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ask Copilot.");
    } finally {
      setAsking(false);
    }
  }

  async function handleClear() {
    if (!selectedTenderId) return;
    try {
      await clearCopilotMessages(selectedTenderId);
      setMessages([]);
      setConfirmClear(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear chat.");
    }
  }

  async function handleOpenSource(ref: CopilotSourceReference) {
    setLoadingSource(true);
    try {
      if (ref.source_type === "tender") {
        const detail = await fetchTenderDetail(ref.document_id);
        const page = detail.pages.find(
          (p) => p.page_number === (ref.page_number || 1)
        );
        setSourcePreview({
          title: `Tender: ${ref.document_name}`,
          pageNumber: ref.page_number,
          text: page?.extracted_text || "Page text unavailable.",
        });
      } else {
        const detail = await fetchEvidenceDetail(ref.document_id);
        const page = detail.pages.find(
          (p) => p.page_number === (ref.page_number || 1)
        );
        setSourcePreview({
          title: `Evidence: ${ref.document_name}`,
          pageNumber: ref.page_number,
          text: page?.extracted_text || "Page text unavailable.",
        });
      }
    } catch {
      setSourcePreview({
        title: ref.document_name,
        pageNumber: ref.page_number,
        text: "Unable to load source page text.",
      });
    } finally {
      setLoadingSource(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
            <Sparkles className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
            Phase 5 · Grounded AI Copilot
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
            AI Tender Copilot
          </h1>
          <p className="mt-1 text-sm text-[#52615B]">
            Ask questions grounded strictly in your analysed tender, Evidence
            Vault documents, and requirement matching results.
          </p>
        </div>

        {tenders.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="copilot-tender-select"
              className="text-xs font-medium text-[#52615B]"
            >
              Tender:
            </label>
            <select
              id="copilot-tender-select"
              value={selectedTenderId}
              onChange={(e) => setSelectedTenderId(e.target.value)}
              className="rounded-[10px] border border-[#E7EDE9] bg-white px-3 py-2 text-xs font-medium text-[#172B27] focus:border-[#28745C] focus:outline-none"
            >
              {tenders.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] bg-[#FDECEC] px-4 py-3 text-xs text-[#7A1F1F]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Card>
          <div className="flex items-center justify-center py-12 text-xs text-[#52615B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading workspace...
          </div>
        </Card>
      ) : tenders.length === 0 ? (
        <Card>
          <p className="py-10 text-center text-sm text-[#52615B]">
            Upload and analyse a tender first to start using the AI Copilot.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Chat Panel */}
          <Card className="flex flex-col lg:col-span-7">
            <div className="mb-4 flex items-center justify-between border-b border-[#E7EDE9] pb-3">
              <h2 className="text-sm font-semibold text-[#172B27]">
                Tender Conversation
              </h2>
              {messages.length > 0 &&
                (confirmClear ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClear}
                      className="rounded-[8px] bg-[#DC2626] px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-[8px] border border-[#E7EDE9] bg-white px-2 py-1 text-xs text-[#52615B]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs text-[#52615B] hover:bg-[#FDECEC] hover:text-[#8F1D1D]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear Chat</span>
                  </button>
                ))}
            </div>

            {/* Messages */}
            <div className="mb-4 max-h-[420px] min-h-[260px] flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-6 text-center">
                  <Sparkles className="mx-auto mb-2 h-5 w-5 text-[#28745C]" />
                  <p className="text-xs font-semibold text-[#172B27]">
                    Ask anything grounded in this tender
                  </p>
                  <p className="mt-1 text-xs text-[#52615B]">
                    Try one of the suggested prompts below to inspect mandatory
                    documents, missing evidence, or risks.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[12px] p-3.5 text-xs ${
                      m.role === "user"
                        ? "ml-8 bg-[#173F36] text-white"
                        : "mr-4 border border-[#E7EDE9] bg-[#F7F8F7]/65 text-[#172B27]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {m.content}
                    </p>

                    {m.role === "assistant" && (
                      <div className="mt-2.5 space-y-2 border-t border-[#E7EDE9] pt-2">
                        {m.source_references.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {m.source_references.map((ref, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleOpenSource(ref)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#28745C]/30 bg-[#E8F3EC] px-2.5 py-0.5 text-[11px] font-medium text-[#173F36] hover:bg-[#DCECE2]"
                              >
                                <FileText className="h-3 w-3" />
                                <span>
                                  {ref.source_type === "tender"
                                    ? "Tender"
                                    : ref.document_name}
                                  {ref.page_number
                                    ? ` · p. ${ref.page_number}`
                                    : ""}
                                  {ref.clause_reference
                                    ? ` (${ref.clause_reference})`
                                    : ""}
                                </span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </button>
                            ))}
                          </div>
                        )}

                        {m.needs_human_review && (
                          <p className="flex items-center gap-1.5 rounded-[8px] bg-[#FFF4E5] px-2.5 py-1.5 text-[11px] text-[#7A4F01]">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {m.human_review_reason ||
                                "Human verification recommended."}
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Suggested chips */}
            <div className="mb-3 flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={asking}
                  onClick={() => submitQuestion(q)}
                  className="rounded-full border border-[#E7EDE9] bg-[#F7F8F7] px-3 py-1 text-[11px] font-medium text-[#173F36] hover:bg-[#E8F3EC]/70 disabled:opacity-60"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQuestion(question);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={asking}
                placeholder="Ask about mandatory clauses, missing evidence, or risks..."
                className="flex-1 rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#173F36] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#28745C] disabled:opacity-60"
              >
                {asking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{asking ? "Asking..." : "Send"}</span>
              </button>
            </form>
          </Card>

          {/* Source Page Viewer */}
          <Card className="lg:col-span-5">
            <h2 className="mb-3 text-sm font-semibold text-[#172B27]">
              Source Citation Preview
            </h2>
            {loadingSource ? (
              <div className="flex items-center justify-center py-12 text-xs text-[#52615B]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading source page...
              </div>
            ) : !sourcePreview ? (
              <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-8 text-center text-xs text-[#52615B]">
                Click any citation pill in a Copilot response to inspect the
                exact extracted PDF page text here.
              </div>
            ) : (
              <div className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/60 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#172B27]">
                    {sourcePreview.title}
                  </span>
                  {sourcePreview.pageNumber && (
                    <span className="rounded-full bg-[#E8F3EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#173F36]">
                      Page {sourcePreview.pageNumber}
                    </span>
                  )}
                </div>
                <pre className="max-h-[400px] overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#172B27]">
                  {sourcePreview.text}
                </pre>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

