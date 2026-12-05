"""Tender metadata and extracted-page persistence (Supabase PostgreSQL + SQLite fallback)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import Settings
from app.services.pdf_processor import ExtractedPage


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TenderRepository:
    """Persists tender records and page-level extracted text."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.db_path = Path(settings.local_data_dir) / "tenders.db"
        if not self.settings.supabase_configured:
            self._init_sqlite()

    def _init_sqlite(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(
                """
                create table if not exists tenders (
                    id text primary key,
                    title text not null,
                    original_filename text not null,
                    storage_path text not null unique,
                    storage_provider text not null,
                    file_size_bytes integer not null,
                    content_type text not null,
                    status text not null,
                    page_count integer not null default 0,
                    extracted_char_count integer not null default 0,
                    error_message text,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists tender_pages (
                    id integer primary key autoincrement,
                    tender_id text not null references tenders(id) on delete cascade,
                    page_number integer not null,
                    extracted_text text not null default '',
                    char_count integer not null default 0,
                    created_at text not null,
                    unique (tender_id, page_number)
                );
                """
            )
            conn.execute(
                """
                create table if not exists tender_analyses (
                    id text primary key,
                    tender_id text not null unique references tenders(id) on delete cascade,
                    status text not null,
                    model_name text not null,
                    analysis_version text not null,
                    overview_json text not null default '{}',
                    requirements_json text not null default '[]',
                    risks_json text not null default '[]',
                    limitations_json text not null default '[]',
                    requirement_count integer not null default 0,
                    risk_count integer not null default 0,
                    error_message text,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.commit()

    def _sqlite_conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    async def create_tender(
        self,
        tender_id: str,
        title: str,
        original_filename: str,
        storage_path: str,
        storage_provider: str,
        file_size_bytes: int,
        content_type: str,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        record = {
            "id": tender_id,
            "title": title,
            "original_filename": original_filename,
            "storage_path": storage_path,
            "storage_provider": storage_provider,
            "file_size_bytes": file_size_bytes,
            "content_type": content_type,
            "status": "Uploaded",
            "page_count": 0,
            "extracted_char_count": 0,
            "error_message": None,
            "created_at": now,
            "updated_at": now,
        }

        if self.settings.supabase_configured:
            return await self._supabase_insert("tenders", record)

        with self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into tenders (
                    id, title, original_filename, storage_path, storage_provider,
                    file_size_bytes, content_type, status, page_count,
                    extracted_char_count, error_message, created_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["title"],
                    record["original_filename"],
                    record["storage_path"],
                    record["storage_provider"],
                    record["file_size_bytes"],
                    record["content_type"],
                    record["status"],
                    record["page_count"],
                    record["extracted_char_count"],
                    record["error_message"],
                    record["created_at"],
                    record["updated_at"],
                ),
            )
            conn.commit()
        return record

    async def update_status(
        self,
        tender_id: str,
        status: str,
        page_count: Optional[int] = None,
        extracted_char_count: Optional[int] = None,
        error_message: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        patch: Dict[str, Any] = {
            "status": status,
            "updated_at": now,
            "error_message": error_message,
        }
        if page_count is not None:
            patch["page_count"] = page_count
        if extracted_char_count is not None:
            patch["extracted_char_count"] = extracted_char_count

        if self.settings.supabase_configured:
            return await self._supabase_patch("tenders", tender_id, patch)

        with self._sqlite_conn() as conn:
            if page_count is not None and extracted_char_count is not None:
                conn.execute(
                    """
                    update tenders
                    set status = ?, page_count = ?, extracted_char_count = ?,
                        error_message = ?, updated_at = ?
                    where id = ?
                    """,
                    (
                        status,
                        page_count,
                        extracted_char_count,
                        error_message,
                        now,
                        tender_id,
                    ),
                )
            else:
                conn.execute(
                    """
                    update tenders
                    set status = ?, error_message = ?, updated_at = ?
                    where id = ?
                    """,
                    (status, error_message, now, tender_id),
                )
            conn.commit()
        updated = await self.get_tender(tender_id)
        assert updated is not None
        return updated

    async def replace_pages(
        self, tender_id: str, pages: List[ExtractedPage]
    ) -> None:
        now = _utc_now_iso()
        if self.settings.supabase_configured:
            await self._supabase_delete_pages(tender_id)
            rows = [
                {
                    "tender_id": tender_id,
                    "page_number": p.page_number,
                    "extracted_text": p.text,
                    "char_count": p.char_count,
                    "created_at": now,
                }
                for p in pages
            ]
            if rows:
                await self._supabase_insert_many("tender_pages", rows)
            return

        with self._sqlite_conn() as conn:
            conn.execute("delete from tender_pages where tender_id = ?", (tender_id,))
            conn.executemany(
                """
                insert into tender_pages (
                    tender_id, page_number, extracted_text, char_count, created_at
                ) values (?, ?, ?, ?, ?)
                """,
                [
                    (tender_id, p.page_number, p.text, p.char_count, now)
                    for p in pages
                ],
            )
            conn.commit()

    async def list_tenders(self) -> List[Dict[str, Any]]:
        if self.settings.supabase_configured:
            return await self._supabase_select(
                "tenders",
                params={"select": "*", "order": "created_at.desc"},
            )

        with self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from tenders order by created_at desc"
            ).fetchall()
            return [dict(r) for r in rows]

    async def get_tender(self, tender_id: str) -> Optional[Dict[str, Any]]:
        if self.settings.supabase_configured:
            rows = await self._supabase_select(
                "tenders",
                params={"select": "*", "id": f"eq.{tender_id}", "limit": "1"},
            )
            return rows[0] if rows else None

        with self._sqlite_conn() as conn:
            row = conn.execute(
                "select * from tenders where id = ?", (tender_id,)
            ).fetchone()
            return dict(row) if row else None

    async def get_tender_pages(self, tender_id: str) -> List[Dict[str, Any]]:
        if self.settings.supabase_configured:
            return await self._supabase_select(
                "tender_pages",
                params={
                    "select": "page_number,extracted_text,char_count",
                    "tender_id": f"eq.{tender_id}",
                    "order": "page_number.asc",
                },
            )

        with self._sqlite_conn() as conn:
            rows = conn.execute(
                """
                select page_number, extracted_text, char_count
                from tender_pages
                where tender_id = ?
                order by page_number asc
                """,
                (tender_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def _supabase_headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "apikey": self.settings.supabase_service_role_key,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    async def _supabase_insert(
        self, table: str, row: Dict[str, Any]
    ) -> Dict[str, Any]:
        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, headers=self._supabase_headers(), json=row)
            if resp.status_code >= 400:
                raise RuntimeError(f"Supabase insert failed ({resp.status_code}).")
            data = resp.json()
            return data[0] if isinstance(data, list) else data

    async def _supabase_insert_many(
        self, table: str, rows: List[Dict[str, Any]]
    ) -> None:
        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=self._supabase_headers(), json=rows)
            if resp.status_code >= 400:
                raise RuntimeError(f"Supabase bulk insert failed ({resp.status_code}).")

    async def _supabase_patch(
        self, table: str, record_id: str, patch: Dict[str, Any]
    ) -> Dict[str, Any]:
        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.patch(
                url,
                headers=self._supabase_headers(),
                params={"id": f"eq.{record_id}"},
                json=patch,
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Supabase update failed ({resp.status_code}).")
            data = resp.json()
            return data[0] if isinstance(data, list) and data else patch

    async def _supabase_select(
        self, table: str, params: Dict[str, str]
    ) -> List[Dict[str, Any]]:
        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                url, headers=self._supabase_headers(), params=params
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Supabase query failed ({resp.status_code}).")
            return resp.json()

    async def _supabase_delete_pages(self, tender_id: str) -> None:
        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/tender_pages"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.delete(
                url,
                headers=self._supabase_headers(),
                params={"tender_id": f"eq.{tender_id}"},
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Supabase delete failed ({resp.status_code}).")

    async def upsert_analysis(
        self,
        tender_id: str,
        status: str,
        model_name: str,
        analysis_version: str,
        overview: Optional[Dict[str, Any]] = None,
        requirements: Optional[List[Dict[str, Any]]] = None,
        risks: Optional[List[Dict[str, Any]]] = None,
        limitations: Optional[List[str]] = None,
        error_message: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Insert or update the single analysis record for a tender (safe for retries)."""
        now = _utc_now_iso()
        ov = overview or {}
        reqs = requirements or []
        rsks = risks or []
        lims = limitations or []

        if self.settings.supabase_configured:
            existing = await self.get_analysis(tender_id)
            row = {
                "id": existing["id"] if existing else str(uuid.uuid4()),
                "tender_id": tender_id,
                "status": status,
                "model_name": model_name,
                "analysis_version": analysis_version,
                "overview_json": ov,
                "requirements_json": reqs,
                "risks_json": rsks,
                "limitations_json": lims,
                "requirement_count": len(reqs),
                "risk_count": len(rsks),
                "error_message": error_message,
                "updated_at": now,
            }
            if not existing:
                row["created_at"] = now
                await self._supabase_insert("tender_analyses", row)
            else:
                await self._supabase_patch("tender_analyses", existing["id"], row)
            saved = await self.get_analysis(tender_id)
            assert saved is not None
            return saved

        with self._sqlite_conn() as conn:
            existing_row = conn.execute(
                "select id, created_at from tender_analyses where tender_id = ?",
                (tender_id,),
            ).fetchone()
            analysis_id = existing_row["id"] if existing_row else str(uuid.uuid4())
            created_at = existing_row["created_at"] if existing_row else now

            conn.execute(
                """
                insert into tender_analyses (
                    id, tender_id, status, model_name, analysis_version,
                    overview_json, requirements_json, risks_json, limitations_json,
                    requirement_count, risk_count, error_message, created_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(tender_id) do update set
                    status = excluded.status,
                    model_name = excluded.model_name,
                    analysis_version = excluded.analysis_version,
                    overview_json = excluded.overview_json,
                    requirements_json = excluded.requirements_json,
                    risks_json = excluded.risks_json,
                    limitations_json = excluded.limitations_json,
                    requirement_count = excluded.requirement_count,
                    risk_count = excluded.risk_count,
                    error_message = excluded.error_message,
                    updated_at = excluded.updated_at
                """,
                (
                    analysis_id,
                    tender_id,
                    status,
                    model_name,
                    analysis_version,
                    json.dumps(ov),
                    json.dumps(reqs),
                    json.dumps(rsks),
                    json.dumps(lims),
                    len(reqs),
                    len(rsks),
                    error_message,
                    created_at,
                    now,
                ),
            )
            conn.commit()

        saved = await self.get_analysis(tender_id)
        assert saved is not None
        return saved

    async def get_analysis(self, tender_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve the persisted analysis for a tender, if any."""
        if self.settings.supabase_configured:
            rows = await self._supabase_select(
                "tender_analyses",
                params={"select": "*", "tender_id": f"eq.{tender_id}", "limit": "1"},
            )
            if not rows:
                return None
            r = rows[0]
            return {
                "id": r["id"],
                "tender_id": r["tender_id"],
                "status": r["status"],
                "model_name": r["model_name"],
                "analysis_version": r["analysis_version"],
                "overview": r.get("overview_json") or {},
                "requirements": r.get("requirements_json") or [],
                "risks": r.get("risks_json") or [],
                "limitations": r.get("limitations_json") or [],
                "requirement_count": r.get("requirement_count", 0),
                "risk_count": r.get("risk_count", 0),
                "error_message": r.get("error_message"),
                "created_at": r["created_at"],
                "updated_at": r["updated_at"],
            }

        with self._sqlite_conn() as conn:
            row = conn.execute(
                "select * from tender_analyses where tender_id = ?",
                (tender_id,),
            ).fetchone()
            if not row:
                return None
            r = dict(row)
            return {
                "id": r["id"],
                "tender_id": r["tender_id"],
                "status": r["status"],
                "model_name": r["model_name"],
                "analysis_version": r["analysis_version"],
                "overview": json.loads(r["overview_json"] or "{}"),
                "requirements": json.loads(r["requirements_json"] or "[]"),
                "risks": json.loads(r["risks_json"] or "[]"),
                "limitations": json.loads(r["limitations_json"] or "[]"),
                "requirement_count": r["requirement_count"],
                "risk_count": r["risk_count"],
                "error_message": r["error_message"],
                "created_at": r["created_at"],
                "updated_at": r["updated_at"],
            }

