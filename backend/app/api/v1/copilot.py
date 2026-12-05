"""Phase 5 Grounded AI Tender Copilot API endpoints."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException

from app.core.config import Settings, get_settings
from app.schemas.phase5 import CopilotQuestionRequest
from app.services.phase4_repository import Phase4Repository
from app.services.phase5_repository import Phase5Repository
from app.services.tender_analyzer import TenderAnalysisError
from app.services.tender_copilot import CopilotRunner, ask_tender_copilot
from app.services.tender_repository import TenderRepository

logger = logging.getLogger("clauseguard.copilot")

router = APIRouter(prefix="/tenders/{tender_id}/copilot", tags=["copilot"])


def get_copilot_runner() -> Optional[CopilotRunner]:
    """Dependency hook allowing tests to inject a mocked Gemini copilot runner."""
    return None


@router.get("")
async def get_copilot_conversation(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Return conversation history for a tender."""
    t_repo = TenderRepository(settings)
    tender = await t_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    p5_repo = Phase5Repository(settings)
    messages = p5_repo.list_messages(tender_id)
    return {"tender_id": tender_id, "messages": messages}


@router.post("/ask")
async def ask_copilot(
    tender_id: str,
    body: CopilotQuestionRequest,
    settings: Settings = Depends(get_settings),
    runner: Optional[CopilotRunner] = Depends(get_copilot_runner),
) -> Dict[str, Any]:
    """Submit a question to the grounded AI Tender Copilot and persist conversation."""
    t_repo = TenderRepository(settings)
    tender = await t_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    tender_pages = await t_repo.get_tender_pages(tender_id)
    tender_analysis = await t_repo.get_analysis(tender_id)

    p4_repo = Phase4Repository(settings)
    company_profile = p4_repo.get_company_profile()
    evidence_bundle = p4_repo.list_all_verified_evidence_context()
    matching = p4_repo.get_requirement_matches(tender_id)

    p5_repo = Phase5Repository(settings)
    conv = p5_repo.get_or_create_conversation(tender_id)
    history = p5_repo.list_messages(tender_id)

    p5_repo.record_audit_event(
        "AI_COPILOT_QUESTION_SUBMITTED",
        tender_id,
        {"question_length": len(body.question.strip())},
    )

    try:
        response_payload = await ask_tender_copilot(
            question=body.question,
            tender=tender,
            tender_pages=tender_pages,
            tender_analysis=tender_analysis,
            company_profile=company_profile,
            evidence_bundle=evidence_bundle,
            matching=matching,
            history=history,
            settings=settings,
            runner=runner,
        )
    except TenderAnalysisError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Unexpected copilot error for tender %s: %s", tender_id, type(exc).__name__)
        raise HTTPException(status_code=500, detail="Unexpected error in AI Copilot.") from exc

    user_msg = p5_repo.add_message(
        conversation_id=conv["id"],
        role="user",
        content=body.question.strip(),
    )
    assistant_msg = p5_repo.add_message(
        conversation_id=conv["id"],
        role="assistant",
        content=response_payload.answer,
        source_references=[r.model_dump() for r in response_payload.source_references],
        confidence=response_payload.confidence,
        needs_human_review=response_payload.needs_human_review,
        human_review_reason=response_payload.human_review_reason,
        model_name=settings.gemini_model,
    )

    return {
        "user_message": user_msg,
        "assistant_message": assistant_msg,
    }


@router.delete("")
async def clear_copilot_conversation(
    tender_id: str,
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    """Clear conversation history for a tender."""
    t_repo = TenderRepository(settings)
    tender = await t_repo.get_tender(tender_id)
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found.")

    p5_repo = Phase5Repository(settings)
    cleared = p5_repo.clear_conversation(tender_id)
    return {"cleared": cleared, "tender_id": tender_id}

