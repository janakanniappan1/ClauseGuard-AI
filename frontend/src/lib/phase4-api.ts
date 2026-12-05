export type EvidenceCategory =
  | "GST Registration Certificate"
  | "PAN Document"
  | "MSME/Udyam Certificate"
  | "Company Registration Certificate"
  | "Work Orders"
  | "Completion Certificates"
  | "Experience Certificates"
  | "Financial Statements"
  | "CA Certificates"
  | "Other Supporting Documents";

export const EVIDENCE_CATEGORIES: EvidenceCategory[] = [
  "GST Registration Certificate",
  "PAN Document",
  "MSME/Udyam Certificate",
  "Company Registration Certificate",
  "Work Orders",
  "Completion Certificates",
  "Experience Certificates",
  "Financial Statements",
  "CA Certificates",
  "Other Supporting Documents",
];

export type MatchStatus =
  | "MATCHED"
  | "MISSING"
  | "UNCLEAR"
  | "NEEDS_HUMAN_REVIEW"
  | "NOT_VERIFIABLE";

export interface CompanyProfile {
  id: string;
  workspace_key: string;
  legal_name: string;
  business_constitution: string;
  year_of_establishment: number | null;
  gst_registration_status: string;
  pan_availability_status: string;
  msme_udyam_status: string;
  registered_address: string;
  industry_categories: string;
  supply_experience: string;
  contact_person: string;
  contact_designation: string;
  is_demo_sample: boolean;
  verification_status: string;
  created_at: string;
  updated_at: string;
}

export type CompanyProfileInput = {
  legal_name: string;
  business_constitution: string;
  year_of_establishment: number | null;
  gst_registration_status: string;
  pan_availability_status: string;
  msme_udyam_status: string;
  registered_address: string;
  industry_categories: string;
  supply_experience: string;
  contact_person: string;
  contact_designation: string;
  is_demo_sample: boolean;
};

export interface EvidenceDocument {
  id: string;
  original_filename: string;
  document_category: EvidenceCategory;
  file_size_bytes: number;
  content_type: string;
  processing_status: "Uploaded" | "Processing" | "Completed" | "Failed";
  page_count: number;
  extracted_char_count: number;
  issue_date: string | null;
  expiry_date: string | null;
  verification_status: string;
  needs_human_review: boolean;
  error_message: string | null;
  is_demo_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface EvidencePage {
  page_number: number;
  extracted_text: string;
  char_count: number;
}

export interface EvidenceFact {
  fact_id: string;
  fact_description: string;
  source_excerpt: string;
  document_id: string;
  page_number: number;
  confidence: "High" | "Medium" | "Low";
  needs_human_review: boolean;
  human_review_reason: string | null;
}

export interface EvidenceAnalysis {
  id: string;
  document_id: string;
  analysis_status: "Uploaded" | "Processing" | "Completed" | "Failed";
  model_name: string;
  detected_document_type: string | null;
  company_name: string | null;
  registration_details: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  relevant_experience: string | null;
  work_order_value: string | null;
  project_completion_info: string | null;
  facts: EvidenceFact[];
  error_message: string | null;
  updated_at: string;
}

export interface RequirementMatchItem {
  requirement_id: string;
  requirement_title: string;
  requirement_description: string;
  match_status: MatchStatus;
  explanation: string;
  evidence_document_ids: string[];
  evidence_document_names: string[];
  evidence_page_numbers: number[];
  supporting_excerpts: string[];
  confidence: "High" | "Medium" | "Low";
  human_review_reason: string | null;
}

export interface RequirementMatchingSummary {
  total: number;
  matched: number;
  missing: number;
  unclear: number;
  needs_human_review: number;
  not_verifiable: number;
}

export interface RequirementMatchingRecord {
  id: string;
  tender_id: string;
  status: "Uploaded" | "Processing" | "Completed" | "Failed";
  model_name: string;
  summary: RequirementMatchingSummary;
  matches: RequirementMatchItem[];
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

function getApiBase(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
}

async function parseErr(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: string; message?: string };
    return body.detail || body.message || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchCompanyProfile(): Promise<CompanyProfile | null> {
  const res = await fetch(`${getApiBase()}/api/v1/company-profile`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load profile."));
  const data = (await res.json()) as { profile: CompanyProfile | null };
  return data.profile;
}

export async function saveCompanyProfile(
  payload: CompanyProfileInput
): Promise<CompanyProfile> {
  const res = await fetch(`${getApiBase()}/api/v1/company-profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to save profile."));
  const data = (await res.json()) as { profile: CompanyProfile };
  return data.profile;
}

export async function seedDemoCompanyProfile(): Promise<CompanyProfile> {
  const res = await fetch(`${getApiBase()}/api/v1/company-profile/demo-seed`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to seed demo profile."));
  const data = (await res.json()) as { profile: CompanyProfile };
  return data.profile;
}

export async function fetchEvidenceDocuments(
  category?: string
): Promise<EvidenceDocument[]> {
  const qs =
    category && category !== "All"
      ? `?category=${encodeURIComponent(category)}`
      : "";
  const res = await fetch(`${getApiBase()}/api/v1/evidence${qs}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load evidence."));
  const data = (await res.json()) as { documents: EvidenceDocument[] };
  return data.documents;
}

export async function uploadEvidencePdf(
  file: File,
  category: EvidenceCategory
): Promise<EvidenceDocument> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("document_category", category);

  const res = await fetch(`${getApiBase()}/api/v1/evidence/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error(await parseErr(res, "Evidence upload failed."));
  const data = (await res.json()) as { document: EvidenceDocument };
  return data.document;
}

export async function fetchEvidenceDetail(documentId: string): Promise<{
  document: EvidenceDocument;
  pages: EvidencePage[];
  analysis: EvidenceAnalysis | null;
}> {
  const res = await fetch(`${getApiBase()}/api/v1/evidence/${documentId}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load document."));
  return (await res.json()) as {
    document: EvidenceDocument;
    pages: EvidencePage[];
    analysis: EvidenceAnalysis | null;
  };
}

export async function deleteEvidenceDocument(documentId: string): Promise<void> {
  const res = await fetch(`${getApiBase()}/api/v1/evidence/${documentId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to delete document."));
}

export async function analyzeEvidenceDocument(documentId: string): Promise<{
  document: EvidenceDocument;
  analysis: EvidenceAnalysis;
}> {
  const res = await fetch(
    `${getApiBase()}/api/v1/evidence/${documentId}/analyze`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(await parseErr(res, "Evidence analysis failed."));
  return (await res.json()) as {
    document: EvidenceDocument;
    analysis: EvidenceAnalysis;
  };
}

export async function seedDemoEvidenceDocuments(): Promise<EvidenceDocument[]> {
  const res = await fetch(`${getApiBase()}/api/v1/evidence/demo-seed`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to seed demo docs."));
  const data = (await res.json()) as { documents: EvidenceDocument[] };
  return data.documents;
}

export async function fetchTenderMatches(
  tenderId: string
): Promise<RequirementMatchingRecord | null> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/matches`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load matches."));
  const data = (await res.json()) as {
    matching: RequirementMatchingRecord | null;
  };
  return data.matching;
}

export async function runTenderEvidenceMatching(
  tenderId: string
): Promise<RequirementMatchingRecord> {
  const res = await fetch(
    `${getApiBase()}/api/v1/tenders/${tenderId}/match-evidence`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(await parseErr(res, "Matching failed."));
  const data = (await res.json()) as { matching: RequirementMatchingRecord };
  return data.matching;
}

