"""Phase 4 Evidence Vault PDF analysis using Gemini structured outputs."""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime
from typing import Any, Callable, Dict, List, Optional, Tuple

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.phase4 import EvidenceAnalysisPayload, EvidenceFact
from app.services.tender_analyzer import (
    AnalysisValidationError,
    GeminiAuthError,
    GeminiConfigError,
    GeminiRateLimitError,
    GeminiTimeoutError,
    TenderAnalysisError,
    _excerpt_matches_page,
)

logger = logging.getLogger("clauseguard.evidence_analyzer")

EvidenceChunkRunner = Callable[[str, str, int], Any]

_EVIDENCE_SYSTEM_INSTRUCTIONS = """You are ClauseGuard AI, a strict documentary evidence auditor.
Analyze ONLY the provided company supporting document page text.
Rules:
1. Extract document type, company/entity name, registration/certificate details, issue date, expiry date, relevant experience, work order value, and project completion info ONLY if explicitly written in the text.
2. If a field is absent, return null. Never invent dates, registration numbers, values, or company names.
3. For dates, use YYYY-MM-DD when unambiguous, or the exact date string written in the text.
4. Every extracted fact MUST include the exact 1-indexed `page_number` and a verbatim `source_excerpt` copied from that page.
5. Set `needs_human_review` to true if any text is ambiguous, partially readable, or contradictory.
"""


def is_date_expired(date_str: Optional[str], today: Optional[date] = None) -> bool:
    """Return True only when an explicit ISO/standard date is parsed and strictly before today."""
    if not date_str or not date_str.strip():
        return False
    ref_today = today or date.today()
    cleaned = date_str.strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            parsed = datetime.strptime(cleaned, fmt).date()
            return parsed < ref_today
        except ValueError:
            continue
    return False


def _default_evidence_runner(
    prompt: str, model: str, timeout_seconds: int, api_key: str
) -> EvidenceAnalysisPayload:
    try:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_seconds * 1000),
        )
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_EVIDENCE_SYSTEM_INSTRUCTIONS,
                response_mime_type="application/json",
                response_schema=EvidenceAnalysisPayload,
                temperature=0.1,
            ),
        )
    except genai_errors.APIError as exc:
        code = getattr(exc, "code", None)
        rpc_status = getattr(exc, "status", None)
        raw_message = getattr(exc, "message", None) or str(exc)
        logger.error(
            "Gemini APIError during evidence analysis | model=%s | exception=%s | code=%s | status=%s | message=%s",
            model,
            type(exc).__name__,
            code,
            rpc_status,
            str(raw_message)[:300],
        )
        msg = str(exc).lower()
        if code in (401, 403) or "api_key" in msg or "permission" in msg:
            raise GeminiAuthError() from exc
        if code == 429 or "rate" in msg or "quota" in msg or "resource_exhausted" in msg:
            raise GeminiRateLimitError() from exc
        if code in (408, 504) or "timeout" in msg or "deadline" in msg:
            raise GeminiTimeoutError() from exc
        raise TenderAnalysisError(
            f"Gemini API error ({code or 'unknown'}): {type(exc).__name__}",
            status_code=502,
        ) from exc
    except TimeoutError as exc:
        raise GeminiTimeoutError() from exc
    except Exception as exc:
        if "timeout" in str(exc).lower():
            raise GeminiTimeoutError() from exc
        raise TenderAnalysisError(
            f"Unexpected Gemini client error: {type(exc).__name__}",
            status_code=502,
        ) from exc

    if getattr(response, "parsed", None) is not None:
        parsed = response.parsed
        if isinstance(parsed, EvidenceAnalysisPayload):
            return parsed
        try:
            return EvidenceAnalysisPayload.model_validate(parsed)
        except ValidationError as exc:
            raise AnalysisValidationError(
                f"Evidence output failed schema validation: {exc.errors()[0]['msg']}"
            ) from exc

    raw_text = getattr(response, "text", None)
    if not raw_text or not str(raw_text).strip():
        raise AnalysisValidationError("Gemini returned an empty evidence response.")

    try:
        return EvidenceAnalysisPayload.model_validate_json(raw_text)
    except ValidationError as exc:
        raise AnalysisValidationError(
            f"Evidence JSON failed schema validation: {exc.errors()[0]['msg']}"
        ) from exc


