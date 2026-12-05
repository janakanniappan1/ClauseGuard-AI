"""Company Profile API endpoints (Phase 4)."""

from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.phase4 import CompanyProfileInput
from app.services.phase4_repository import Phase4Repository

router = APIRouter(prefix="/company-profile", tags=["company-profile"])


@router.get("")
async def get_company_profile(
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Return the workspace company profile, or null if not yet created."""
    repo = Phase4Repository(settings)
    profile = repo.get_company_profile()
    return {"profile": profile}


@router.put("")
async def upsert_company_profile(
    payload: CompanyProfileInput,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Create or update the workspace company profile."""
    repo = Phase4Repository(settings)
    saved = repo.upsert_company_profile(payload.model_dump())
    return {"profile": saved}


@router.post("/demo-seed")
async def seed_demo_company_profile(
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Populate a clearly-labelled DEMO SAMPLE company profile for testing."""
    repo = Phase4Repository(settings)
    demo_payload = CompanyProfileInput(
        legal_name="DEMO SAMPLE — Cartford MedTech Supplies Pvt. Ltd.",
        business_constitution="Private Limited Company",
        year_of_establishment=2019,
        gst_registration_status="Registered (DEMO SAMPLE)",
        pan_availability_status="Available (DEMO SAMPLE)",
        msme_udyam_status="Udyam Micro/Small Enterprise (DEMO SAMPLE)",
        registered_address="Plot 14, Industrial Estate, Bengaluru 560058 (DEMO SAMPLE)",
        industry_categories="Hospital Furniture, Medical Equipment, Healthcare Supplies",
        supply_experience="4 years supplying hospital beds, trolleys, and ward furniture to state health facilities (DEMO SAMPLE).",
        contact_person="A. Sharma (DEMO SAMPLE)",
        contact_designation="Director — Tender Operations",
        is_demo_sample=True,
    )
    saved = repo.upsert_company_profile(demo_payload.model_dump())
    return {"profile": saved}

