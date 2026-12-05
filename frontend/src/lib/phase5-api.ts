export interface CopilotSourceReference {
  source_type: "tender" | "evidence";
  document_id: string;
  document_name: string;
  page_number: number | null;
  clause_reference: string | null;
  excerpt: string | null;
}

export interface CopilotMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  source_references: CopilotSourceReference[];
  confidence: "High" | "Medium" | "Low" | null;
  needs_human_review: boolean;
  human_review_reason: string | null;
  model_name: string | null;
  created_at: string;
}

export type ReadinessLabel =
  | "Evidence Ready for Review"
  | "Action Required"
  | "Significant Gaps Identified"
  | "Insufficient Information";

export interface BidReadinessReport {
  report_id: string;
  tender_id: string;
  tender_title: string;
  readiness_label: ReadinessLabel;
  readiness_basis: string;
  disclaimer: string;
  tender_overview: Record<string, string | null>;
  company_profile_summary: Record<string, unknown>;
  summary: {
    total_requirements: number;
    matched: number;
    missing: number;
    unclear: number;
    needs_human_review: number;
    not_verifiable: number;
  };
  requirements_breakdown: Array<{
    requirement_id: string;
    category: string;
    title: string;
    tender_page: number | null;
    tender_clause: string | null;
    match_status: string;
    explanation: string;
    evidence_documents: string[];
    evidence_pages: number[];
    human_review_reason: string | null;
  }>;
  detected_risks: Array<{
    risk_id: string;
    title: string;
    severity: string;
    explanation: string;
    page_number: number | null;
    suggested_action: string;
  }>;
  expired_certificates: Array<{
    document_id: string;
    filename: string;
    category: string;
    expiry_date: string | null;
  }>;
  missing_documents: Array<{
    requirement_id: string;
    title: string;
    tender_page: number | null;
    explanation: string;
  }>;
  preparation_checklist: string[];
  model_name: string;
  analysis_version: string;
  generated_at: string;
}

export interface AuditEvent {
  id: string;
  action_type: string;
  record_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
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

export async function fetchCopilotMessages(
  tenderId: string
): Promise<CopilotMessage[]> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/copilot`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load chat."));
  const data = (await res.json()) as { messages: CopilotMessage[] };
  return data.messages;
}

export async function askCopilotQuestion(
  tenderId: string,
  question: string
): Promise<{ user_message: CopilotMessage; assistant_message: CopilotMessage }> {
  const res = await fetch(
    `${getApiBase()}/api/v1/tenders/${tenderId}/copilot/ask`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }
  );
  if (!res.ok) throw new Error(await parseErr(res, "Copilot request failed."));
  return (await res.json()) as {
    user_message: CopilotMessage;
    assistant_message: CopilotMessage;
  };
}

export async function clearCopilotMessages(tenderId: string): Promise<void> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/copilot`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to clear chat."));
}

export async function generateBidReadinessReport(
  tenderId: string
): Promise<BidReadinessReport> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/report`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Report generation failed."));
  const data = (await res.json()) as { report: BidReadinessReport };
  return data.report;
}

export async function fetchBidReadinessReport(
  tenderId: string
): Promise<BidReadinessReport | null> {
  const res = await fetch(`${getApiBase()}/api/v1/tenders/${tenderId}/report`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load report."));
  const data = (await res.json()) as { report: BidReadinessReport | null };
  return data.report;
}

export async function fetchAuditEvents(limit = 50): Promise<AuditEvent[]> {
  const res = await fetch(`${getApiBase()}/api/v1/audit-events?limit=${limit}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load audit log."));
  const data = (await res.json()) as { events: AuditEvent[] };
  return data.events;
}

