"""Pydantic schemas for Phase 4: Company Profile, Evidence Vault & Requirement Matching."""

from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field

EvidenceCategory = Literal[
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
]

EVIDENCE_CATEGORIES: tuple[str, ...] = (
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
)

ConfidenceLevel = Literal["High", "Medium", "Low"]
MatchStatus = Literal[
    "MATCHED",
    "MISSING",
    "UNCLEAR",
    "NEEDS_HUMAN_REVIEW",
    "NOT_VERIFIABLE",
]


class CompanyProfileInput(BaseModel):
    """Editable user-entered company profile fields."""

    legal_name: str = Field(default="", max_length=200)
    business_constitution: str = Field(default="", max_length=120)
    year_of_establishment: Optional[int] = Field(default=None, ge=1800, le=2100)
    gst_registration_status: str = Field(default="", max_length=120)
    pan_availability_status: str = Field(default="", max_length=120)
    msme_udyam_status: str = Field(default="", max_length=120)
    registered_address: str = Field(default="", max_length=500)
    industry_categories: str = Field(default="", max_length=300)
    supply_experience: str = Field(default="", max_length=1000)
    contact_person: str = Field(default="", max_length=120)
    contact_designation: str = Field(default="", max_length=120)
    is_demo_sample: bool = Field(default=False)


class EvidenceFact(BaseModel):
    """Single traceable fact extracted from an Evidence Vault PDF."""

    fact_id: str = Field(default="FACT-001")
    fact_description: str = Field(min_length=2)
    source_excerpt: str = Field(min_length=3)
    document_id: str = Field(default="")
    page_number: int = Field(ge=1)
    confidence: ConfidenceLevel = Field(default="Medium")
    needs_human_review: bool = Field(default=False)
    human_review_reason: Optional[str] = Field(default=None)


class EvidenceAnalysisPayload(BaseModel):
    """Structured Gemini output for an Evidence Vault document."""

    detected_document_type: Optional[str] = Field(default=None)
    company_name: Optional[str] = Field(default=None)
    registration_details: Optional[str] = Field(default=None)
    issue_date: Optional[str] = Field(
        default=None,
        description="Explicitly stated issue date (prefer YYYY-MM-DD if clear), else null.",
    )
    expiry_date: Optional[str] = Field(
        default=None,
        description="Explicitly stated expiry/valid-until date (prefer YYYY-MM-DD if clear), else null.",
    )
    relevant_experience: Optional[str] = Field(default=None)
    work_order_value: Optional[str] = Field(default=None)
    project_completion_info: Optional[str] = Field(default=None)
    facts: List[EvidenceFact] = Field(default_factory=list)


class RequirementMatchItem(BaseModel):
    """Single tender requirement evaluation against Evidence Vault."""

    requirement_id: str = Field(min_length=1)
    requirement_title: str = Field(min_length=1)
    requirement_description: str = Field(default="")
    match_status: MatchStatus
    explanation: str = Field(min_length=2)
    evidence_document_ids: List[str] = Field(default_factory=list)
    evidence_document_names: List[str] = Field(default_factory=list)
    evidence_page_numbers: List[int] = Field(default_factory=list)
    supporting_excerpts: List[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = Field(default="Medium")
    human_review_reason: Optional[str] = Field(default=None)


class RequirementMatchingPayload(BaseModel):
    """Structured Gemini output for tender-to-evidence matching."""

    matches: List[RequirementMatchItem] = Field(default_factory=list)

