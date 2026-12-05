"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Upload,
  FileText,
  AlertCircle,
  RefreshCw,
  Loader2,
  Database,
  Eye,
  CheckCircle2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TenderStatusBadge } from "@/components/tenders/TenderStatusBadge";
import { TenderAnalysisResults } from "@/components/tenders/TenderAnalysisResults";
import {
  fetchTenderMatches,
  RequirementMatchingRecord,
  runTenderEvidenceMatching,
} from "@/lib/phase4-api";
import {
  analyzeTender,
  fetchTenderAnalysis,
  fetchTenderDetail,
  fetchTenders,
  formatBytes,
  retryTenderProcessing,
  TenderAnalysisRecord,
  TenderPage,
  TenderRecord,
  uploadTenderPdf,
} from "@/lib/tenders-api";

export function TenderUploadWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const [tenders, setTenders] = useState<TenderRecord[]>([]);
  const [storageMode, setStorageMode] = useState<"supabase" | "local_fallback">(
    "local_fallback"
  );
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [activeTender, setActiveTender] = useState<TenderRecord | null>(null);
  const [activePages, setActivePages] = useState<TenderPage[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [analysis, setAnalysis] = useState<TenderAnalysisRecord | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [highlightedPage, setHighlightedPage] = useState<number | null>(null);
  const pageElementRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const [matching, setMatching] = useState<RequirementMatchingRecord | null>(
    null
  );
  const [loadingMatching, setLoadingMatching] = useState(false);
  const [runningMatching, setRunningMatching] = useState(false);
  const [matchingError, setMatchingError] = useState<string | null>(null);

  async function loadTenders() {
    setLoadingList(true);
    setListError(null);
    try {
      const data = await fetchTenders();
      setTenders(data.tenders);
      setStorageMode(data.storage_mode);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Unable to load uploaded tenders."
      );
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    void loadTenders();
  }, []);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    setUploadSuccess(null);
    const file = event.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setSelectedFile(null);
      setUploadError("Only PDF files (.pdf) are accepted.");
      return;
    }
    setSelectedFile(file);
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!selectedFile) {
      setUploadError("Please select a PDF tender document first.");
      return;
    }

    setUploading(true);
    try {
      const result = await uploadTenderPdf(selectedFile, title);
      setSelectedFile(null);
      setTitle("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      if (result.tender.status === "Completed") {
        setUploadSuccess(
          `"${result.tender.title}" uploaded and extracted (${result.tender.page_count} pages).`
        );
      } else if (result.tender.status === "Failed") {
        setUploadError(
          result.tender.error_message ||
          "PDF was uploaded, but text extraction failed."
        );
      }
      await loadTenders();
      await handleViewDetail(result.tender.id);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to upload tender PDF."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleViewDetail(tenderId: string) {
    setLoadingDetail(true);
    setLoadingAnalysis(true);
    setLoadingMatching(true);
    setAnalysisError(null);
    setMatchingError(null);
    setHighlightedPage(null);
    try {
      const [detail, savedAnalysis, savedMatching] = await Promise.all([
        fetchTenderDetail(tenderId),
        fetchTenderAnalysis(tenderId),
        fetchTenderMatches(tenderId),
      ]);
      setActiveTender(detail.tender);
      setActivePages(detail.pages);
      setAnalysis(savedAnalysis);
      setMatching(savedMatching);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Unable to load extracted pages."
      );
    } finally {
      setLoadingDetail(false);
      setLoadingAnalysis(false);
      setLoadingMatching(false);
    }
  }

  async function handleRunMatching() {
    if (!activeTender) return;
    setRunningMatching(true);
    setMatchingError(null);
    try {
      const result = await runTenderEvidenceMatching(activeTender.id);
      setMatching(result);
    } catch (err) {
      setMatchingError(
        err instanceof Error ? err.message : "Evidence matching failed."
      );
    } finally {
      setRunningMatching(false);
    }
  }

  async function handleRunAnalysis() {
    if (!activeTender) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const result = await analyzeTender(activeTender.id);
      setAnalysis(result);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "AI analysis failed."
      );
      try {
        const refreshed = await fetchTenderAnalysis(activeTender.id);
        setAnalysis(refreshed);
      } catch {
        // Ignore secondary fetch error
      }
    } finally {
      setAnalyzing(false);
    }
  }

  function handleJumpToPage(pageNumber: number) {
    setHighlightedPage(pageNumber);
    const el = pageElementRefs.current[pageNumber];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function handleRetry(tenderId: string) {
    setRetryingId(tenderId);
    setListError(null);
    try {
      const res = await retryTenderProcessing(tenderId);
      await loadTenders();
      setActiveTender(res.tender);
      setActivePages(res.pages);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Retry failed."
      );
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
            Phase 2 · Document Ingestion
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
            Tender Analysis &amp; Upload
          </h1>
          <p className="mt-1 text-sm text-[#52615B]">
            Upload tender PDFs for validation, private storage, and
            page-preserving text extraction.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#E7EDE9] bg-white px-3.5 py-1.5 text-xs font-medium text-[#52615B]">
          <Database className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
          <span>
            {storageMode === "supabase"
              ? "Supabase Private Storage"
              : "Local Storage Fallback (Supabase not configured)"}
          </span>
        </div>
      </header>

      {/* Upload form card */}
      <Card>
        <h2 className="text-base font-semibold text-[#172B27]">
          Upload Tender PDF
        </h2>
        <p className="mt-0.5 text-xs text-[#52615B]">
          PDF files only (up to 25 MB). Original files are preserved without
          overwriting.
        </p>

        {uploadError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-[#E7EDE9] bg-[#FDECEC] px-3.5 py-3 text-sm text-[#7A1F1F]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadSuccess && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-[#E7EDE9] bg-[#E8F3EC] px-3.5 py-3 text-sm text-[#173F36]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#28745C]" aria-hidden="true" />
            <span>{uploadSuccess}</span>
          </div>
        )}

        <form onSubmit={handleUpload} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tender-title"
                className="mb-1.5 block text-xs font-medium text-[#172B27]"
              >
                Tender Title (optional)
              </label>
              <input
                id="tender-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={uploading}
                placeholder="e.g. Hospital Furniture GeM Tender"
                className="cg-transition w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] placeholder:text-[#52615B]/60 focus:border-[#28745C] focus:ring-2 focus:ring-[#28745C]/15 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="tender-pdf-file"
                className="mb-1.5 block text-xs font-medium text-[#172B27]"
              >
                PDF Document
              </label>
              <input
                ref={fileInputRef}
                id="tender-pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                disabled={uploading}
                className="cg-transition block w-full cursor-pointer rounded-[10px] border border-[#E7EDE9] bg-[#F7F8F7] px-3 py-2 text-sm text-[#172B27] file:mr-3 file:rounded-[8px] file:border-0 file:bg-[#173F36] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white hover:file:bg-[#28745C]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#52615B]">
              {selectedFile
                ? `Selected: ${selectedFile.name} (${formatBytes(selectedFile.size)})`
                : "No PDF selected"}
            </span>

            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="cg-transition inline-flex items-center gap-2 rounded-[12px] bg-[#173F36] px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#28745C] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Uploading &amp; Extracting...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload &amp; Extract Text</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Card>

      {/* Uploaded tenders + Extracted pages split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Tender list */}
        <Card className="lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#172B27]">
              Uploaded Tenders
            </h2>
            <button
              type="button"
              onClick={loadTenders}
              disabled={loadingList}
              className="cg-transition inline-flex items-center gap-1.5 rounded-[10px] border border-[#E7EDE9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172B27] hover:bg-[#F7F8F7]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingList ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>

          {listError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-[10px] bg-[#FDECEC] p-3 text-xs text-[#7A1F1F]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{listError}</span>
            </div>
          )}

          {loadingList && tenders.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#52615B]">
              Loading tenders...
            </p>
          ) : tenders.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-6 text-center">
              <FileText
                className="mx-auto mb-2 h-6 w-6 text-[#52615B]"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-[#172B27]">
                No tenders uploaded yet
              </p>
              <p className="mt-1 text-xs text-[#52615B]">
                Upload a PDF above to inspect extracted page text.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tenders.map((t) => {
                const isSelected = activeTender?.id === t.id;
                return (
                  <div
                    key={t.id}
                    className={`cg-transition rounded-[12px] border p-3.5 ${isSelected
                        ? "border-[#28745C] bg-[#E8F3EC]/45"
                        : "border-[#E7EDE9] bg-[#F7F8F7]/50 hover:bg-[#F7F8F7]"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#172B27]">
                          {t.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#52615B]">
                          {t.original_filename} · {formatBytes(t.file_size_bytes)}
                          {t.page_count > 0 ? ` · ${t.page_count} pages` : ""}
                        </p>
                      </div>
                      <TenderStatusBadge status={t.status} />
                    </div>

                    {t.error_message && (
                      <p className="mt-2 rounded-[8px] bg-[#FDECEC] px-2.5 py-1.5 text-[11px] text-[#7A1F1F]">
                        {t.error_message}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleViewDetail(t.id)}
                        className="cg-transition inline-flex items-center gap-1 rounded-[8px] border border-[#E7EDE9] bg-white px-2.5 py-1 text-xs font-medium text-[#173F36] hover:bg-[#E8F3EC]/60"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Pages</span>
                      </button>

                      {t.status === "Failed" && (
                        <button
                          type="button"
                          onClick={() => handleRetry(t.id)}
                          disabled={retryingId === t.id}
                          className="cg-transition inline-flex items-center gap-1 rounded-[8px] border border-[#E7EDE9] bg-white px-2.5 py-1 text-xs font-medium text-[#92400E] hover:bg-[#FFF4E5] disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${retryingId === t.id ? "animate-spin" : ""
                              }`}
                            aria-hidden="true"
                          />
                          <span>
                            {retryingId === t.id ? "Retrying..." : "Retry"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Extracted pages viewer */}
        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#172B27]">
                Extracted Pages
              </h2>
              <p className="text-xs text-[#52615B]">
                Page-numbered text preserved for Phase 3 Gemini clause analysis
              </p>
            </div>
            {activeTender && <TenderStatusBadge status={activeTender.status} />}
          </div>

          {loadingDetail ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#52615B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              Loading extracted pages...
            </div>
          ) : !activeTender ? (
            <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-8 text-center text-xs text-[#52615B]">
              Select an uploaded tender on the left to inspect its extracted
              pages.
            </div>
          ) : activePages.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-8 text-center text-xs text-[#52615B]">
              No extracted pages available for &ldquo;{activeTender.title}&rdquo;.
              {activeTender.error_message ? ` (${activeTender.error_message})` : ""}
            </div>
          ) : (
            <div className="max-h-[480px] space-y-3 overflow-y-auto pr-1">
              {activePages.map((p) => (
                <div
                  key={p.page_number}
                  ref={(el) => {
                    pageElementRefs.current[p.page_number] = el;
                  }}
                  className={`cg-transition rounded-[12px] border p-4 ${highlightedPage === p.page_number
                      ? "border-[#28745C] bg-[#E8F3EC]/45 ring-2 ring-[#28745C]/20"
                      : "border-[#E7EDE9] bg-[#F7F8F7]/50"
                    }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="rounded-full bg-[#E8F3EC] px-2.5 py-0.5 text-xs font-semibold text-[#173F36]">
                      Page {p.page_number}
                    </span>
                    <span className="text-[11px] text-[#52615B]">
                      {p.char_count} characters
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#172B27]">
                    {p.extracted_text || "(Blank page)"}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Phase 3: AI Tender Intelligence Results */}
      {activeTender && (
        <TenderAnalysisResults
          tender={activeTender}
          analysis={analysis}
          loading={loadingAnalysis}
          analyzing={analyzing}
          error={analysisError}
          onRunAnalysis={handleRunAnalysis}
          onJumpToPage={handleJumpToPage}
          matching={matching}
          loadingMatching={loadingMatching}
          runningMatching={runningMatching}
          matchingError={matchingError}
          onRunMatching={handleRunMatching}
        />
      )}
    </div>
  );
}

