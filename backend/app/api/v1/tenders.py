"""Tender upload, processing, status, and retry API endpoints."""

from __future__ import annotations

import logging
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.core.config import Settings, get_settings
from app.services.pdf_processor import (
    PdfExtractionError,
    PdfValidationError,
    extract_pdf_pages,
    validate_pdf_upload,
)
from app.services.storage_service import StorageConflictError, StorageService
from app.services.phase4_repository import Phase4Repository
from app.services.phase5_repository import Phase5Repository
from app.services.requirement_matcher import MatchRunner, match_tender_requirements
from app.services.tender_analyzer import (
    GeminiChunkRunner,
    TenderAnalysisError,
    analyze_tender_pages,
)
from app.services.tender_repository import TenderRepository

logger = logging.getLogger("clauseguard.tenders")

router = APIRouter(prefix="/tenders", tags=["tenders"])


def get_gemini_chunk_runner() -> Optional[GeminiChunkRunner]:
    """Dependency hook allowing tests to inject a mocked Gemini runner."""
    return None


def get_match_runner() -> Optional[MatchRunner]:
    """Dependency hook allowing tests to inject a mocked requirement matcher."""
    return None


async def _process_and_persist(
    tender_id: str,
    pdf_bytes: bytes,
    repo: TenderRepository,
) -> Dict[str, Any]:
    """Run PDF extraction and transition tender through Processing -> Completed/Failed."""
    await repo.update_status(tender_id, "Processing", error_message=None)
    try:
        result = extract_pdf_pages(pdf_bytes)
        await repo.replace_pages(tender_id, result.pages)
        updated = await repo.update_status(
            tender_id,
            "Completed",
            page_count=result.page_count,
            extracted_char_count=result.total_char_count,
            error_message=None,
        )
        logger.info(
            "Processed tender %s: %d pages, %d chars",
            tender_id,
            result.page_count,
            result.total_char_count,
        )
        return updated
    except PdfExtractionError as exc:
        logger.warning("Extraction failed for tender %s: %s", tender_id, exc)
        return await repo.update_status(
            tender_id,
            "Failed",
            page_count=0,
            extracted_char_count=0,
            error_message=str(exc),
        )
    except Exception as exc:
        logger.error(
            "Unexpected processing error for tender %s: %s",
            tender_id,
            type(exc).__name__,
        )
        return await repo.update_status(
            tender_id,
            "Failed",
            error_message="Unexpected error while processing PDF.",
        )


