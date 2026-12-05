"""ClauseGuard AI FastAPI application entrypoint."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import router as v1_router
from app.core.config import get_settings
from app.core.logging import configure_logging

settings = get_settings()
logger = configure_logging(settings.log_level)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Log startup and shutdown without exposing sensitive config values."""
    logger.info(
        "Starting ClauseGuard AI backend (env=%s, cors_origin=%s)",
        settings.environment,
        settings.frontend_origin,
    )
    yield
    logger.info("Shutting down ClauseGuard AI backend")


app = FastAPI(
    title="ClauseGuard AI API",
    description="Backend foundation for ClauseGuard AI Tender Evidence Intelligence.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Return a clean, non-leaky JSON error response for unexpected errors."""
    logger.error("Unhandled error on %s %s: %s", request.method, request.url.path, type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={
            "error": "internal_server_error",
            "message": "An unexpected server error occurred.",
        },
    )


@app.get("/health", tags=["health"])
async def health_check() -> dict:
    """Liveness check endpoint."""
    return {
        "status": "ok",
        "service": "clauseguard-ai-backend",
        "version": "0.1.0",
    }


app.include_router(v1_router)

