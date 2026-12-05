"""SQLite repository for Phase 4: Company Profile, Evidence Vault & Requirement Matching."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.core.config import Settings
from app.services.pdf_processor import ExtractedPage


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _sanitize_evidence_doc(row: Dict[str, Any]) -> Dict[str, Any]:
    """Never expose internal disk storage_path to frontend responses."""
    clean = dict(row)
    clean.pop("storage_path", None)
    clean["needs_human_review"] = bool(clean.get("needs_human_review", 0))
    clean["is_demo_sample"] = bool(clean.get("is_demo_sample", 0))
    return clean


class Phase4Repository:
    """Persists company profile, evidence vault documents/facts, and requirement matches."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.db_path = Path(settings.local_data_dir) / "tenders.db"
        self._init_sqlite()

    def _conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_sqlite(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(
                """
                create table if not exists company_profiles (
                    id text primary key,
                    workspace_key text not null unique default 'default',
                    legal_name text not null default '',
                    business_constitution text not null default '',
                    year_of_establishment integer,
                    gst_registration_status text not null default '',
                    pan_availability_status text not null default '',
                    msme_udyam_status text not null default '',
                    registered_address text not null default '',
                    industry_categories text not null default '',
                    supply_experience text not null default '',
                    contact_person text not null default '',
                    contact_designation text not null default '',
                    is_demo_sample integer not null default 0,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists evidence_documents (
                    id text primary key,
                    original_filename text not null,
                    document_category text not null,
                    storage_path text not null unique,
                    file_size_bytes integer not null,
                    content_type text not null default 'application/pdf',
                    processing_status text not null,
                    page_count integer not null default 0,
                    extracted_char_count integer not null default 0,
                    issue_date text,
                    expiry_date text,
                    verification_status text not null default 'Pending',
                    needs_human_review integer not null default 0,
                    error_message text,
                    is_demo_sample integer not null default 0,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists evidence_pages (
                    id integer primary key autoincrement,
                    document_id text not null references evidence_documents(id) on delete cascade,
                    page_number integer not null,
                    extracted_text text not null default '',
                    char_count integer not null default 0,
                    created_at text not null,
                    unique (document_id, page_number)
                );
                """
            )
            conn.execute(
                """
                create table if not exists evidence_extracted_facts (
                    id text primary key,
                    document_id text not null unique references evidence_documents(id) on delete cascade,
                    analysis_status text not null,
                    model_name text not null,
                    detected_document_type text,
                    company_name text,
                    registration_details text,
                    issue_date text,
                    expiry_date text,
                    relevant_experience text,
                    work_order_value text,
                    project_completion_info text,
                    facts_json text not null default '[]',
                    error_message text,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists requirement_matches (
                    id text primary key,
                    tender_id text not null unique references tenders(id) on delete cascade,
                    status text not null,
                    model_name text not null,
                    summary_json text not null default '{}',
                    matches_json text not null default '[]',
                    error_message text,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.commit()

    # ---------------- Company Profile ----------------

    def get_company_profile(self, workspace_key: str = "default") -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "select * from company_profiles where workspace_key = ?",
                (workspace_key,),
            ).fetchone()
            if not row:
                return None
            data = dict(row)
            data["is_demo_sample"] = bool(data.get("is_demo_sample", 0))
            data["verification_status"] = "User-entered (Unverified)"
            return data

    def upsert_company_profile(
        self, payload: Dict[str, Any], workspace_key: str = "default"
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        with self._conn() as conn:
            existing = conn.execute(
                "select id, created_at from company_profiles where workspace_key = ?",
                (workspace_key,),
            ).fetchone()
            profile_id = existing["id"] if existing else str(uuid.uuid4())
            created_at = existing["created_at"] if existing else now

            conn.execute(
                """
                insert into company_profiles (
                    id, workspace_key, legal_name, business_constitution,
                    year_of_establishment, gst_registration_status,
                    pan_availability_status, msme_udyam_status,
                    registered_address, industry_categories, supply_experience,
                    contact_person, contact_designation, is_demo_sample,
                    created_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(workspace_key) do update set
                    legal_name = excluded.legal_name,
                    business_constitution = excluded.business_constitution,
                    year_of_establishment = excluded.year_of_establishment,
                    gst_registration_status = excluded.gst_registration_status,
                    pan_availability_status = excluded.pan_availability_status,
                    msme_udyam_status = excluded.msme_udyam_status,
                    registered_address = excluded.registered_address,
                    industry_categories = excluded.industry_categories,
                    supply_experience = excluded.supply_experience,
                    contact_person = excluded.contact_person,
                    contact_designation = excluded.contact_designation,
                    is_demo_sample = excluded.is_demo_sample,
                    updated_at = excluded.updated_at
                """,
                (
                    profile_id,
                    workspace_key,
                    payload.get("legal_name", ""),
                    payload.get("business_constitution", ""),
                    payload.get("year_of_establishment"),
                    payload.get("gst_registration_status", ""),
                    payload.get("pan_availability_status", ""),
                    payload.get("msme_udyam_status", ""),
                    payload.get("registered_address", ""),
                    payload.get("industry_categories", ""),
                    payload.get("supply_experience", ""),
                    payload.get("contact_person", ""),
                    payload.get("contact_designation", ""),
                    1 if payload.get("is_demo_sample") else 0,
                    created_at,
                    now,
                ),
            )
            conn.commit()
        saved = self.get_company_profile(workspace_key)
        assert saved is not None
        return saved

    # ---------------- Evidence Vault Documents ----------------

    def create_evidence_document(
        self,
        document_id: str,
        original_filename: str,
        document_category: str,
        storage_path: str,
        file_size_bytes: int,
        is_demo_sample: bool = False,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        with self._conn() as conn:
            conn.execute(
                """
                insert into evidence_documents (
                    id, original_filename, document_category, storage_path,
                    file_size_bytes, content_type, processing_status,
                    page_count, extracted_char_count, verification_status,
                    needs_human_review, is_demo_sample, created_at, updated_at
                ) values (?, ?, ?, ?, ?, 'application/pdf', 'Uploaded', 0, 0, 'Pending', 0, ?, ?, ?)
                """,
                (
                    document_id,
                    original_filename,
                    document_category,
                    storage_path,
                    file_size_bytes,
                    1 if is_demo_sample else 0,
                    now,
                    now,
                ),
            )
            conn.commit()
        doc = self.get_evidence_document(document_id)
        assert doc is not None
        return doc

    def update_evidence_processing(
        self,
        document_id: str,
        processing_status: str,
        page_count: Optional[int] = None,
        extracted_char_count: Optional[int] = None,
        error_message: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        with self._conn() as conn:
            if page_count is not None and extracted_char_count is not None:
                conn.execute(
                    """
                    update evidence_documents
                    set processing_status = ?, page_count = ?, extracted_char_count = ?,
                        error_message = ?, updated_at = ?
                    where id = ?
                    """,
                    (
                        processing_status,
                        page_count,
                        extracted_char_count,
                        error_message,
                        now,
                        document_id,
                    ),
                )
            else:
                conn.execute(
                    """
                    update evidence_documents
                    set processing_status = ?, error_message = ?, updated_at = ?
                    where id = ?
                    """,
                    (processing_status, error_message, now, document_id),
                )
            conn.commit()
        doc = self.get_evidence_document(document_id)
        assert doc is not None
        return doc

    def update_evidence_verification(
        self,
        document_id: str,
        verification_status: str,
        needs_human_review: bool,
        issue_date: Optional[str] = None,
        expiry_date: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        with self._conn() as conn:
            conn.execute(
                """
                update evidence_documents
                set verification_status = ?, needs_human_review = ?,
                    issue_date = ?, expiry_date = ?, updated_at = ?
                where id = ?
                """,
                (
                    verification_status,
                    1 if needs_human_review else 0,
                    issue_date,
                    expiry_date,
                    now,
                    document_id,
                ),
            )
            conn.commit()
        doc = self.get_evidence_document(document_id)
        assert doc is not None
        return doc

    def replace_evidence_pages(
        self, document_id: str, pages: List[ExtractedPage]
    ) -> None:
        now = _utc_now_iso()
        with self._conn() as conn:
            conn.execute("delete from evidence_pages where document_id = ?", (document_id,))
            conn.executemany(
                """
                insert into evidence_pages (
                    document_id, page_number, extracted_text, char_count, created_at
                ) values (?, ?, ?, ?, ?)
                """,
                [
                    (document_id, p.page_number, p.text, p.char_count, now)
                    for p in pages
                ],
            )
            conn.commit()

    def list_evidence_documents(
        self, category: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            if category and category != "All":
                rows = conn.execute(
                    "select * from evidence_documents where document_category = ? order by created_at desc",
                    (category,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "select * from evidence_documents order by created_at desc"
                ).fetchall()
            return [_sanitize_evidence_doc(dict(r)) for r in rows]

    def get_evidence_document(self, document_id: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "select * from evidence_documents where id = ?",
                (document_id,),
            ).fetchone()
            return _sanitize_evidence_doc(dict(row)) if row else None

    def get_evidence_storage_path(self, document_id: str) -> Optional[str]:
        with self._conn() as conn:
            row = conn.execute(
                "select storage_path from evidence_documents where id = ?",
                (document_id,),
            ).fetchone()
            return row["storage_path"] if row else None

    def get_evidence_pages(self, document_id: str) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                """
                select page_number, extracted_text, char_count
                from evidence_pages
                where document_id = ?
                order by page_number asc
                """,
                (document_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def delete_evidence_document(self, document_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "delete from evidence_documents where id = ?", (document_id,)
            )
            conn.commit()
            return cur.rowcount > 0

    # ---------------- Evidence Extracted Facts ----------------

    def upsert_evidence_facts(
        self,
        document_id: str,
        analysis_status: str,
        model_name: str,
        detected_document_type: Optional[str] = None,
        company_name: Optional[str] = None,
        registration_details: Optional[str] = None,
        issue_date: Optional[str] = None,
        expiry_date: Optional[str] = None,
        relevant_experience: Optional[str] = None,
        work_order_value: Optional[str] = None,
        project_completion_info: Optional[str] = None,
        facts: Optional[List[Dict[str, Any]]] = None,
        error_message: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        facts_list = facts or []
        with self._conn() as conn:
            existing = conn.execute(
                "select id, created_at from evidence_extracted_facts where document_id = ?",
                (document_id,),
            ).fetchone()
            fact_row_id = existing["id"] if existing else str(uuid.uuid4())
            created_at = existing["created_at"] if existing else now

            conn.execute(
                """
                insert into evidence_extracted_facts (
                    id, document_id, analysis_status, model_name,
                    detected_document_type, company_name, registration_details,
                    issue_date, expiry_date, relevant_experience,
                    work_order_value, project_completion_info,
                    facts_json, error_message, created_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(document_id) do update set
                    analysis_status = excluded.analysis_status,
                    model_name = excluded.model_name,
                    detected_document_type = excluded.detected_document_type,
                    company_name = excluded.company_name,
                    registration_details = excluded.registration_details,
                    issue_date = excluded.issue_date,
                    expiry_date = excluded.expiry_date,
                    relevant_experience = excluded.relevant_experience,
                    work_order_value = excluded.work_order_value,
                    project_completion_info = excluded.project_completion_info,
                    facts_json = excluded.facts_json,
                    error_message = excluded.error_message,
                    updated_at = excluded.updated_at
                """,
                (
                    fact_row_id,
                    document_id,
                    analysis_status,
                    model_name,
                    detected_document_type,
                    company_name,
                    registration_details,
                    issue_date,
                    expiry_date,
                    relevant_experience,
                    work_order_value,
                    project_completion_info,
                    json.dumps(facts_list),
                    error_message,
                    created_at,
                    now,
                ),
            )
            conn.commit()
        saved = self.get_evidence_facts(document_id)
        assert saved is not None
        return saved

    def get_evidence_facts(self, document_id: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "select * from evidence_extracted_facts where document_id = ?",
                (document_id,),
            ).fetchone()
            if not row:
                return None
            r = dict(row)
            r["facts"] = json.loads(r.pop("facts_json", "[]") or "[]")
            return r

    def list_all_verified_evidence_context(self) -> List[Dict[str, Any]]:
        """Return all completed evidence documents with their extracted facts and pages."""
        docs = self.list_evidence_documents()
        bundle: List[Dict[str, Any]] = []
        for doc in docs:
            if doc["processing_status"] != "Completed":
                continue
            facts_rec = self.get_evidence_facts(doc["id"])
            pages = self.get_evidence_pages(doc["id"])
            bundle.append(
                {
                    "document": doc,
                    "facts": facts_rec,
                    "pages": pages,
                }
            )
        return bundle

    # ---------------- Requirement Matches ----------------

    def upsert_requirement_matches(
        self,
        tender_id: str,
        status: str,
        model_name: str,
        summary: Optional[Dict[str, int]] = None,
        matches: Optional[List[Dict[str, Any]]] = None,
        error_message: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        summary_data = summary or {}
        matches_list = matches or []
        with self._conn() as conn:
            existing = conn.execute(
                "select id, created_at from requirement_matches where tender_id = ?",
                (tender_id,),
            ).fetchone()
            match_id = existing["id"] if existing else str(uuid.uuid4())
            created_at = existing["created_at"] if existing else now

            conn.execute(
                """
                insert into requirement_matches (
                    id, tender_id, status, model_name,
                    summary_json, matches_json, error_message,
                    created_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(tender_id) do update set
                    status = excluded.status,
                    model_name = excluded.model_name,
                    summary_json = excluded.summary_json,
                    matches_json = excluded.matches_json,
                    error_message = excluded.error_message,
                    updated_at = excluded.updated_at
                """,
                (
                    match_id,
                    tender_id,
                    status,
                    model_name,
                    json.dumps(summary_data),
                    json.dumps(matches_list),
                    error_message,
                    created_at,
                    now,
                ),
            )
            conn.commit()
        saved = self.get_requirement_matches(tender_id)
        assert saved is not None
        return saved

    def get_requirement_matches(self, tender_id: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "select * from requirement_matches where tender_id = ?",
                (tender_id,),
            ).fetchone()
            if not row:
                return None
            r = dict(row)
            r["summary"] = json.loads(r.pop("summary_json", "{}") or "{}")
            r["matches"] = json.loads(r.pop("matches_json", "[]") or "[]")
            return r