@router.post("/upload")
async def upload_tender_pdf(
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Validate, store original PDF without overwriting, and extract page-level text."""
    raw_bytes = await file.read()

    try:
        safe_filename = validate_pdf_upload(
            filename=file.filename,
            content_type=file.content_type,
            data=raw_bytes,
            max_size_bytes=settings.max_upload_size_bytes,
        )
    except PdfValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    tender_id = str(uuid.uuid4())
    display_title = (
        title.strip()
        if title and title.strip()
        else safe_filename.rsplit(".", 1)[0].replace("_", " ")
    )

    storage = StorageService(settings)
    repo = TenderRepository(settings)

    try:
        storage_path = await storage.save_original_pdf(
            tender_id=tender_id,
            safe_filename=safe_filename,
            data=raw_bytes,
        )
    except StorageConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Storage error during upload: %s", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Failed to persist original PDF to storage.",
        ) from exc

    await repo.create_tender(
        tender_id=tender_id,
        title=display_title,
        original_filename=file.filename or safe_filename,
        storage_path=storage_path,
        storage_provider=storage.mode,
        file_size_bytes=len(raw_bytes),
        content_type="application/pdf",
    )

    tender = await _process_and_persist(tender_id, raw_bytes, repo)
    Phase5Repository(settings).record_audit_event(
        "TENDER_UPLOADED",
        tender_id,
        {"title": display_title, "status": tender["status"], "page_count": tender["page_count"]},
    )
    return {
        "tender": tender,
        "storage_mode": storage.mode,
    }


@router.get("")
async def list_tenders(settings: Settings = Depends(get_settings)) -> Dict[str, Any]:
    """List uploaded tenders and summary counts."""
    storage = StorageService(settings)
    repo = TenderRepository(settings)
    tenders = await repo.list_tenders()

    counts = {
        "total": len(tenders),
        "uploaded": sum(1 for t in tenders if t["status"] == "Uploaded"),
        "processing": sum(1 for t in tenders if t["status"] == "Processing"),
        "completed": sum(1 for t in tenders if t["status"] == "Completed"),
        "failed": sum(1 for t in tenders if t["status"] == "Failed"),
    }

    return {
        "tenders": tenders,
        "counts": counts,
        "storage_mode": storage.mode,
        "supabase_configured": settings.supabase_configured,
    }


@router.get("/{tender_id}")
async def get_tender_detail(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Get tender metadata and extracted page-by-page text."""
    repo = TenderRepository(settings)
    tender = await repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    pages = await repo.get_tender_pages(tender_id)
    return {
        "tender": tender,
        "pages": pages,
    }


@router.post("/{tender_id}/retry")
async def retry_tender_processing(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Retry PDF text extraction from the preserved original PDF."""
    storage = StorageService(settings)
    repo = TenderRepository(settings)

    tender = await repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    try:
        pdf_bytes = await storage.read_original_pdf(tender["storage_path"])
    except FileNotFoundError as exc:
        updated = await repo.update_status(
            tender_id,
            "Failed",
            error_message="Original PDF could not be located in storage.",
        )
        raise HTTPException(status_code=404, detail=updated["error_message"]) from exc

    updated = await _process_and_persist(tender_id, pdf_bytes, repo)
    pages = await repo.get_tender_pages(tender_id)
    return {
        "tender": updated,
        "pages": pages,
        "storage_mode": storage.mode,
    }


@router.post("/{tender_id}/analyze")
async def analyze_tender(
    tender_id: str,
    settings: Settings = Depends(get_settings),
    chunk_runner: Optional[GeminiChunkRunner] = Depends(get_gemini_chunk_runner),
) -> Dict[str, Any]:
    """Run or safely retry Gemini structured analysis on extracted tender pages."""
    repo = TenderRepository(settings)
    tender = await repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    if tender["status"] != "Completed":
        raise HTTPException(
            status_code=400,
            detail="Tender PDF text extraction must be Completed before running AI analysis.",
        )

    pages = await repo.get_tender_pages(tender_id)
    if not pages:
        raise HTTPException(
            status_code=400,
            detail="No extracted pages found for this tender.",
        )

    await repo.upsert_analysis(
        tender_id=tender_id,
        status="Processing",
        model_name=settings.gemini_model,
        analysis_version=settings.analysis_version,
        error_message=None,
    )
    Phase5Repository(settings).record_audit_event(
        "TENDER_ANALYSIS_STARTED",
        tender_id,
        {"model_name": settings.gemini_model},
    )

    try:
        payload = await analyze_tender_pages(
            pages=pages,
            settings=settings,
            chunk_runner=chunk_runner,
        )
    except TenderAnalysisError as exc:
        logger.warning("Analysis failed for tender %s: %s", tender_id, exc)
        await repo.upsert_analysis(
            tender_id=tender_id,
            status="Failed",
            model_name=settings.gemini_model,
            analysis_version=settings.analysis_version,
            error_message=str(exc),
        )
        Phase5Repository(settings).record_audit_event(
            "TENDER_ANALYSIS_FAILED",
            tender_id,
            {"error": type(exc).__name__},
        )
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Unexpected analysis error for tender %s: %s", tender_id, type(exc).__name__)
        await repo.upsert_analysis(
            tender_id=tender_id,
            status="Failed",
            model_name=settings.gemini_model,
            analysis_version=settings.analysis_version,
            error_message="Unexpected error during tender analysis.",
        )
        raise HTTPException(
            status_code=500,
            detail="Unexpected error during tender analysis.",
        ) from exc

    saved = await repo.upsert_analysis(
        tender_id=tender_id,
        status="Completed",
        model_name=settings.gemini_model,
        analysis_version=settings.analysis_version,
        overview=payload.overview.model_dump(),
        requirements=[r.model_dump() for r in payload.requirements],
        risks=[r.model_dump() for r in payload.risks],
        limitations=payload.limitations,
        error_message=None,
    )
    Phase5Repository(settings).record_audit_event(
        "TENDER_ANALYSIS_COMPLETED",
        tender_id,
        {"requirement_count": saved["requirement_count"], "risk_count": saved["risk_count"]},
    )
    return {"analysis": saved}


@router.get("/{tender_id}/analysis")
async def get_tender_analysis(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Retrieve persisted structured analysis for a tender."""
    repo = TenderRepository(settings)
    tender = await repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    analysis = await repo.get_analysis(tender_id)
    return {"analysis": analysis}


@router.post("/{tender_id}/match-evidence")
async def match_tender_with_evidence(
    tender_id: str,
    settings: Settings = Depends(get_settings),
    match_runner: Optional[MatchRunner] = Depends(get_match_runner),
) -> Dict[str, Any]:
    """Match Phase 3 tender requirements against Evidence Vault & Company Profile."""
    tender_repo = TenderRepository(settings)
    tender = await tender_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    analysis = await tender_repo.get_analysis(tender_id)
    if not analysis or analysis["status"] != "Completed":
        raise HTTPException(
            status_code=400,
            detail="Tender AI analysis must be Completed before matching evidence.",
        )

    p4_repo = Phase4Repository(settings)
    company_profile = p4_repo.get_company_profile()
    evidence_bundle = p4_repo.list_all_verified_evidence_context()

    p4_repo.upsert_requirement_matches(
        tender_id=tender_id,
        status="Processing",
        model_name=settings.gemini_model,
    )

    try:
        matches, summary = await match_tender_requirements(
            requirements=analysis.get("requirements", []),
            company_profile=company_profile,
            evidence_bundle=evidence_bundle,
            settings=settings,
            runner=match_runner,
        )
    except TenderAnalysisError as exc:
        p4_repo.upsert_requirement_matches(
            tender_id=tender_id,
            status="Failed",
            model_name=settings.gemini_model,
            error_message=str(exc),
        )
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Unexpected matching error for tender %s: %s", tender_id, type(exc).__name__)
        p4_repo.upsert_requirement_matches(
            tender_id=tender_id,
            status="Failed",
            model_name=settings.gemini_model,
            error_message="Unexpected error during requirement matching.",
        )
        raise HTTPException(status_code=500, detail="Unexpected error during requirement matching.") from exc

    saved = p4_repo.upsert_requirement_matches(
        tender_id=tender_id,
        status="Completed",
        model_name=settings.gemini_model,
        summary=summary,
        matches=[m.model_dump() for m in matches],
        error_message=None,
    )
    Phase5Repository(settings).record_audit_event(
        "REQUIREMENT_MATCHING_PERFORMED",
        tender_id,
        {"summary": summary},
    )
    return {"matching": saved}


@router.get("/{tender_id}/matches")
async def get_tender_matches(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Retrieve persisted requirement matching results for a tender."""
    tender_repo = TenderRepository(settings)
    tender = await tender_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    p4_repo = Phase4Repository(settings)
    matching = p4_repo.get_requirement_matches(tender_id)
    return {"matching": matching}

