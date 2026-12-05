"""Phase 4 Intelligent Tender Requirement Matching Engine."""

from __future__ import annotations

import asyncio
import json
from typing import Any, Callable, Dict, List, Optional, Tuple

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.phase4 import RequirementMatchItem, RequirementMatchingPayload
from app.services.evidence_analyzer import is_date_expired
from app.services.tender_analyzer import (
    AnalysisValidationError,
    GeminiAuthError,
    GeminiConfigError,
    GeminiRateLimitError,
    GeminiTimeoutError,
    TenderAnalysisError,
)

MatchRunner = Callable[[str, str, int], Any]

_MATCH_SYSTEM_INSTRUCTIONS = """You are ClauseGuard AI, a strict procurement evidence matcher.
Evaluate each tender requirement ONLY against the verified Evidence Vault documents and extracted facts provided.
Rules:
1. Return EXACTLY ONE status per requirement: MATCHED, MISSING, UNCLEAR, NEEDS_HUMAN_REVIEW, or NOT_VERIFIABLE.
2. User-entered Company Profile fields are UNVERIFIED and NEVER count as documentary evidence. Never mark MATCHED based on profile fields alone.
3. Never mark MATCHED merely because a keyword or document category matches; verify facts, company identity, dates, values, and scope.
4. If an evidence document is EXPIRED or flagged for human review, do NOT mark MATCHED — use NEEDS_HUMAN_REVIEW or UNCLEAR and explain why.
5. For every requirement referencing evidence, provide valid `evidence_document_ids`, `evidence_document_names`, `evidence_page_numbers`, and exact `supporting_excerpts`.
6. Do not generate bid-win probability or claim legal compliance.
"""


def _default_match_runner(
    prompt: str, model: str, timeout_seconds: int, api_key: str
) -> RequirementMatchingPayload:
    try:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_seconds * 1000),
        )
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_MATCH_SYSTEM_INSTRUCTIONS,
                response_mime_type="application/json",
                response_schema=RequirementMatchingPayload,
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
        if isinstance(parsed, RequirementMatchingPayload):
            return parsed
        try:
            return RequirementMatchingPayload.model_validate(parsed)
        except ValidationError as exc:
            raise AnalysisValidationError(
                f"Matching output failed schema validation: {exc.errors()[0]['msg']}"
            ) from exc

    raw_text = getattr(response, "text", None)
    if not raw_text or not str(raw_text).strip():
        raise AnalysisValidationError("Gemini returned an empty matching response.")

    try:
        return RequirementMatchingPayload.model_validate_json(raw_text)
    except ValidationError as exc:
        raise AnalysisValidationError(
            f"Matching JSON failed schema validation: {exc.errors()[0]['msg']}"
        ) from exc


def compute_match_summary(matches: List[RequirementMatchItem]) -> Dict[str, int]:
    return {
        "total": len(matches),
        "matched": sum(1 for m in matches if m.match_status == "MATCHED"),
        "missing": sum(1 for m in matches if m.match_status == "MISSING"),
        "unclear": sum(1 for m in matches if m.match_status == "UNCLEAR"),
        "needs_human_review": sum(
            1 for m in matches if m.match_status == "NEEDS_HUMAN_REVIEW"
        ),
        "not_verifiable": sum(
            1 for m in matches if m.match_status == "NOT_VERIFIABLE"
        ),
    }


def validate_and_enforce_matching_rules(
    payload: RequirementMatchingPayload,
    requirements: List[Dict[str, Any]],
    evidence_bundle: List[Dict[str, Any]],
) -> Tuple[List[RequirementMatchItem], Dict[str, int]]:
    """Authoritative backend validation enforcing traceability, expiry, and review flags."""
    doc_by_id: Dict[str, Dict[str, Any]] = {
        item["document"]["id"]: item for item in evidence_bundle
    }
    match_by_req_id: Dict[str, RequirementMatchItem] = {
        m.requirement_id: m for m in payload.matches
    }

    final_matches: List[RequirementMatchItem] = []

    for req in requirements:
        req_id = req["requirement_id"]
        req_title = req["title"]
        req_desc = req.get("description", "")

        m = match_by_req_id.get(req_id)
        if m is None:
            final_matches.append(
                RequirementMatchItem(
                    requirement_id=req_id,
                    requirement_title=req_title,
                    requirement_description=req_desc,
                    match_status="NOT_VERIFIABLE",
                    explanation="Requirement was not evaluated in the model response and requires manual review.",
                    confidence="Low",
                    human_review_reason="Missing evaluation from matching engine.",
                )
            )
            continue

        # Validate referenced evidence document IDs and page numbers
        valid_doc_ids: List[str] = []
        valid_doc_names: List[str] = []
        expired_docs: List[str] = []
        review_docs: List[str] = []

        for did in m.evidence_document_ids:
            if did not in doc_by_id:
                continue
            item = doc_by_id[did]
            doc = item["document"]
            valid_doc_ids.append(did)
            valid_doc_names.append(doc["original_filename"])
            if doc.get("verification_status") == "Expired" or is_date_expired(
                doc.get("expiry_date")
            ):
                expired_docs.append(doc["original_filename"])
            if doc.get("needs_human_review"):
                review_docs.append(doc["original_filename"])

        status = m.match_status
        explanation = m.explanation
        review_reason = m.human_review_reason

        # Rule: Cannot be MATCHED without at least one verified evidence document & excerpt
        if status == "MATCHED" and (not valid_doc_ids or not m.supporting_excerpts):
            status = "UNCLEAR"
            explanation = (
                f"{explanation} (Downgraded from MATCHED: no verifiable evidence document or excerpt was linked.)"
            )

        # Rule: Expired evidence cannot support MATCHED
        if expired_docs and status == "MATCHED":
            status = "NEEDS_HUMAN_REVIEW"
            review_reason = (
                f"Referenced evidence document(s) appear expired: {', '.join(expired_docs)}."
            )
            explanation = f"{explanation} However, {review_reason}"

        # Rule: Evidence flagged for human review cannot silently pass as MATCHED
        if review_docs and status == "MATCHED":
            status = "NEEDS_HUMAN_REVIEW"
            review_reason = (
                f"Referenced evidence document(s) are flagged for human review: {', '.join(review_docs)}."
            )
            explanation = f"{explanation} ({review_reason})"

        if status == "NEEDS_HUMAN_REVIEW" and not review_reason:
            review_reason = "Manual verification required based on available evidence."

        # Validate page numbers against max page of referenced docs
        max_allowed_page = max(
            (doc_by_id[did]["document"].get("page_count", 1) for did in valid_doc_ids),
            default=0,
        )
        valid_pages = [
            p for p in m.evidence_page_numbers if isinstance(p, int) and 1 <= p <= max_allowed_page
        ]

        final_matches.append(
            RequirementMatchItem(
                requirement_id=req_id,
                requirement_title=req_title,
                requirement_description=req_desc,
                match_status=status,
                explanation=explanation,
                evidence_document_ids=valid_doc_ids,
                evidence_document_names=valid_doc_names,
                evidence_page_numbers=valid_pages,
                supporting_excerpts=m.supporting_excerpts if valid_doc_ids else [],
                confidence=m.confidence,
                human_review_reason=review_reason,
            )
        )

    return final_matches, compute_match_summary(final_matches)


