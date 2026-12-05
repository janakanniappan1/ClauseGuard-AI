"""Phase 3 Intelligent Tender Analysis Engine using Google Gemini structured outputs."""

from __future__ import annotations

import asyncio
import re
from typing import Any, Callable, Dict, List, Optional, Tuple

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.tender_analysis import (
    DetectedRisk,
    ExtractedRequirement,
    TenderAnalysisPayload,
    TenderOverview,
)


class TenderAnalysisError(RuntimeError):
    """Base error for tender analysis failures."""

    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.status_code = status_code


class GeminiConfigError(TenderAnalysisError):
    """Raised when GEMINI_API_KEY is missing."""

    def __init__(self, message: str = "AI analysis requires GEMINI_API_KEY configuration on the backend.") -> None:
        super().__init__(message, status_code=503)


class GeminiTimeoutError(TenderAnalysisError):
    """Raised when Gemini API times out."""

    def __init__(self, message: str = "Gemini API request timed out. Please retry.") -> None:
        super().__init__(message, status_code=504)


class GeminiRateLimitError(TenderAnalysisError):
    """Raised when Gemini API rate limit is exceeded."""

    def __init__(self, message: str = "Gemini API rate limit reached. Please retry shortly.") -> None:
        super().__init__(message, status_code=429)


class GeminiAuthError(TenderAnalysisError):
    """Raised when Gemini API authentication fails."""

    def __init__(self, message: str = "Gemini API authentication failed. Check GEMINI_API_KEY.") -> None:
        super().__init__(message, status_code=401)


class AnalysisValidationError(TenderAnalysisError):
    """Raised when Gemini returns invalid JSON, missing fields, or invalid page references."""

    def __init__(self, message: str) -> None:
        super().__init__(message, status_code=502)


GeminiChunkRunner = Callable[[str, str, int], Any]

_SYSTEM_INSTRUCTIONS = """You are ClauseGuard AI, a strict tender compliance analyst for Indian MSMEs.
Analyze ONLY the provided tender page text. Never invent facts, dates, amounts, clause numbers, or page numbers.
Rules:
1. Every requirement MUST reference the exact 1-indexed PDF page_number from the `--- PAGE N ---` header where it appears.
2. Every requirement MUST include an exact verbatim `source_excerpt` copied from that page.
3. Only include `clause_reference` if a clause/section number or heading is explicitly written in the text; otherwise set it to null.
4. Set `needs_human_review` to true if wording is ambiguous, conditional, or refers to missing/external documents.
5. Extract risks for: missing referenced attachments, buyer-added ATC or separate technical specs not included in the text, conflicting dates or amounts, ambiguous eligibility language, unclear MSME/EMD exemptions, or incomplete pages.
6. Never fabricate contents of missing attachments.
7. If a field in `overview` is not explicitly stated in the text, leave it null.
"""


