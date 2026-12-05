"""Strict Pydantic models for Phase 3 Gemini structured tender analysis."""

from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field

RequirementCategory = Literal[
    "Eligibility",
    "Financial",
    "Technical",
    "MandatoryDocuments",
    "ImportantDates",
]

RequirementClassification = Literal["Mandatory", "Optional", "Conditional"]
ConfidenceLevel = Literal["High", "Medium", "Low"]
RiskSeverity = Literal["High", "Medium", "Low"]


class TenderOverview(BaseModel):
    """High-level metadata extracted strictly from the tender text."""

    tender_title: Optional[str] = Field(
        default=None, description="Official title of the tender if stated."
    )
    tender_reference_id: Optional[str] = Field(
        default=None, description="Tender reference / NIT / GeM bid number if stated."
    )
    issuing_organisation: Optional[str] = Field(
        default=None, description="Issuing authority or buyer organisation."
    )
    department: Optional[str] = Field(
        default=None, description="Specific department or ministry if stated."
    )
    tender_type: Optional[str] = Field(
        default=None, description="e.g., Open Tender, Limited, GeM Bid, Two-Bid."
    )
    published_date: Optional[str] = Field(
        default=None, description="Published/release date as written in the tender."
    )
    submission_deadline: Optional[str] = Field(
        default=None, description="Bid submission closing date/time if stated."
    )
    opening_date: Optional[str] = Field(
        default=None, description="Bid opening date/time if stated."
    )
    delivery_period: Optional[str] = Field(
        default=None, description="Delivery or completion timeline if stated."
    )
    work_location: Optional[str] = Field(
        default=None, description="Delivery or work execution location if stated."
    )


class ExtractedRequirement(BaseModel):
    """A single traceable requirement backed by an exact tender excerpt and page number."""

    requirement_id: str = Field(
        default="REQ-001",
        description="Identifier for the requirement (e.g., REQ-001).",
    )
    category: RequirementCategory = Field(
        description="Category: Eligibility, Financial, Technical, MandatoryDocuments, or ImportantDates."
    )
    title: str = Field(
        min_length=2,
        description="Concise requirement title.",
    )
    description: str = Field(
        min_length=2,
        description="Clear explanation of what the tender requires.",
    )
    source_excerpt: str = Field(
        min_length=3,
        description="Exact verbatim supporting quote from the tender text.",
    )
    page_number: int = Field(
        ge=1,
        description="1-indexed PDF page number where the source_excerpt appears.",
    )
    clause_reference: Optional[str] = Field(
        default=None,
        description="Exact clause/section number or heading if explicitly present; otherwise null.",
    )
    classification: RequirementClassification = Field(
        description="Mandatory, Optional, or Conditional."
    )
    confidence: ConfidenceLevel = Field(
        description="High, Medium, or Low confidence."
    )
    needs_human_review: bool = Field(
        default=False,
        description="True if ambiguous, incomplete, or source excerpt needs manual verification.",
    )
    human_review_reason: Optional[str] = Field(
        default=None,
        description="Reason human review is flagged, if applicable.",
    )


class DetectedRisk(BaseModel):
    """Risk, missing attachment, contradiction, or ambiguity detected in the tender."""

    risk_id: str = Field(
        default="RISK-001",
        description="Identifier for the risk (e.g., RISK-001).",
    )
    title: str = Field(
        min_length=2,
        description="Short risk title.",
    )
    severity: RiskSeverity = Field(
        description="High, Medium, or Low severity."
    )
    explanation: str = Field(
        min_length=2,
        description="Detailed explanation of the ambiguity, missing attachment, or contradiction.",
    )
    page_number: Optional[int] = Field(
        default=None,
        ge=1,
        description="1-indexed PDF page number if applicable.",
    )
    clause_reference: Optional[str] = Field(
        default=None,
        description="Clause or section reference if explicitly present.",
    )
    suggested_action: str = Field(
        min_length=2,
        description="Suggested human verification or pre-bid clarification action.",
    )


class TenderAnalysisPayload(BaseModel):
    """Structured JSON output schema returned by Gemini and validated by backend."""

    overview: TenderOverview = Field(default_factory=TenderOverview)
    requirements: List[ExtractedRequirement] = Field(default_factory=list)
    risks: List[DetectedRisk] = Field(default_factory=list)
    limitations: List[str] = Field(default_factory=list)

