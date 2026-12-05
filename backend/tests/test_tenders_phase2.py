"""Phase 2 automated tests for tender PDF upload, validation, extraction, and retry."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.core.config import Settings, get_settings
from app.main import app


def _make_text_pdf(page_texts: list[str]) -> bytes:
    """Create a valid PDF in memory with real extractable text on each page."""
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
        resources = DictionaryObject(
            {
                NameObject("/Font"): DictionaryObject(
                    {NameObject("/F1"): font_ref}
                )
            }
        )
        page[NameObject("/Resources")] = resources
        escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1"))
        stream_ref = writer._add_object(stream)
        page[NameObject("/Contents")] = stream_ref

    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def _make_blank_pdf() -> bytes:
    """Create a valid PDF with a single blank page (no extractable text)."""
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path: Path):
    test_settings = Settings(
        environment="test",
        local_data_dir=str(tmp_path / "data"),
        max_upload_size_mb=1,
        supabase_url="",
        supabase_service_role_key="",
    )
    app.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app) as tc:
        yield tc, test_settings
    app.dependency_overrides.clear()


def test_multipage_pdf_upload_and_page_preservation(client):
    tc, test_settings = client
    pdf_bytes = _make_text_pdf(
        [
            "Clause 1: MSME Udyam Certificate required.",
            "Clause 2: Minimum annual turnover INR 2 Crore.",
            "Clause 3: ISO 9001 quality certification.",
        ]
    )

    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("hospital_tender.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Hospital Equipment Tender"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["storage_mode"] == "local_fallback"
    tender = body["tender"]
    assert tender["title"] == "Hospital Equipment Tender"
    assert tender["status"] == "Completed"
    assert tender["page_count"] == 3
    assert tender["extracted_char_count"] > 0

    # Verify original PDF is preserved on disk
    saved_pdf = Path(test_settings.local_data_dir) / "uploads" / tender["storage_path"]
    assert saved_pdf.exists()
    assert saved_pdf.read_bytes() == pdf_bytes

    # Verify detail endpoint preserves 1-indexed page numbers
    detail = tc.get(f"/api/v1/tenders/{tender['id']}")
    assert detail.status_code == 200
    pages = detail.json()["pages"]
    assert [p["page_number"] for p in pages] == [1, 2, 3]
    assert "Udyam" in pages[0]["extracted_text"]
    assert "turnover" in pages[1]["extracted_text"]
    assert "ISO 9001" in pages[2]["extracted_text"]


def test_invalid_file_type_rejected(client):
    tc, _ = client
    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert resp.status_code == 400
    assert "PDF" in resp.json()["detail"]


def test_fake_pdf_extension_without_magic_bytes_rejected(client):
    tc, _ = client
    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("fake.pdf", b"not actually a pdf", "application/pdf")},
    )
    assert resp.status_code == 400
    assert "%PDF-" in resp.json()["detail"]


def test_empty_upload_rejected(client):
    tc, _ = client
    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert resp.status_code == 400
    assert "empty" in resp.json()["detail"].lower()


def test_oversized_upload_rejected(client):
    tc, _ = client
    oversized = b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 64))
    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("huge.pdf", oversized, "application/pdf")},
    )
    assert resp.status_code == 413


def test_blank_pdf_marks_status_failed_and_supports_retry(client):
    tc, _ = client
    blank_pdf = _make_blank_pdf()

    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("scanned.pdf", blank_pdf, "application/pdf")},
    )
    assert resp.status_code == 200
    tender = resp.json()["tender"]
    assert tender["status"] == "Failed"
    assert "No extractable text" in tender["error_message"]

    # Retry should re-run cleanly without crashing and preserve Failed state
    retry_resp = tc.post(f"/api/v1/tenders/{tender['id']}/retry")
    assert retry_resp.status_code == 200
    assert retry_resp.json()["tender"]["status"] == "Failed"


def test_duplicate_filename_never_overwrites_silently(client):
    tc, _ = client
    pdf1 = _make_text_pdf(["First upload content."])
    pdf2 = _make_text_pdf(["Second upload content."])

    r1 = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("same_name.pdf", pdf1, "application/pdf")},
    )
    r2 = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("same_name.pdf", pdf2, "application/pdf")},
    )
    assert r1.status_code == 200 and r2.status_code == 200
    t1 = r1.json()["tender"]
    t2 = r2.json()["tender"]
    assert t1["id"] != t2["id"]
    assert t1["storage_path"] != t2["storage_path"]

    list_resp = tc.get("/api/v1/tenders")
    assert list_resp.status_code == 200
    assert list_resp.json()["counts"]["total"] == 2
    assert list_resp.json()["counts"]["completed"] == 2

