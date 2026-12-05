export type TenderStatus = "Uploaded" | "Processing" | "Completed" | "Failed";

export interface TenderRecord {
  id: string;
  title: string;
  original_filename: string;
  storage_path: string;
  storage_provider: string;
  file_size_bytes: number;
  content_type: string;
  status: TenderStatus;
  page_count: number;
  extracted_char_count: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenderPage {
  page_number: number;
  extracted_text: string;
  char_count: number;
}

export interface TenderCounts {
  total: number;
  uploaded: number;
  processing: number;
  completed: number;
  failed: number;
}

export interface TenderListResponse {
  tenders: TenderRecord[];
  counts: TenderCounts;
  storage_mode: "supabase" | "local_fallback";
  supabase_configured: boolean;
}

export interface TenderDetailResponse {
  tender: TenderRecord;
  pages: TenderPage[];
}

export type RequirementCategory =
  | "Eligibility"
  | "Financial"
  | "Technical"
  | "MandatoryDocuments"
  | "ImportantDates";

export type RequirementClassification = "Mandatory" | "Optional" | "Conditional";
export type ConfidenceLevel = "High" | "Medium" | "Low";
export type RiskSeverity = "High" | "Medium" | "Low";

export interface TenderOverview {
  tender_title: string | null;
  tender_reference_id: string | null;
  issuing_organisation: string | null;
  department: string | null;
  tender_type: string | null;
  published_date: string | null;
  submission_deadline: string | null;
  opening_date: string | null;
  delivery_period: string | null;
  work_location: string | null;
}

export interface ExtractedRequirement {
  requirement_id: string;
  category: RequirementCategory;
  title: string;
  description: string;
  source_excerpt: string;
  page_number: number;
  clause_reference: string | null;
  classification: RequirementClassification;
  confidence: ConfidenceLevel;
  needs_human_review: boolean;
  human_review_reason: string | null;
}

export interface DetectedRisk {
  risk_id: string;
  title: string;
  severity: RiskSeverity;
  explanation: string;
  page_number: number | null;
  clause_reference: string | null;
  suggested_action: string;
}

export interface TenderAnalysisRecord {
  id: string;
  tender_id: string;
  status: TenderStatus;
  model_name: string;
  analysis_version: string;
  overview: TenderOverview;
  requirements: ExtractedRequirement[];
  risks: DetectedRisk[];
  limitations: string[];
  requirement_count: number;
  risk_count: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

function getApiBase(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
}

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: string; message?: string };
    return body.detail || body.message || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchTenders(): Promise<TenderListResponse> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, `Failed to load tenders (${res.status}).`)
    );
  }
  return (await res.json()) as TenderListResponse;
}

export async function uploadTenderPdf(
  file: File,
  title?: string
): Promise<{ tender: TenderRecord; storage_mode: string }> {
  const formData = new FormData();
  formData.append("file", file);
  if (title && title.trim()) {
    formData.append("title", title.trim());
  }

  const res = await fetch(`${getApiBase()}/api/v1/tenders/upload`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, `Upload failed (${res.status}).`)
    );
  }
  return (await res.json()) as { tender: TenderRecord; storage_mode: string };
}

export async function fetchTenderDetail(
  tenderId: string
): Promise<TenderDetailResponse> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, `Failed to load tender (${res.status}).`)
    );
  }
  return (await res.json()) as TenderDetailResponse;
}

export async function retryTenderProcessing(
  tenderId: string
): Promise<TenderDetailResponse & { storage_mode: string }> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/retry`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, `Retry failed (${res.status}).`)
    );
  }
  return (await res.json()) as TenderDetailResponse & { storage_mode: string };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function fetchTenderAnalysis(
  tenderId: string
): Promise<TenderAnalysisRecord | null> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/analysis`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, `Failed to load analysis (${res.status}).`)
    );
  }
  const data = (await res.json()) as { analysis: TenderAnalysisRecord | null };
  return data.analysis;
}

export async function analyzeTender(
  tenderId: string
): Promise<TenderAnalysisRecord> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/analyze`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, `Analysis failed (${res.status}).`)
    );
  }
  const data = (await res.json()) as { analysis: TenderAnalysisRecord };
  return data.analysis;
}

