"""Phase 4 automated tests: Company Profile, Evidence Vault, Evidence Analysis & Matching."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.api.v1.evidence import get_evidence_runner
from app.api.v1.tenders import get_gemini_chunk_runner, get_match_runner
from app.core.config import Settings, get_settings
from app.main import app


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
def p4_settings(tmp_path: Path):
    s = Settings(
        environment="test",
        local_data_dir=str(tmp_path / "data"),
        max_upload_size_mb=1,
        gemini_api_key="test-key",
        gemini_model="gemini-3.8-flash",
    )
    app.dependency_overrides[get_settings] = lambda: s
    yield s
    app.dependency_overrides.clear()


def test_company_profile_create_and_update(p4_settings):
    with TestClient(app) as tc:
        r0 = tc.get("/api/v1/company-profile")
        assert r0.status_code == 200
        assert r0.json()["profile"] is None

        r1 = tc.put(
            "/api/v1/company-profile",
            json={
                "legal_name": "DEMO SAMPLE — Cartford MedTech Pvt. Ltd.",
                "year_of_establishment": 2020,
                "gst_registration_status": "Registered",
                "is_demo_sample": True,
            },
        )
        assert r1.status_code == 200
        p1 = r1.json()["profile"]
        assert p1["legal_name"] == "DEMO SAMPLE — Cartford MedTech Pvt. Ltd."
        assert p1["verification_status"] == "User-entered (Unverified)"

        r2 = tc.put(
            "/api/v1/company-profile",
            json={
                "legal_name": "DEMO SAMPLE — Cartford MedTech Pvt. Ltd.",
                "year_of_establishment": 2019,
                "msme_udyam_status": "Registered",
                "is_demo_sample": True,
            },
        )
        assert r2.status_code == 200
        assert r2.json()["profile"]["id"] == p1["id"]
        assert r2.json()["profile"]["year_of_establishment"] == 2019


def test_evidence_upload_validation_duplicates_pages_and_delete(p4_settings):
    with TestClient(app) as tc:
        # Invalid extension
        bad = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("doc.txt", b"hello", "text/plain")},
            data={"document_category": "PAN Document"},
        )
        assert bad.status_code == 400

        # Oversized
        huge = b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 64))
        big = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("big.pdf", huge, "application/pdf")},
            data={"document_category": "PAN Document"},
        )
        assert big.status_code == 413

        # Duplicate filenames never overwrite & never leak storage_path
        pdf1 = _make_text_pdf(["Page 1: Udyam Certificate ABC", "Page 2: Annexure details"])
        pdf2 = _make_text_pdf(["Page 1: Second copy"])

        u1 = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("udyam.pdf", pdf1, "application/pdf")},
            data={"document_category": "MSME/Udyam Certificate"},
        )
        u2 = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("udyam.pdf", pdf2, "application/pdf")},
            data={"document_category": "MSME/Udyam Certificate"},
        )
        assert u1.status_code == 200 and u2.status_code == 200
        d1 = u1.json()["document"]
        d2 = u2.json()["document"]
        assert d1["id"] != d2["id"]
        assert "storage_path" not in d1
        assert d1["page_count"] == 2

        detail = tc.get(f"/api/v1/evidence/{d1['id']}")
        assert detail.status_code == 200
        assert [p["page_number"] for p in detail.json()["pages"]] == [1, 2]

        # Delete second doc
        del_res = tc.delete(f"/api/v1/evidence/{d2['id']}")
        assert del_res.status_code == 200
        assert tc.get(f"/api/v1/evidence/{d2['id']}").status_code == 404


def test_evidence_analysis_validation_unverified_excerpts_and_expiry(p4_settings):
    pdf = _make_text_pdf(["DEMO SAMPLE: ISO 9001 Certificate. Expiry Date: 2023-01-01."])

    def bad_runner(*_args):
        return "{invalid json"

    app.dependency_overrides[get_evidence_runner] = lambda: bad_runner
    with TestClient(app) as tc:
        up = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("iso_expired.pdf", pdf, "application/pdf")},
            data={"document_category": "Other Supporting Documents"},
        )
        doc_id = up.json()["document"]["id"]
        fail_res = tc.post(f"/api/v1/evidence/{doc_id}/analyze")
        assert fail_res.status_code == 502

    def valid_expired_runner(*_args):
        return {
            "detected_document_type": "ISO 9001 Certificate",
            "company_name": "DEMO SAMPLE — Cartford MedTech",
            "issue_date": "2020-01-02",
            "expiry_date": "2023-01-01",
            "facts": [
                {
                    "fact_description": "Expired ISO 9001 certificate",
                    "source_excerpt": "Text that does not exist on page one",
                    "page_number": 1,
                    "confidence": "High",
                    "needs_human_review": False,
                }
            ],
        }

    app.dependency_overrides[get_evidence_runner] = lambda: valid_expired_runner
    with TestClient(app) as tc:
        ok_res = tc.post(f"/api/v1/evidence/{doc_id}/analyze")
        assert ok_res.status_code == 200
        doc = ok_res.json()["document"]
        analysis = ok_res.json()["analysis"]
        assert doc["verification_status"] == "Expired"
        assert doc["needs_human_review"] is True
        assert analysis["facts"][0]["needs_human_review"] is True


def test_matching_statuses_expired_guard_idempotency_and_restart_persistence(p4_settings):
    # 1. Setup tender + Phase 3 mocked analysis with 5 requirements
    tender_pdf = _make_text_pdf(
        [
            "R1: Valid Udyam registration required. R2: Valid ISO 9001 certificate required. R3: Minimum 5 Cr annual turnover. R4: 3 years hospital supply experience. R5: Factory inspection by buyer committee."
        ]
    )
    udyam_pdf = _make_text_pdf(["DEMO SAMPLE: Udyam Registration UDYAM-KR-03-0001234."])
    expired_iso_pdf = _make_text_pdf(["DEMO SAMPLE: ISO 9001 Expiry Date: 2023-05-01."])

    def tender_runner(*_args):
        return {
            "overview": {"tender_title": "Hospital Supply Tender"},
            "requirements": [
                {
                    "requirement_id": "REQ-001",
                    "category": "MandatoryDocuments",
                    "title": "MSME Udyam Registration",
                    "description": "Valid Udyam registration required.",
                    "source_excerpt": "Valid Udyam registration required.",
                    "page_number": 1,
                    "classification": "Mandatory",
                    "confidence": "High",
                },
                {
                    "requirement_id": "REQ-002",
                    "category": "Technical",
                    "title": "ISO 9001 Certification",
                    "description": "Valid ISO 9001 certificate required.",
                    "source_excerpt": "Valid ISO 9001 certificate required.",
                    "page_number": 1,
                    "classification": "Mandatory",
                    "confidence": "High",
                },
                {
                    "requirement_id": "REQ-003",
                    "category": "Financial",
                    "title": "Audited Turnover 5 Cr",
                    "description": "Minimum 5 Cr annual turnover.",
                    "source_excerpt": "Minimum 5 Cr annual turnover.",
                    "page_number": 1,
                    "classification": "Mandatory",
                    "confidence": "High",
                },
                {
                    "requirement_id": "REQ-004",
                    "category": "Eligibility",
                    "title": "3 Years Supply Experience",
                    "description": "3 years hospital supply experience.",
                    "source_excerpt": "3 years hospital supply experience.",
                    "page_number": 1,
                    "classification": "Mandatory",
                    "confidence": "High",
                },
                {
                    "requirement_id": "REQ-005",
                    "category": "Technical",
                    "title": "Site Inspection Readiness",
                    "description": "Factory inspection by buyer committee.",
                    "source_excerpt": "Factory inspection by buyer committee.",
                    "page_number": 1,
                    "classification": "Optional",
                    "confidence": "Medium",
                },
            ],
            "risks": [],
        }

    app.dependency_overrides[get_gemini_chunk_runner] = lambda: tender_runner

    with TestClient(app) as tc:
        # User-entered profile exists, but Evidence Vault is initially empty -> all MISSING
        tc.put(
            "/api/v1/company-profile",
            json={"legal_name": "DEMO SAMPLE", "msme_udyam_status": "Registered", "is_demo_sample": True},
        )
        t_resp = tc.post(
            "/api/v1/tenders/upload",
            files={"file": ("tender.pdf", tender_pdf, "application/pdf")},
        )
        tender_id = t_resp.json()["tender"]["id"]
        assert tc.post(f"/api/v1/tenders/{tender_id}/analyze").status_code == 200

        empty_match = tc.post(f"/api/v1/tenders/{tender_id}/match-evidence")
        assert empty_match.status_code == 200
        assert empty_match.json()["matching"]["summary"]["missing"] == 5
        assert empty_match.json()["matching"]["summary"]["matched"] == 0

        # Upload & analyze Udyam (Verified) and ISO (Expired)
        u_id = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("udyam.pdf", udyam_pdf, "application/pdf")},
            data={"document_category": "MSME/Udyam Certificate"},
        ).json()["document"]["id"]

        iso_id = tc.post(
            "/api/v1/evidence/upload",
            files={"file": ("iso.pdf", expired_iso_pdf, "application/pdf")},
            data={"document_category": "Other Supporting Documents"},
        ).json()["document"]["id"]

        app.dependency_overrides[get_evidence_runner] = lambda: (
            lambda *_a: {
                "detected_document_type": "Udyam Certificate",
                "company_name": "DEMO SAMPLE",
                "facts": [
                    {
                        "fact_description": "Valid Udyam registration UDYAM-KR-03-0001234",
                        "source_excerpt": "Udyam Registration UDYAM-KR-03-0001234.",
                        "page_number": 1,
                        "confidence": "High",
                    }
                ],
            }
        )
        assert tc.post(f"/api/v1/evidence/{u_id}/analyze").status_code == 200

        app.dependency_overrides[get_evidence_runner] = lambda: (
            lambda *_a: {
                "detected_document_type": "ISO 9001",
                "expiry_date": "2023-05-01",
                "facts": [
                    {
                        "fact_description": "ISO 9001 certificate expired 2023-05-01",
                        "source_excerpt": "ISO 9001 Expiry Date: 2023-05-01.",
                        "page_number": 1,
                        "confidence": "High",
                    }
                ],
            }
        )
        assert tc.post(f"/api/v1/evidence/{iso_id}/analyze").status_code == 200

        # Mock Gemini returning MATCHED even for expired ISO -> backend must downgrade to NEEDS_HUMAN_REVIEW
        def match_runner(*_args):
            return {
                "matches": [
                    {
                        "requirement_id": "REQ-001",
                        "requirement_title": "MSME Udyam Registration",
                        "match_status": "MATCHED",
                        "explanation": "Verified Udyam certificate present.",
                        "evidence_document_ids": [u_id],
                        "evidence_document_names": ["udyam.pdf"],
                        "evidence_page_numbers": [1],
                        "supporting_excerpts": ["Udyam Registration UDYAM-KR-03-0001234."],
                        "confidence": "High",
                    },
                    {
                        "requirement_id": "REQ-002",
                        "requirement_title": "ISO 9001 Certification",
                        "match_status": "MATCHED",
                        "explanation": "ISO 9001 certificate found.",
                        "evidence_document_ids": [iso_id],
                        "evidence_document_names": ["iso.pdf"],
                        "evidence_page_numbers": [1],
                        "supporting_excerpts": ["ISO 9001 Expiry Date: 2023-05-01."],
                        "confidence": "High",
                    },
                    {
                        "requirement_id": "REQ-003",
                        "requirement_title": "Audited Turnover 5 Cr",
                        "match_status": "MISSING",
                        "explanation": "No financial statements uploaded.",
                        "confidence": "High",
                    },
                    {
                        "requirement_id": "REQ-004",
                        "requirement_title": "3 Years Supply Experience",
                        "match_status": "UNCLEAR",
                        "explanation": "Profile claims experience but no completion certificate uploaded.",
                        "confidence": "Medium",
                    },
                    {
                        "requirement_id": "REQ-005",
                        "requirement_title": "Site Inspection Readiness",
                        "match_status": "NOT_VERIFIABLE",
                        "explanation": "Physical inspection cannot be verified from static PDFs.",
                        "confidence": "High",
                    },
                ]
            }

        app.dependency_overrides[get_match_runner] = lambda: match_runner
        m1 = tc.post(f"/api/v1/tenders/{tender_id}/match-evidence")
        assert m1.status_code == 200
        matching1 = m1.json()["matching"]
        assert matching1["summary"] == {
            "total": 5,
            "matched": 1,
            "missing": 1,
            "unclear": 1,
            "needs_human_review": 1,
            "not_verifiable": 1,
        }

        # Idempotent retry keeps exact same matching ID
        m2 = tc.post(f"/api/v1/tenders/{tender_id}/match-evidence")
        assert m2.status_code == 200
        assert m2.json()["matching"]["id"] == matching1["id"]

    # Simulate backend restart with a fresh TestClient pointing to same tmp_path SQLite DB
    with TestClient(app) as tc_restarted:
        persisted = tc_restarted.get(f"/api/v1/tenders/{tender_id}/matches")
        assert persisted.status_code == 200
        assert persisted.json()["matching"]["id"] == matching1["id"]
        assert persisted.json()["matching"]["summary"]["matched"] == 1
