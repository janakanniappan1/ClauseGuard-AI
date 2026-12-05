"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  FolderLock,
  Upload,
  Sparkles,
  Trash2,
  Eye,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Building2,
  AlertTriangle,
  ArrowRight,
  FileText,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TenderStatusBadge } from "@/components/tenders/TenderStatusBadge";
import { formatBytes } from "@/lib/tenders-api";
import {
  analyzeEvidenceDocument,
  CompanyProfile,
  deleteEvidenceDocument,
  EVIDENCE_CATEGORIES,
  EvidenceAnalysis,
  EvidenceCategory,
  EvidenceDocument,
  EvidencePage,
  fetchCompanyProfile,
  fetchEvidenceDetail,
  fetchEvidenceDocuments,
  seedDemoEvidenceDocuments,
  uploadEvidencePdf,
} from "@/lib/phase4-api";

const VERIFY_BADGE: Record<string, string> = {
  Verified: "bg-[#E8F3EC] text-[#173F36]",
  Expired: "bg-[#FDECEC] text-[#8F1D1D]",
  NeedsReview: "bg-[#FFF4E5] text-[#92400E]",
  Pending: "bg-[#F7F8F7] text-[#52615B]",
  Failed: "bg-[#FDECEC] text-[#8F1D1D]",
};

