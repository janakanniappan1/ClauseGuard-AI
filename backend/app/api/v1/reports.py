"""Phase 5 Bid Readiness Report, PDF Export & Audit Trail API endpoints."""

from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from app.core.config import Settings, get_settings
from app.services.phase4_repository import Phase4Repository
from app.services.phase5_repository import Phase5Repository
from app.services.report_generator import (
    build_bid_readiness_report,
    render_bid_readiness_pdf,
)
from app.services.tender_repository import TenderRepository

router = APIRouter(tags=["reports"])


@router.post("/tenders/{tender_id}/report")
async def generate_bid_readiness_report(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Generate and persist a transparent Bid Readiness Report for a tender."""
    t_repo = TenderRepository(settings)
    tender = await t_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    tender_analysis = await t_repo.get_analysis(tender_id)
    p4_repo = Phase4Repository(settings)
    company_profile = p4_repo.get_company_profile()
    evidence_docs = p4_repo.list_evidence_documents()
    matching = p4_repo.get_requirement_matches(tender_id)

    report_obj = build_bid_readiness_report(
        tender=tender,
        tender_analysis=tender_analysis,
        company_profile=company_profile,
        evidence_docs=evidence_docs,
        matching=matching,
        model_name=settings.gemini_model,
        analysis_version=settings.analysis_version,
    )

    p5_repo = Phase5Repository(settings)
    saved = p5_repo.upsert_report(
        tender_id=tender_id,
        readiness_label=report_obj.readiness_label,
        readiness_basis=report_obj.readiness_basis,
        report_data=report_obj.model_dump(),
        model_name=report_obj.model_name,
    )
    p5_repo.record_audit_event(
        "BID_READINESS_REPORT_GENERATED",
        tender_id,
        {
            "report_id": saved["report_id"],
            "readiness_label": saved["readiness_label"],
            "total_requirements": saved["summary"]["total_requirements"],
        },
    )
    return {"report": saved}


@router.get("/tenders/{tender_id}/report")
async def get_bid_readiness_report(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Retrieve the persisted Bid Readiness Report for a tender."""
    t_repo = TenderRepository(settings)
    tender = await t_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    p5_repo = Phase5Repository(settings)
    report = p5_repo.get_report(tender_id)
    return {"report": report}


@router.get("/tenders/{tender_id}/report/pdf")
async def download_bid_readiness_report_pdf(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Response:
    """Export the Bid Readiness Report as a downloadable multi-page PDF."""
    t_repo = TenderRepository(settings)
    tender = await t_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    p5_repo = Phase5Repository(settings)
    report = p5_repo.get_report(tender_id)
    if not report:
        # Generate on-demand if not yet generated
        gen_resp = await generate_bid_readiness_report(tender_id, settings)
        report = gen_resp["report"]

    pdf_bytes = render_bid_readiness_pdf(report)
    safe_name = (
        "".join(c if c.isalnum() or c in "-_" else "_" for c in (tender.get("title") or "tender"))
        .strip("_")
        or "tender"
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="ClauseGuard_Report_{safe_name}.pdf"'
        },
    )


@router.get("/audit-events")
async def list_audit_events(
    limit: int = Query(default=100, ge=1, le=500),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Return recent non-sensitive workspace audit trail events."""
    p5_repo = Phase5Repository(settings)
    events = p5_repo.list_audit_events(limit=limit)
    return {"events": events}

