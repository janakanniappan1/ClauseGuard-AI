"""API v1 router for ClauseGuard AI."""

from fastapi import APIRouter, Depends

from app.api.v1.company_profile import router as company_profile_router
from app.api.v1.copilot import router as copilot_router
from app.api.v1.evidence import router as evidence_router
from app.api.v1.reports import router as reports_router
from app.api.v1.tenders import router as tenders_router
from app.core.config import Settings, get_settings

router = APIRouter(prefix="/api/v1", tags=["v1"])
router.include_router(tenders_router)
router.include_router(company_profile_router)
router.include_router(evidence_router)
router.include_router(copilot_router)
router.include_router(reports_router)


@router.get("/status")
async def get_api_status(settings: Settings = Depends(get_settings)) -> dict:
    """Return non-sensitive service readiness and phase status."""
    return {
        "status": "operational",
        "service": "clauseguard-ai-backend",
        "phase": "phase-5-copilot-reports",
        "environment": settings.environment,
        "storage_mode": "supabase" if settings.supabase_configured else "local_fallback",
        "integrations": {
            "supabase_configured": settings.supabase_configured,
            "gemini_configured": settings.gemini_configured,
            "gemini_model": settings.gemini_model,
        },
    }