def _normalize_ws(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def _excerpt_matches_page(excerpt: str, page_text: str) -> bool:
    """Verify whether source_excerpt appears on the claimed page (with whitespace normalization)."""
    norm_excerpt = _normalize_ws(excerpt)
    norm_page = _normalize_ws(page_text)
    if not norm_excerpt or not norm_page:
        return False
    if norm_excerpt in norm_page:
        return True
    # Fallback: check if significant words (>= 4 chars) from excerpt appear in order/majority on the page
    words = [w for w in re.findall(r"[a-z0-9]{4,}", norm_excerpt)]
    if len(words) >= 3:
        hits = sum(1 for w in words if w in norm_page)
        return (hits / len(words)) >= 0.75
    return False


def preprocess_and_chunk_pages(
    pages: List[Dict[str, Any]],
    max_chunk_chars: int,
) -> Tuple[List[str], List[str]]:
    """Build page-marked text chunks and detect pre-analysis extraction limitations."""
    limitations: List[str] = []
    low_text_pages: List[int] = []

    for p in pages:
        pno = int(p["page_number"])
        txt = (p.get("extracted_text") or "").strip()
        if len(txt) < 40:
            low_text_pages.append(pno)

    if low_text_pages:
        page_list = ", ".join(str(n) for n in low_text_pages)
        limitations.append(
            f"Pages with minimal or no extractable text (possible scanned images, tables, or diagrams): {page_list}."
        )

    chunks: List[str] = []
    current_parts: List[str] = []
    current_len = 0

    for p in pages:
        pno = int(p["page_number"])
        txt = (p.get("extracted_text") or "").strip()
        block = f"--- PAGE {pno} ---\n{txt or '[NO EXTRACTABLE TEXT ON THIS PAGE]'}\n\n"
        if current_parts and current_len + len(block) > max_chunk_chars:
            chunks.append("".join(current_parts))
            current_parts = [block]
            current_len = len(block)
        else:
            current_parts.append(block)
            current_len += len(block)

    if current_parts:
        chunks.append("".join(current_parts))

    return chunks, limitations


def _default_gemini_runner(prompt: str, model: str, timeout_seconds: int, api_key: str) -> TenderAnalysisPayload:
    """Invoke Google GenAI SDK with Pydantic structured output."""
    try:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_seconds * 1000),
        )
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_SYSTEM_INSTRUCTIONS,
                response_mime_type="application/json",
                response_schema=TenderAnalysisPayload,
                temperature=0.1,
            ),
        )
    except genai_errors.APIError as exc:
        code = getattr(exc, "code", None)
        msg = str(exc).lower()
        if code in (401, 403) or "api_key" in msg or "permission" in msg:
            raise GeminiAuthError() from exc
        if code == 429 or "rate" in msg or "quota" in msg or "resource_exhausted" in msg:
            raise GeminiRateLimitError() from exc
        if code in (408, 504) or "timeout" in msg or "deadline" in msg:
            raise GeminiTimeoutError() from exc
        raise TenderAnalysisError(f"Gemini API error ({code or 'unknown'}): {type(exc).__name__}", status_code=502) from exc
    except TimeoutError as exc:
        raise GeminiTimeoutError() from exc
    except Exception as exc:
        if "timeout" in str(exc).lower():
            raise GeminiTimeoutError() from exc
        raise TenderAnalysisError(f"Unexpected Gemini client error: {type(exc).__name__}", status_code=502) from exc

    if getattr(response, "parsed", None) is not None:
        parsed = response.parsed
        if isinstance(parsed, TenderAnalysisPayload):
            return parsed
        try:
            return TenderAnalysisPayload.model_validate(parsed)
        except ValidationError as exc:
            raise AnalysisValidationError(f"Gemini output failed schema validation: {exc.errors()[0]['msg']}") from exc

    raw_text = getattr(response, "text", None)
    if not raw_text or not str(raw_text).strip():
        raise AnalysisValidationError("Gemini returned an empty response.")

    try:
        return TenderAnalysisPayload.model_validate_json(raw_text)
    except ValidationError as exc:
        raise AnalysisValidationError(f"Gemini JSON failed schema validation: {exc.errors()[0]['msg']}") from exc


def _merge_overview(base: TenderOverview, incoming: TenderOverview) -> TenderOverview:
    data = base.model_dump()
    for field, value in incoming.model_dump().items():
        if not data.get(field) and value:
            data[field] = value
    return TenderOverview.model_validate(data)


