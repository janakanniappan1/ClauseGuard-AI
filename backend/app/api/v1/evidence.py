"""Evidence Vault API endpoints (Phase 4)."""

from __future__ import annotations

import io
import logging
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.core.config import Settings, get_settings
from app.schemas.phase4 import EVIDENCE_CATEGORIES, EvidenceCategory
from app.services.evidence_analyzer import (
    EvidenceChunkRunner,
    analyze_evidence_document,
)
from app.services.pdf_processor import (
    PdfExtractionError,
    PdfValidationError,
    extract_pdf_pages,
    validate_pdf_upload,
)
from app.services.phase4_repository import Phase4Repository
from app.services.phase5_repository import Phase5Repository
from app.services.storage_service import StorageConflictError, StorageService
from app.services.tender_analyzer import TenderAnalysisError

logger = logging.getLogger("clauseguard.evidence")

router = APIRouter(prefix="/evidence", tags=["evidence"])


def get_evidence_runner() -> Optional[EvidenceChunkRunner]:
    """Dependency hook allowing tests to inject a mocked Gemini runner."""
    return None


def _make_synthetic_pdf(page_texts: list[str]) -> bytes:
    writer = PdfWriter()
    for text in page_texts:
        page = writer.add_blank_page(width=612, height=792)
        font_dict = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        font_ref = writer._add_object(font_dict)
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_ref})}
        )
        escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 11 Tf 56 720 Td ({escaped}) Tj ET".encode("latin-1"))
        page[NameObject("/Contents")] = writer._add_object(stream)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


