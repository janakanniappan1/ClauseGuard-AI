"""PDF validation and page-preserving text extraction service."""

from __future__ import annotations

import io
import re
from dataclasses import dataclass
from typing import List

from pypdf import PdfReader


class PdfValidationError(ValueError):
    """Raised when an uploaded file fails PDF validation."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


class PdfExtractionError(RuntimeError):
    """Raised when a valid PDF cannot yield usable text."""


@dataclass(frozen=True)
class ExtractedPage:
    """Extracted text for a single 1-indexed PDF page."""

    page_number: int
    text: str
    char_count: int


@dataclass(frozen=True)
class PdfExtractionResult:
    """Result of extracting text across all pages of a PDF."""

    page_count: int
    total_char_count: int
    pages: List[ExtractedPage]


def sanitize_filename(filename: str) -> str:
    """Return a filesystem- and storage-safe PDF filename."""
    base = filename.strip().replace("\\", "/").split("/")[-1]
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    if not safe:
        safe = "tender.pdf"
    if not safe.lower().endswith(".pdf"):
        safe = f"{safe}.pdf"
    return safe


def validate_pdf_upload(
    filename: str | None,
    content_type: str | None,
    data: bytes,
    max_size_bytes: int,
) -> str:
    """Validate file type, size, non-empty body, and PDF magic header."""
    if not filename or not filename.strip():
        raise PdfValidationError("A PDF filename is required.", status_code=400)

    if not filename.lower().endswith(".pdf"):
        raise PdfValidationError(
            "Only PDF files (.pdf) are accepted.",
            status_code=400,
        )

    allowed_types = {"application/pdf", "application/x-pdf", "application/octet-stream", ""}
    normalized_type = (content_type or "").split(";")[0].strip().lower()
    if normalized_type not in allowed_types:
        raise PdfValidationError(
            f"Unsupported content type '{normalized_type}'. Only PDF files are accepted.",
            status_code=400,
        )

    if len(data) == 0:
        raise PdfValidationError(
            "Uploaded file is empty (0 bytes).",
            status_code=400,
        )

    if len(data) > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise PdfValidationError(
            f"File exceeds the maximum allowed size of {max_mb} MB.",
            status_code=413,
        )

    # Check PDF magic signature within the first 1024 bytes (allows leading BOM/whitespace)
    header_window = data[:1024]
    if b"%PDF-" not in header_window:
        raise PdfValidationError(
            "Invalid PDF file: missing %PDF- header signature.",
            status_code=400,
        )

    return sanitize_filename(filename)


def extract_pdf_pages(data: bytes) -> PdfExtractionResult:
    """Extract text page-by-page from PDF bytes while preserving 1-based page numbers."""
    try:
        reader = PdfReader(io.BytesIO(data), strict=False)
    except Exception as exc:
        raise PdfExtractionError(
            f"Unable to open PDF document: {type(exc).__name__}"
        ) from exc

    if reader.is_encrypted:
        try:
            decrypt_result = reader.decrypt("")
            if decrypt_result == 0:
                raise PdfExtractionError(
                    "PDF is password-protected and cannot be processed."
                )
        except PdfExtractionError:
            raise
        except Exception as exc:
            raise PdfExtractionError(
                "PDF is encrypted and could not be decrypted."
            ) from exc

    num_pages = len(reader.pages)
    if num_pages == 0:
        raise PdfExtractionError("PDF contains 0 pages.")

    pages: List[ExtractedPage] = []
    total_chars = 0

    for idx, page in enumerate(reader.pages, start=1):
        try:
            raw_text = page.extract_text() or ""
        except Exception:
            raw_text = ""
        cleaned = raw_text.strip()
        char_count = len(cleaned)
        total_chars += char_count
        pages.append(
            ExtractedPage(
                page_number=idx,
                text=cleaned,
                char_count=char_count,
            )
        )

    if total_chars == 0:
        raise PdfExtractionError(
            "No extractable text found in PDF. Scanned or image-only PDFs require OCR (not enabled in Phase 2)."
        )

    return PdfExtractionResult(
        page_count=num_pages,
        total_char_count=total_chars,
        pages=pages,
    )