def validate_and_merge_payloads(
    payloads: List[TenderAnalysisPayload],
    pages: List[Dict[str, Any]],
    pre_limitations: List[str],
) -> TenderAnalysisPayload:
    """Validate page references, verify source excerpts, and deduplicate across chunks."""
    page_map: Dict[int, str] = {
        int(p["page_number"]): (p.get("extracted_text") or "") for p in pages
    }
    max_page = max(page_map.keys()) if page_map else 0

    merged_overview = TenderOverview()
    seen_req_keys: set[Tuple[Any, ...]] = set()
    seen_risk_keys: set[Tuple[Any, ...]] = set()
    merged_reqs: List[ExtractedRequirement] = []
    merged_risks: List[DetectedRisk] = []
    merged_limitations: List[str] = list(pre_limitations)

    for payload in payloads:
        merged_overview = _merge_overview(merged_overview, payload.overview)

        for lim in payload.limitations:
            clean_lim = lim.strip()
            if clean_lim and clean_lim not in merged_limitations:
                merged_limitations.append(clean_lim)

        for req in payload.requirements:
            if req.page_number < 1 or req.page_number > max_page:
                raise AnalysisValidationError(
                    f"Invalid page reference {req.page_number} for requirement '{req.title}' (valid range: 1-{max_page})."
                )

            dedup_key = (
                req.category,
                _normalize_ws(req.title),
                req.page_number,
            )
            excerpt_key = (req.page_number, _normalize_ws(req.source_excerpt))
            if dedup_key in seen_req_keys or excerpt_key in seen_req_keys:
                continue
            seen_req_keys.add(dedup_key)
            seen_req_keys.add(excerpt_key)

            page_text = page_map.get(req.page_number, "")
            needs_review = req.needs_human_review
            review_reason = req.human_review_reason

            if not _excerpt_matches_page(req.source_excerpt, page_text):
                needs_review = True
                if not review_reason:
                    review_reason = (
                        f"Exact supporting excerpt could not be automatically verified on page {req.page_number}."
                    )

            merged_reqs.append(
                req.model_copy(
                    update={
                        "requirement_id": f"REQ-{len(merged_reqs) + 1:03d}",
                        "needs_human_review": needs_review,
                        "human_review_reason": review_reason,
                    }
                )
            )

        for risk in payload.risks:
            if risk.page_number is not None and (
                risk.page_number < 1 or risk.page_number > max_page
            ):
                raise AnalysisValidationError(
                    f"Invalid page reference {risk.page_number} for risk '{risk.title}' (valid range: 1-{max_page})."
                )

            rkey = (_normalize_ws(risk.title), risk.page_number)
            if rkey in seen_risk_keys:
                continue
            seen_risk_keys.add(rkey)
            merged_risks.append(
                risk.model_copy(update={"risk_id": f"RISK-{len(merged_risks) + 1:03d}"})
            )

    return TenderAnalysisPayload(
        overview=merged_overview,
        requirements=merged_reqs,
        risks=merged_risks,
        limitations=merged_limitations,
    )


async def analyze_tender_pages(
    pages: List[Dict[str, Any]],
    settings: Settings,
    chunk_runner: Optional[GeminiChunkRunner] = None,
) -> TenderAnalysisPayload:
    """Preprocess pages, invoke Gemini per chunk, validate strictly, and merge results."""
    if not pages:
        raise AnalysisValidationError("No extracted pages available to analyze.")

    if chunk_runner is None and not settings.gemini_configured:
        raise GeminiConfigError()

    chunks, pre_limitations = preprocess_and_chunk_pages(
        pages=pages,
        max_chunk_chars=settings.analysis_chunk_max_chars,
    )

    payloads: List[TenderAnalysisPayload] = []
    for idx, chunk_text in enumerate(chunks, start=1):
        prompt = (
            f"Analyze chunk {idx} of {len(chunks)} of the tender document below.\n"
            f"Extract overview metadata, requirements (Eligibility, Financial, Technical, MandatoryDocuments, ImportantDates), "
            f"risks/ambiguities, and any extraction limitations.\n\n"
            f"{chunk_text}"
        )

        if chunk_runner is not None:
            raw_result = chunk_runner(prompt, settings.gemini_model, settings.gemini_timeout_seconds)
            if isinstance(raw_result, TenderAnalysisPayload):
                payload = raw_result
            elif isinstance(raw_result, str):
                try:
                    payload = TenderAnalysisPayload.model_validate_json(raw_result)
                except ValidationError as exc:
                    raise AnalysisValidationError(
                        f"Model JSON failed schema validation: {exc.errors()[0]['msg']}"
                    ) from exc
            elif isinstance(raw_result, dict):
                try:
                    payload = TenderAnalysisPayload.model_validate(raw_result)
                except ValidationError as exc:
                    raise AnalysisValidationError(
                        f"Model response failed schema validation: {exc.errors()[0]['msg']}"
                    ) from exc
            else:
                raise AnalysisValidationError("Unsupported model response type.")
        else:
            payload = await asyncio.to_thread(
                _default_gemini_runner,
                prompt,
                settings.gemini_model,
                settings.gemini_timeout_seconds,
                settings.gemini_api_key,
            )

        payloads.append(payload)

    return validate_and_merge_payloads(payloads, pages, pre_limitations)