@router.post("/upload")
async def upload_evidence_pdf(
    file: UploadFile = File(...),
    document_category: EvidenceCategory = Form(...),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Validate, store original PDF safely, and extract page-level text."""
    if document_category not in EVIDENCE_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid document category.")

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

    document_id = str(uuid.uuid4())
    storage = StorageService(settings)
    repo = Phase4Repository(settings)

    try:
        storage_path = await storage.save_original_evidence_pdf(
            document_id=document_id,
            safe_filename=safe_filename,
            data=raw_bytes,
        )
    except StorageConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Evidence storage failure: %s", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Failed to store original evidence PDF.",
        ) from exc

    repo.create_evidence_document(
        document_id=document_id,
        original_filename=file.filename or safe_filename,
        document_category=document_category,
        storage_path=storage_path,
        file_size_bytes=len(raw_bytes),
    )

    repo.update_evidence_processing(document_id, "Processing", error_message=None)
    try:
        result = extract_pdf_pages(raw_bytes)
        repo.replace_evidence_pages(document_id, result.pages)
        doc = repo.update_evidence_processing(
            document_id,
            "Completed",
            page_count=result.page_count,
            extracted_char_count=result.total_char_count,
            error_message=None,
        )
        Phase5Repository(settings).record_audit_event(
            "EVIDENCE_UPLOADED",
            document_id,
            {"category": document_category, "page_count": result.page_count},
        )
    except PdfExtractionError as exc:
        doc = repo.update_evidence_processing(
            document_id,
            "Failed",
            page_count=0,
            extracted_char_count=0,
            error_message=str(exc),
        )
    except Exception as exc:
        logger.error("Unexpected evidence extraction error: %s", type(exc).__name__)
        doc = repo.update_evidence_processing(
            document_id,
            "Failed",
            error_message="Unexpected error while extracting PDF text.",
        )

    return {"document": doc}


@router.get("")
async def list_evidence_documents(
    category: Optional[str] = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """List Evidence Vault documents with optional category filtering."""
    repo = Phase4Repository(settings)
    docs = repo.list_evidence_documents(category=category)
    return {
        "documents": docs,
        "categories": list(EVIDENCE_CATEGORIES),
    }


@router.get("/{document_id}")
async def get_evidence_detail(
    document_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Return evidence metadata, extracted pages, and extracted facts."""
    repo = Phase4Repository(settings)
    doc = repo.get_evidence_document(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Evidence document not found.")

    pages = repo.get_evidence_pages(document_id)
    facts = repo.get_evidence_facts(document_id)
    return {
        "document": doc,
        "pages": pages,
        "analysis": facts,
    }


@router.delete("/{document_id}")
async def delete_evidence_document(
    document_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Delete an Evidence Vault document and its stored original PDF."""
    repo = Phase4Repository(settings)
    storage = StorageService(settings)

    storage_path = repo.get_evidence_storage_path(document_id)
    if storage_path is None:
        raise HTTPException(status_code=404, detail="Evidence document not found.")

    repo.delete_evidence_document(document_id)
    await storage.delete_pdf(storage_path)
    return {"deleted": True, "document_id": document_id}


@router.post("/{document_id}/analyze")
async def analyze_evidence(
    document_id: str,
    settings: Settings = Depends(get_settings),
    runner: Optional[EvidenceChunkRunner] = Depends(get_evidence_runner),
) -> Dict[str, Any]:
    """Analyze an Evidence Vault document using Gemini structured output."""
    repo = Phase4Repository(settings)
    doc = repo.get_evidence_document(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Evidence document not found.")

    if doc["processing_status"] != "Completed":
        raise HTTPException(
            status_code=400,
            detail="Evidence PDF text extraction must be Completed before AI analysis.",
        )

    pages = repo.get_evidence_pages(document_id)
    if not pages:
        raise HTTPException(status_code=400, detail="No extracted pages found.")

    repo.upsert_evidence_facts(
        document_id=document_id,
        analysis_status="Processing",
        model_name=settings.gemini_model,
    )

    try:
        payload, verification_status, needs_review = await analyze_evidence_document(
            document_id=document_id,
            document_category=doc["document_category"],
            pages=pages,
            settings=settings,
            runner=runner,
        )
    except TenderAnalysisError as exc:
        repo.upsert_evidence_facts(
            document_id=document_id,
            analysis_status="Failed",
            model_name=settings.gemini_model,
            error_message=str(exc),
        )
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Unexpected evidence analysis error: %s", type(exc).__name__)
        repo.upsert_evidence_facts(
            document_id=document_id,
            analysis_status="Failed",
            model_name=settings.gemini_model,
            error_message="Unexpected error during evidence analysis.",
        )
        raise HTTPException(status_code=500, detail="Unexpected error during evidence analysis.") from exc

    saved_facts = repo.upsert_evidence_facts(
        document_id=document_id,
        analysis_status="Completed",
        model_name=settings.gemini_model,
        detected_document_type=payload.detected_document_type,
        company_name=payload.company_name,
        registration_details=payload.registration_details,
        issue_date=payload.issue_date,
        expiry_date=payload.expiry_date,
        relevant_experience=payload.relevant_experience,
        work_order_value=payload.work_order_value,
        project_completion_info=payload.project_completion_info,
        facts=[f.model_dump() for f in payload.facts],
        error_message=None,
    )
    updated_doc = repo.update_evidence_verification(
        document_id=document_id,
        verification_status=verification_status,
        needs_human_review=needs_review,
        issue_date=payload.issue_date,
        expiry_date=payload.expiry_date,
    )
    Phase5Repository(settings).record_audit_event(
        "EVIDENCE_ANALYZED",
        document_id,
        {"verification_status": verification_status, "needs_human_review": needs_review},
    )
    return {
        "document": updated_doc,
        "analysis": saved_facts,
    }


@router.post("/demo-seed")
async def seed_demo_evidence(
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Create clearly-labelled DEMO SAMPLE synthetic PDFs in Evidence Vault."""
    repo = Phase4Repository(settings)
    storage = StorageService(settings)

    samples = [
        (
            "demo_udyam_certificate.pdf",
            "MSME/Udyam Certificate",
            [
                "DEMO SAMPLE DOCUMENT: Udyam Registration Certificate. Enterprise: Cartford MedTech Supplies Pvt. Ltd. Udyam Reg: UDYAM-KR-03-0001234. Issued: 2022-04-10. Category: Micro/Small Enterprise (Hospital Furniture Manufacturing)."
            ],
        ),
        (
            "demo_expired_iso_certificate.pdf",
            "Other Supporting Documents",
            [
                "DEMO SAMPLE DOCUMENT: ISO 9001:2015 Quality Certificate. Company: Cartford MedTech Supplies Pvt. Ltd. Issue Date: 2021-01-15. Expiry Date: 2024-01-14 (EXPIRED DEMO SAMPLE)."
            ],
        ),
        (
            "demo_experience_letter_unclear.pdf",
            "Experience Certificates",
            [
                "DEMO SAMPLE DOCUMENT: Supply Experience Note. Supplied ward furniture items to District Clinic. Duration and contract value not clearly specified in this draft copy."
            ],
        ),
    ]

    created_docs = []
    for filename, category, pages_txt in samples:
        pdf_bytes = _make_synthetic_pdf(pages_txt)
        doc_id = str(uuid.uuid4())
        storage_path = await storage.save_original_evidence_pdf(
            document_id=doc_id,
            safe_filename=filename,
            data=pdf_bytes,
        )
        repo.create_evidence_document(
            document_id=doc_id,
            original_filename=filename,
            document_category=category,
            storage_path=storage_path,
            file_size_bytes=len(pdf_bytes),
            is_demo_sample=True,
        )
        result = extract_pdf_pages(pdf_bytes)
        repo.replace_evidence_pages(doc_id, result.pages)
        doc = repo.update_evidence_processing(
            doc_id,
            "Completed",
            page_count=result.page_count,
            extracted_char_count=result.total_char_count,
        )
        created_docs.append(doc)

    return {"documents": created_docs}

