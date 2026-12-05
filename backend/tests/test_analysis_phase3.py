"""Phase 3 automated tests for Intelligent Tender Analysis Engine."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.api.v1.tenders import get_gemini_chunk_runner
from app.core.config import Settings, get_settings
from app.main import app
from app.services.tender_analyzer import GeminiTimeoutError


def _make_text_pdf(page_texts: list[str]) -> bytes:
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
        stream.set_data(f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1"))
        page[NameObject("/Contents")] = writer._add_object(stream)

    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


@pytest.fixture()
def test_env(tmp_path: Path):
    test_settings = Settings(
        environment="test",
        local_data_dir=str(tmp_path / "data"),
        max_upload_size_mb=5,
        gemini_api_key="test-key-not-real",
        gemini_model="gemini-3.8-flash",
        analysis_chunk_max_chars=24000,
    )
    app.dependency_overrides[get_settings] = lambda: test_settings
    yield test_settings
    app.dependency_overrides.clear()


def _upload_sample_tender(tc: TestClient, pages: list[str]) -> str:
    pdf_bytes = _make_text_pdf(pages)
    resp = tc.post(
        "/api/v1/tenders/upload",
        files={"file": ("sample_tender.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Sample GeM Tender"},
    )
    assert resp.status_code == 200
    return resp.json()["tender"]["id"]


def test_successful_mocked_analysis_persistence_and_traceability(test_env):
    def mock_runner(_prompt: str, _model: str, _timeout: int):
        return {
            "overview": {
                "tender_title": "Supply of Hospital Furniture",
                "tender_reference_id": "GEM/2026/B/1001",
                "issuing_organisation": "State Health Department",
                "submission_deadline": "2026-12-20 17:00",
            },
            "requirements": [
                {
                    "requirement_id": "REQ-1",
                    "category": "Eligibility",
                    "title": "MSME Udyam Registration",
                    "description": "Bidder must hold valid Udyam registration.",
                    "source_excerpt": "MSME Udyam Registration mandatory",
                    "page_number": 1,
                    "clause_reference": "Clause 1.1",
                    "classification": "Mandatory",
                    "confidence": "High",
                    "needs_human_review": False,
                },
                {
                    "requirement_id": "REQ-2",
                    "category": "Financial",
                    "title": "EMD Deposit",
                    "description": "EMD of INR 50,000 required unless MSME exempt.",
                    "source_excerpt": "Text not actually on page two",
                    "page_number": 2,
                    "clause_reference": None,
                    "classification": "Conditional",
                    "confidence": "Medium",
                    "needs_human_review": False,
                },
            ],
            "risks": [
                {
                    "risk_id": "R-1",
                    "title": "Missing Buyer ATC Attachment",
                    "severity": "High",
                    "explanation": "Tender references Buyer-Added ATC document not included in uploaded PDF.",
                    "page_number": 2,
                    "clause_reference": "Section 4",
                    "suggested_action": "Download the Buyer ATC PDF from the GeM portal.",
                },
                {
                    "risk_id": "R-2",
                    "title": "Conflicting Submission Dates",
                    "severity": "Medium",
                    "explanation": "Page 1 states 20 Dec while Page 2 states 22 Dec.",
                    "page_number": 2,
                    "suggested_action": "Request pre-bid clarification on final closing date.",
                },
            ],
            "limitations": [],
        }

    app.dependency_overrides[get_gemini_chunk_runner] = lambda: mock_runner
    with TestClient(app) as tc:
        tender_id = _upload_sample_tender(
            tc,
            [
                "Clause 1.1: MSME Udyam Registration mandatory for all suppliers. Closing 20 Dec.",
                "Section 4: EMD INR 50,000. Refer to Buyer-Added ATC attachment. Closing 22 Dec.",
            ],
        )

        res = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
        assert res.status_code == 200
        analysis = res.json()["analysis"]
        assert analysis["status"] == "Completed"
        assert analysis["model_name"] == "gemini-3.8-flash"
        assert analysis["overview"]["tender_reference_id"] == "GEM/2026/B/1001"
        assert analysis["requirement_count"] == 2
        assert analysis["risk_count"] == 2

        # REQ-001 excerpt matches page 1 -> needs_human_review stays False
        req1, req2 = analysis["requirements"]
        assert req1["requirement_id"] == "REQ-001"
        assert req1["needs_human_review"] is False

        # REQ-002 excerpt does not match page 2 -> automatically flagged for human review
        assert req2["requirement_id"] == "REQ-002"
        assert req2["needs_human_review"] is True
        assert "could not be automatically verified" in req2["human_review_reason"]

        # Persistence & retrieval check
        get_res = tc.get(f"/api/v1/tenders/{tender_id}/analysis")
        assert get_res.status_code == 200
        assert get_res.json()["analysis"]["id"] == analysis["id"]


def test_invalid_json_and_missing_fields_fail_validation(test_env):
    app.dependency_overrides[get_gemini_chunk_runner] = lambda: (lambda *_args: "{not valid json")
    with TestClient(app) as tc:
        tender_id = _upload_sample_tender(tc, ["Valid tender page text for testing."])
        res = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
        assert res.status_code == 502

        stored = tc.get(f"/api/v1/tenders/{tender_id}/analysis").json()["analysis"]
        assert stored["status"] == "Failed"

    # Missing required fields in requirement
    app.dependency_overrides[get_gemini_chunk_runner] = lambda: (
        lambda *_args: {
            "overview": {},
            "requirements": [{"category": "Eligibility"}],
            "risks": [],
        }
    )
    with TestClient(app) as tc:
        res2 = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
        assert res2.status_code == 502
        stored2 = tc.get(f"/api/v1/tenders/{tender_id}/analysis").json()["analysis"]
        assert stored2["status"] == "Failed"


def test_invalid_page_reference_rejected(test_env):
    def bad_page_runner(_prompt: str, _model: str, _timeout: int):
        return {
            "overview": {},
            "requirements": [
                {
                    "category": "Technical",
                    "title": "ISO 9001",
                    "description": "ISO 9001 required.",
                    "source_excerpt": "ISO 9001 required",
                    "page_number": 99,
                    "classification": "Mandatory",
                    "confidence": "High",
                }
            ],
            "risks": [],
        }

    app.dependency_overrides[get_gemini_chunk_runner] = lambda: bad_page_runner
    with TestClient(app) as tc:
        tender_id = _upload_sample_tender(tc, ["Page 1: ISO 9001 required for bidder."])
        res = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
        assert res.status_code == 502
        assert "Invalid page reference 99" in res.json()["detail"]

        stored = tc.get(f"/api/v1/tenders/{tender_id}/analysis").json()["analysis"]
        assert stored["status"] == "Failed"


def test_chunking_and_duplicate_requirement_deduplication(tmp_path: Path):
    chunk_settings = Settings(
        environment="test",
        local_data_dir=str(tmp_path / "data"),
        gemini_api_key="test-key",
        gemini_model="gemini-3.8-flash",
        analysis_chunk_max_chars=90,  # Force 2 chunks for a 2-page PDF
    )
    app.dependency_overrides[get_settings] = lambda: chunk_settings

    calls = {"count": 0}

    def multi_chunk_runner(_prompt: str, _model: str, _timeout: int):
        calls["count"] += 1
        return {
            "overview": {"tender_title": "Multi-Chunk Tender"},
            "requirements": [
                {
                    "category": "Eligibility",
                    "title": "GST Registration",
                    "description": "Valid GSTIN required.",
                    "source_excerpt": "Valid GSTIN certificate required",
                    "page_number": 1,
                    "classification": "Mandatory",
                    "confidence": "High",
                }
            ],
            "risks": [],
        }

    app.dependency_overrides[get_gemini_chunk_runner] = lambda: multi_chunk_runner
    try:
        with TestClient(app) as tc:
            tender_id = _upload_sample_tender(
                tc,
                [
                    "Page 1: Valid GSTIN certificate required for all bidders in India.",
                    "Page 2: Delivery within 30 days of purchase order at district hospital.",
                ],
            )
            res = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
            assert res.status_code == 200
            assert calls["count"] == 2
            analysis = res.json()["analysis"]
            # Duplicate requirement across chunks must be deduplicated to 1
            assert analysis["requirement_count"] == 1
            assert analysis["requirements"][0]["requirement_id"] == "REQ-001"
    finally:
        app.dependency_overrides.clear()


def test_timeout_and_safe_retry_without_duplicates(test_env):
    state = {"fail": True}

    def flaky_runner(_prompt: str, _model: str, _timeout: int):
        if state["fail"]:
            raise GeminiTimeoutError()
        return {
            "overview": {"tender_title": "Recovered Tender"},
            "requirements": [],
            "risks": [],
        }

    app.dependency_overrides[get_gemini_chunk_runner] = lambda: flaky_runner
    with TestClient(app) as tc:
        tender_id = _upload_sample_tender(tc, ["Tender text content for timeout retry test."])

        # First attempt times out -> 504 + Failed
        r1 = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
        assert r1.status_code == 504
        a1 = tc.get(f"/api/v1/tenders/{tender_id}/analysis").json()["analysis"]
        assert a1["status"] == "Failed"

        # Retry succeeds -> 200 + Completed, same analysis ID (no duplicate row)
        state["fail"] = False
        r2 = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
        assert r2.status_code == 200
        a2 = r2.json()["analysis"]
        assert a2["status"] == "Completed"
        assert a2["id"] == a1["id"]


def test_missing_api_key_returns_503_and_never_fakes_success(tmp_path: Path):
    no_key_settings = Settings(
        environment="test",
        local_data_dir=str(tmp_path / "data"),
        gemini_api_key="",
        gemini_model="gemini-3.8-flash",
    )
    app.dependency_overrides[get_settings] = lambda: no_key_settings
    try:
        with TestClient(app) as tc:
            tender_id = _upload_sample_tender(tc, ["Sample tender page without API key."])
            res = tc.post(f"/api/v1/tenders/{tender_id}/analyze")
            assert res.status_code == 503
            assert "GEMINI_API_KEY" in res.json()["detail"]

            stored = tc.get(f"/api/v1/tenders/{tender_id}/analysis").json()["analysis"]
            assert stored["status"] == "Failed"
    finally:
        app.dependency_overrides.clear()