def validate_evidence_payload(
    payload: EvidenceAnalysisPayload,
    document_id: str,
    pages: List[Dict[str, Any]],
) -> Tuple[EvidenceAnalysisPayload, str, bool]:
    """Validate page numbers and source excerpts; compute verification_status and review flag."""
    page_map: Dict[int, str] = {
        int(p["page_number"]): (p.get("extracted_text") or "") for p in pages
    }
    max_page = max(page_map.keys()) if page_map else 0

    validated_facts: List[EvidenceFact] = []
    any_review = False

    for idx, fact in enumerate(payload.facts, start=1):
        if fact.page_number < 1 or fact.page_number > max_page:
            raise AnalysisValidationError(
                f"Invalid page reference {fact.page_number} for evidence fact '{fact.fact_description}' (valid range: 1-{max_page})."
            )

        page_text = page_map.get(fact.page_number, "")
        needs_review = fact.needs_human_review
        review_reason = fact.human_review_reason

        if not _excerpt_matches_page(fact.source_excerpt, page_text):
            needs_review = True
            if not review_reason:
                review_reason = (
                    f"Supporting excerpt could not be verified on page {fact.page_number}."
                )

        if needs_review:
            any_review = True

        validated_facts.append(
            fact.model_copy(
                update={
                    "fact_id": f"FACT-{idx:03d}",
                    "document_id": document_id,
                    "needs_human_review": needs_review,
                    "human_review_reason": review_reason,
                }
            )
        )

    expired = is_date_expired(payload.expiry_date)
    if expired:
        verification_status = "Expired"
        any_review = True
    elif any_review:
        verification_status = "NeedsReview"
    else:
        verification_status = "Verified"

    validated_payload = payload.model_copy(update={"facts": validated_facts})
    return validated_payload, verification_status, any_review


async def analyze_evidence_document(
    document_id: str,
    document_category: str,
    pages: List[Dict[str, Any]],
    settings: Settings,
    runner: Optional[EvidenceChunkRunner] = None,
) -> Tuple[EvidenceAnalysisPayload, str, bool]:
    """Run Gemini structured extraction on an Evidence Vault document."""
    if not pages:
        raise AnalysisValidationError("No extracted pages available for this evidence document.")

    if runner is None and not settings.gemini_configured:
        raise GeminiConfigError()

    blocks = []
    for p in pages:
        pno = int(p["page_number"])
        txt = (p.get("extracted_text") or "").strip()
        blocks.append(f"--- PAGE {pno} ---\n{txt or '[NO EXTRACTABLE TEXT ON THIS PAGE]'}\n")

    prompt = (
        f"Analyze this company supporting document (declared category: {document_category}).\n"
        f"Extract all factual details and supporting facts with exact page numbers and verbatim excerpts.\n\n"
        + "\n".join(blocks)
    )

    if runner is not None:
        raw = runner(prompt, settings.gemini_model, settings.gemini_timeout_seconds)
        if isinstance(raw, EvidenceAnalysisPayload):
            payload = raw
        elif isinstance(raw, str):
            try:
                payload = EvidenceAnalysisPayload.model_validate_json(raw)
            except ValidationError as exc:
                raise AnalysisValidationError(
                    f"Evidence JSON failed schema validation: {exc.errors()[0]['msg']}"
                ) from exc
        elif isinstance(raw, dict):
            try:
                payload = EvidenceAnalysisPayload.model_validate(raw)
            except ValidationError as exc:
                raise AnalysisValidationError(
                    f"Evidence response failed schema validation: {exc.errors()[0]['msg']}"
                ) from exc
        else:
            raise AnalysisValidationError("Unsupported evidence model response type.")
    else:
        payload = await asyncio.to_thread(
            _default_evidence_runner,
            prompt,
            settings.gemini_model,
            settings.gemini_timeout_seconds,
            settings.gemini_api_key,
        )

    return validate_evidence_payload(payload, document_id, pages)

