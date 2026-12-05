"""Pydantic schemas for Phase 5: Grounded AI Tender Copilot & Bid Readiness Report."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

ConfidenceLevel = Literal["High", "Medium", "Low"]
ReadinessLabel = Literal[
    "Evidence Ready for Review",
    "Action Required",
    "Significant Gaps Identified",
    "Insufficient Information",
]


class CopilotSourceReference(BaseModel):
    """Citation pointing to a specific tender page/clause or evidence document/page."""

    source_type: Literal["tender", "evidence"]
    document_id: str = Field(default="")
    document_name: str = Field(min_length=1)
    page_number: Optional[int] = Field(default=None, ge=1)
    clause_reference: Optional[str] = Field(default=None)
    excerpt: Optional[str] = Field(default=None)


class CopilotResponsePayload(BaseModel):
    """Structured Gemini output for Grounded AI Tender Copilot."""

    answer: str = Field(min_length=2)
    source_references: List[CopilotSourceReference] = Field(default_factory=list)
    confidence: ConfidenceLevel = Field(default="Medium")
    needs_human_review: bool = Field(default=False)
    human_review_reason: Optional[str] = Field(default=None)


class CopilotQuestionRequest(BaseModel):
    """User question payload for the tender copilot."""

    question: str = Field(min_length=2, max_length=2000)


class ReportSummaryCounts(BaseModel):
    total_requirements: int = 0
    matched: int = 0
    missing: int = 0
    unclear: int = 0
    needs_human_review: int = 0
    not_verifiable: int = 0


class BidReadinessReportData(BaseModel):
    """Transparent Bid Readiness Report data structure."""

    report_id: str
    tender_id: str
    tender_title: str
    readiness_label: ReadinessLabel
    readiness_basis: str
    disclaimer: str
    tender_overview: Dict[str, Any] = Field(default_factory=dict)
    company_profile_summary: Dict[str, Any] = Field(default_factory=dict)
    summary: ReportSummaryCounts = Field(default_factory=ReportSummaryCounts)
    requirements_breakdown: List[Dict[str, Any]] = Field(default_factory=list)
    detected_risks: List[Dict[str, Any]] = Field(default_factory=list)
    expired_certificates: List[Dict[str, Any]] = Field(default_factory=list)
    missing_documents: List[Dict[str, Any]] = Field(default_factory=list)
    preparation_checklist: List[str] = Field(default_factory=list)
    model_name: str
    analysis_version: str
    generated_at: str