async def match_tender_requirements(
    requirements: List[Dict[str, Any]],
    company_profile: Optional[Dict[str, Any]],
    evidence_bundle: List[Dict[str, Any]],
    settings: Settings,
    runner: Optional[MatchRunner] = None,
) -> Tuple[List[RequirementMatchItem], Dict[str, int]]:
    """Evaluate tender requirements against Evidence Vault and Company Profile."""
    if not requirements:
        return [], compute_match_summary([])

    # Deterministic short-circuit: if zero evidence documents exist in Evidence Vault,
    # all requirements are MISSING (user-entered profile alone never proves compliance).
    if not evidence_bundle:
        missing_items = [
            RequirementMatchItem(
                requirement_id=req["requirement_id"],
                requirement_title=req["title"],
                requirement_description=req.get("description", ""),
                match_status="MISSING",
                explanation=(
                    "No supporting documents have been uploaded and processed in the Evidence Vault yet."
                    + (
                        " Note: User-entered Company Profile fields exist but are unverified documentary evidence."
                        if company_profile
                        else ""
                    )
                ),
                confidence="High",
            )
            for req in requirements
        ]
        return missing_items, compute_match_summary(missing_items)

    if runner is None and not settings.gemini_configured:
        raise GeminiConfigError()

    evidence_summary_for_prompt = []
    for item in evidence_bundle:
        doc = item["document"]
        facts = item.get("facts")
        pages = item.get("pages", [])
        evidence_summary_for_prompt.append(
            {
                "document_id": doc["id"],
                "filename": doc["original_filename"],
                "category": doc["document_category"],
                "verification_status": doc["verification_status"],
                "needs_human_review": doc["needs_human_review"],
                "issue_date": doc.get("issue_date"),
                "expiry_date": doc.get("expiry_date"),
                "extracted_facts": facts.get("facts", []) if facts else [],
                "page_snippets": [
                    {
                        "page_number": p["page_number"],
                        "text": (p.get("extracted_text") or "")[:1500],
                    }
                    for p in pages
                ],
            }
        )

    prompt = (
        "Evaluate each tender requirement below against the Evidence Vault documents.\n"
        "Remember: Company Profile is user-entered & UNVERIFIED; only Evidence Vault documents count as documentary proof.\n\n"
        f"TENDER REQUIREMENTS:\n{json.dumps(requirements, indent=2)}\n\n"
        f"COMPANY PROFILE (USER-ENTERED / UNVERIFIED):\n{json.dumps(company_profile or {}, indent=2)}\n\n"
        f"EVIDENCE VAULT DOCUMENTS:\n{json.dumps(evidence_summary_for_prompt, indent=2)}\n"
    )

    if runner is not None:
        raw = runner(prompt, settings.gemini_model, settings.gemini_timeout_seconds)
        if isinstance(raw, RequirementMatchingPayload):
            payload = raw
        elif isinstance(raw, str):
            try:
                payload = RequirementMatchingPayload.model_validate_json(raw)
            except ValidationError as exc:
                raise AnalysisValidationError(
                    f"Matching JSON failed schema validation: {exc.errors()[0]['msg']}"
                ) from exc
        elif isinstance(raw, dict):
            try:
                payload = RequirementMatchingPayload.model_validate(raw)
            except ValidationError as exc:
                raise AnalysisValidationError(
                    f"Matching response failed schema validation: {exc.errors()[0]['msg']}"
                ) from exc
        else:
            raise AnalysisValidationError("Unsupported matching response type.")
    else:
        payload = await asyncio.to_thread(
            _default_match_runner,
            prompt,
            settings.gemini_model,
            settings.gemini_timeout_seconds,
            settings.gemini_api_key,
        )

    return validate_and_enforce_matching_rules(payload, requirements, evidence_bundle)