export function EvidenceVaultWorkspace() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<EvidenceCategory>(
    "MSME/Udyam Certificate"
  );
  const [filterCategory, setFilterCategory] = useState<string>("All");

  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [documents, setDocuments] = useState<EvidenceDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<EvidenceDocument | null>(null);
  const [activePages, setActivePages] = useState<EvidencePage[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<EvidenceAnalysis | null>(
    null
  );
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function loadAll(cat: string = filterCategory) {
    setLoading(true);
    setError(null);
    try {
      const [prof, docs] = await Promise.all([
        fetchCompanyProfile(),
        fetchEvidenceDocuments(cat),
      ]);
      setProfile(prof);
      setDocuments(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vault.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll(filterCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCategory]);

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!selectedFile) {
      setError("Please select a PDF document.");
      return;
    }
    setUploading(true);
    try {
      const doc = await uploadEvidencePdf(selectedFile, category);
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setSuccess(
        `Uploaded "${doc.original_filename}" (${doc.page_count} pages).`
      );
      await loadAll(filterCategory);
      await handleInspect(doc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleInspect(docId: string) {
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await fetchEvidenceDetail(docId);
      setActiveDoc(detail.document);
      setActivePages(detail.pages);
      setActiveAnalysis(detail.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load details.");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleAnalyzeDoc(docId: string) {
    setAnalyzingId(docId);
    setError(null);
    setSuccess(null);
    try {
      const res = await analyzeEvidenceDocument(docId);
      setActiveDoc(res.document);
      setActiveAnalysis(res.analysis);
      setSuccess(
        `Evidence analysis completed (${res.document.verification_status}).`
      );
      await loadAll(filterCategory);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evidence analysis failed.");
    } finally {
      setAnalyzingId(null);
    }
  }

  async function handleDelete(docId: string) {
    setError(null);
    try {
      await deleteEvidenceDocument(docId);
      setConfirmDeleteId(null);
      if (activeDoc?.id === docId) {
        setActiveDoc(null);
        setActivePages([]);
        setActiveAnalysis(null);
      }
      await loadAll(filterCategory);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function handleSeedDemo() {
    setSeeding(true);
    setError(null);
    setSuccess(null);
    try {
      const created = await seedDemoEvidenceDocuments();
      setSuccess(`Loaded ${created.length} DEMO SAMPLE evidence PDFs.`);
      await loadAll(filterCategory);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo docs.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
            <FolderLock className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
            Phase 4 · Evidence Vault
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
            Company Evidence Vault
          </h1>
          <p className="mt-1 text-sm text-[#52615B]">
            Upload supporting company PDFs, extract verifiable facts with page
            traceability, and link them to tender requirements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSeedDemo}
            disabled={seeding}
            className="cg-transition inline-flex items-center gap-2 rounded-[12px] border border-[#E7EDE9] bg-white px-4 py-2 text-xs font-medium text-[#173F36] shadow-2xs hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/50 disabled:opacity-60"
          >
            {seeding ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
            )}
            <span>Load DEMO SAMPLE Docs</span>
          </button>

          <Link
            href="/tender-analysis"
            className="cg-transition inline-flex items-center gap-1.5 rounded-[12px] bg-[#173F36] px-4 py-2 text-xs font-medium text-white hover:bg-[#28745C]"
          >
            <span>Match Against Tender</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Company Profile Summary Strip */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8F3EC] text-[#173F36]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#172B27]">
                  {profile?.legal_name || "Company Profile Not Configured"}
                </h2>
                <span className="rounded-full bg-[#FFF4E5] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                  User-entered (Unverified)
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#52615B]">
                {profile
                  ? `${profile.business_constitution || "Constitution not set"} · GST: ${profile.gst_registration_status || "Not set"} · MSME: ${profile.msme_udyam_status || "Not set"}`
                  : "Complete your company profile for background context."}
              </p>
            </div>
          </div>

          <Link
            href="/company-profile"
            className="cg-transition rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-1.5 text-xs font-medium text-[#173F36] hover:bg-[#E8F3EC]/50"
          >
            Edit Profile
          </Link>
        </div>
      </Card>

      {/* Upload Form */}
      <Card>
        <h2 className="text-base font-semibold text-[#172B27]">
          Upload Supporting PDF
        </h2>
        <p className="mt-0.5 text-xs text-[#52615B]">
          PDF files only. Text extraction preserves page numbers; scanned/image
          PDFs are flagged honestly without fake OCR.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[10px] bg-[#FDECEC] px-3.5 py-3 text-xs text-[#7A1F1F]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-[10px] bg-[#E8F3EC] px-3.5 py-3 text-xs text-[#173F36]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#28745C]" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleUpload} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="evidence-category"
              className="mb-1.5 block text-xs font-medium text-[#172B27]"
            >
              Document Category
            </label>
            <select
              id="evidence-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as EvidenceCategory)}
              className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
            >
              {EVIDENCE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="evidence-file"
              className="mb-1.5 block text-xs font-medium text-[#172B27]"
            >
              PDF File
            </label>
            <input
              ref={fileRef}
              id="evidence-file"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full cursor-pointer rounded-[10px] border border-[#E7EDE9] bg-[#F7F8F7] px-3 py-2 text-sm text-[#172B27] file:mr-3 file:rounded-[8px] file:border-0 file:bg-[#173F36] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="cg-transition inline-flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#173F36] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#28745C] disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload to Vault</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Card>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {["All", ...EVIDENCE_CATEGORIES].map((cat) => {
          const active = filterCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`cg-transition rounded-full px-3 py-1.5 text-xs font-medium ${
                active
                  ? "bg-[#173F36] text-white"
                  : "border border-[#E7EDE9] bg-white text-[#52615B] hover:bg-[#E8F3EC]/50 hover:text-[#173F36]"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Vault List + Detail Viewer */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <h2 className="mb-3 text-base font-semibold text-[#172B27]">
            Evidence Documents ({documents.length})
          </h2>

          {loading ? (
            <p className="py-8 text-center text-xs text-[#52615B]">
              Loading documents...
            </p>
          ) : documents.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-6 text-center">
              <FileText className="mx-auto mb-2 h-6 w-6 text-[#52615B]" />
              <p className="text-sm font-medium text-[#172B27]">
                No evidence documents yet
              </p>
              <p className="mt-1 text-xs text-[#52615B]">
                Upload a PDF or load DEMO SAMPLE documents above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className={`rounded-[12px] border p-3.5 ${
                    activeDoc?.id === doc.id
                      ? "border-[#28745C] bg-[#E8F3EC]/45"
                      : "border-[#E7EDE9] bg-[#F7F8F7]/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#172B27]">
                        {doc.original_filename}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#52615B]">
                        {doc.document_category} · {formatBytes(doc.file_size_bytes)} ·{" "}
                        {doc.page_count} pages
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <TenderStatusBadge status={doc.processing_status} />
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          VERIFY_BADGE[doc.verification_status] ||
                          VERIFY_BADGE.Pending
                        }`}
                      >
                        {doc.verification_status}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                    {doc.is_demo_sample && (
                      <span className="rounded-full border border-[#E7EDE9] bg-white px-2 py-0.5 font-semibold text-[#173F36]">
                        DEMO SAMPLE
                      </span>
                    )}
                    {doc.issue_date && (
                      <span className="rounded-full bg-white px-2 py-0.5 text-[#52615B]">
                        Issued: {doc.issue_date}
                      </span>
                    )}
                    {doc.expiry_date && (
                      <span className="rounded-full bg-white px-2 py-0.5 text-[#52615B]">
                        Expires: {doc.expiry_date}
                      </span>
                    )}
                    {doc.needs_human_review && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4E5] px-2 py-0.5 font-medium text-[#92400E]">
                        <AlertTriangle className="h-3 w-3" />
                        Review
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleInspect(doc.id)}
                      className="inline-flex items-center gap-1 rounded-[8px] border border-[#E7EDE9] bg-white px-2.5 py-1 text-xs font-medium text-[#173F36] hover:bg-[#E8F3EC]/60"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAnalyzeDoc(doc.id)}
                      disabled={
                        analyzingId === doc.id ||
                        doc.processing_status !== "Completed"
                      }
                      className="inline-flex items-center gap-1 rounded-[8px] bg-[#173F36] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#28745C] disabled:opacity-60"
                    >
                      {analyzingId === doc.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {analyzingId === doc.id ? "Analyzing..." : "Analyze Facts"}
                      </span>
                    </button>

                    {confirmDeleteId === doc.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDelete(doc.id)}
                          className="rounded-[8px] bg-[#DC2626] px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-[8px] border border-[#E7EDE9] bg-white px-2 py-1 text-xs text-[#52615B]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        aria-label={`Delete ${doc.original_filename}`}
                        className="ml-auto rounded-[8px] p-1.5 text-[#52615B] hover:bg-[#FDECEC] hover:text-[#8F1D1D]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Evidence Detail & Extracted Facts */}
        <Card className="lg:col-span-7">
          <h2 className="mb-3 text-base font-semibold text-[#172B27]">
            Document Facts &amp; Extracted Pages
          </h2>

          {loadingDetail ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#52615B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading document...
            </div>
          ) : !activeDoc ? (
            <div className="rounded-[12px] border border-dashed border-[#E7EDE9] bg-[#F7F8F7]/65 p-8 text-center text-xs text-[#52615B]">
              Select an evidence document on the left to view extracted pages
              and AI-verified facts.
            </div>
          ) : (
            <div className="space-y-5">
              {activeAnalysis && activeAnalysis.analysis_status === "Completed" && (
                <div className="space-y-3 rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#172B27]">
                      Extracted Evidence Facts ({activeAnalysis.facts.length})
                    </h3>
                    <span className="text-[11px] text-[#52615B]">
                      Model: {activeAnalysis.model_name}
                    </span>
                  </div>

                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-[8px] bg-white p-2.5">
                      <span className="text-[#52615B]">Entity:</span>{" "}
                      <span className="font-semibold text-[#172B27]">
                        {activeAnalysis.company_name || "Not specified"}
                      </span>
                    </div>
                    <div className="rounded-[8px] bg-white p-2.5">
                      <span className="text-[#52615B]">Dates:</span>{" "}
                      <span className="font-semibold text-[#172B27]">
                        {activeAnalysis.issue_date || "—"} to{" "}
                        {activeAnalysis.expiry_date || "—"}
                      </span>
                    </div>
                  </div>

                  {activeAnalysis.facts.map((fact) => (
                    <div
                      key={fact.fact_id}
                      className="rounded-[10px] border border-[#E7EDE9] bg-white p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#172B27]">
                          {fact.fact_id}: {fact.fact_description}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-[#E8F3EC] px-2 py-0.5 text-[10px] font-medium text-[#173F36]">
                            Page {fact.page_number}
                          </span>
                          {fact.needs_human_review && (
                            <span className="rounded-full bg-[#FFF4E5] px-2 py-0.5 text-[10px] font-medium text-[#92400E]">
                              Human Review
                            </span>
                          )}
                        </div>
                      </div>
                      <blockquote className="mt-1.5 border-l-2 border-[#28745C] pl-2.5 text-[#52615B] italic">
                        &ldquo;{fact.source_excerpt}&rdquo;
                      </blockquote>
                    </div>
                  ))}
                </div>
              )}

              <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
                {activePages.map((p) => (
                  <div
                    key={p.page_number}
                    className="rounded-[12px] border border-[#E7EDE9] bg-[#F7F8F7]/50 p-3.5"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="rounded-full bg-[#E8F3EC] px-2.5 py-0.5 text-xs font-semibold text-[#173F36]">
                        Page {p.page_number}
                      </span>
                      <span className="text-[11px] text-[#52615B]">
                        {p.char_count} chars
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#172B27]">
                      {p.extracted_text || "(Blank page)"}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

