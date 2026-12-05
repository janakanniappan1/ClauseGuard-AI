"""SQLite repository for Phase 5: Copilot Conversations, Bid Readiness Reports & Audit Trail."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.core.config import Settings


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Phase5Repository:
    """Persists copilot conversations/messages, bid readiness reports, and audit events."""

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
                create table if not exists copilot_conversations (
                    id text primary key,
                    tender_id text not null unique references tenders(id) on delete cascade,
                    created_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists copilot_messages (
                    id text primary key,
                    conversation_id text not null references copilot_conversations(id) on delete cascade,
                    role text not null,
                    content text not null,
                    source_references_json text not null default '[]',
                    confidence text,
                    needs_human_review integer not null default 0,
                    human_review_reason text,
                    model_name text,
                    created_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists bid_readiness_reports (
                    id text primary key,
                    tender_id text not null unique references tenders(id) on delete cascade,
                    readiness_label text not null,
                    readiness_basis text not null,
                    report_json text not null,
                    model_name text not null,
                    generated_at text not null,
                    updated_at text not null
                );
                """
            )
            conn.execute(
                """
                create table if not exists audit_events (
                    id text primary key,
                    action_type text not null,
                    record_id text not null,
                    metadata_json text not null default '{}',
                    created_at text not null
                );
                """
            )
            conn.commit()

    # ---------------- Copilot Conversations & Messages ----------------

    def get_or_create_conversation(self, tender_id: str) -> Dict[str, Any]:
        now = _utc_now_iso()
        with self._conn() as conn:
            row = conn.execute(
                "select * from copilot_conversations where tender_id = ?",
                (tender_id,),
            ).fetchone()
            if row:
                return dict(row)
            conv_id = str(uuid.uuid4())
            conn.execute(
                """
                insert into copilot_conversations (id, tender_id, created_at, updated_at)
                values (?, ?, ?, ?)
                """,
                (conv_id, tender_id, now, now),
            )
            conn.commit()
            return {
                "id": conv_id,
                "tender_id": tender_id,
                "created_at": now,
                "updated_at": now,
            }

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        source_references: Optional[List[Dict[str, Any]]] = None,
        confidence: Optional[str] = None,
        needs_human_review: bool = False,
        human_review_reason: Optional[str] = None,
        model_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        msg_id = str(uuid.uuid4())
        refs = source_references or []
        with self._conn() as conn:
            conn.execute(
                """
                insert into copilot_messages (
                    id, conversation_id, role, content, source_references_json,
                    confidence, needs_human_review, human_review_reason,
                    model_name, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    conversation_id,
                    role,
                    content,
                    json.dumps(refs),
                    confidence,
                    1 if needs_human_review else 0,
                    human_review_reason,
                    model_name,
                    now,
                ),
            )
            conn.execute(
                "update copilot_conversations set updated_at = ? where id = ?",
                (now, conversation_id),
            )
            conn.commit()

        return {
            "id": msg_id,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "source_references": refs,
            "confidence": confidence,
            "needs_human_review": needs_human_review,
            "human_review_reason": human_review_reason,
            "model_name": model_name,
            "created_at": now,
        }

    def list_messages(self, tender_id: str) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            conv = conn.execute(
                "select id from copilot_conversations where tender_id = ?",
                (tender_id,),
            ).fetchone()
            if not conv:
                return []
            rows = conn.execute(
                "select * from copilot_messages where conversation_id = ? order by created_at asc",
                (conv["id"],),
            ).fetchall()
            out: List[Dict[str, Any]] = []
            for r in rows:
                item = dict(r)
                item["source_references"] = json.loads(
                    item.pop("source_references_json", "[]") or "[]"
                )
                item["needs_human_review"] = bool(item.get("needs_human_review", 0))
                out.append(item)
            return out

    def clear_conversation(self, tender_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "delete from copilot_conversations where tender_id = ?",
                (tender_id,),
            )
            conn.commit()
            return cur.rowcount > 0

    # ---------------- Bid Readiness Reports ----------------

    def upsert_report(
        self,
        tender_id: str,
        readiness_label: str,
        readiness_basis: str,
        report_data: Dict[str, Any],
        model_name: str,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        with self._conn() as conn:
            existing = conn.execute(
                "select id from bid_readiness_reports where tender_id = ?",
                (tender_id,),
            ).fetchone()
            report_id = existing["id"] if existing else report_data["report_id"]
            report_data = {**report_data, "report_id": report_id}

            conn.execute(
                """
                insert into bid_readiness_reports (
                    id, tender_id, readiness_label, readiness_basis,
                    report_json, model_name, generated_at, updated_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(tender_id) do update set
                    readiness_label = excluded.readiness_label,
                    readiness_basis = excluded.readiness_basis,
                    report_json = excluded.report_json,
                    model_name = excluded.model_name,
                    updated_at = excluded.updated_at
                """,
                (
                    report_id,
                    tender_id,
                    readiness_label,
                    readiness_basis,
                    json.dumps(report_data),
                    model_name,
                    report_data["generated_at"],
                    now,
                ),
            )
            conn.commit()
        return report_data

    def get_report(self, tender_id: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "select report_json from bid_readiness_reports where tender_id = ?",
                (tender_id,),
            ).fetchone()
            if not row:
                return None
            return json.loads(row["report_json"])

    # ---------------- Audit Trail ----------------

    def record_audit_event(
        self,
        action_type: str,
        record_id: str,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        now = _utc_now_iso()
        event_id = str(uuid.uuid4())
        safe_meta = metadata or {}
        with self._conn() as conn:
            conn.execute(
                """
                insert into audit_events (id, action_type, record_id, metadata_json, created_at)
                values (?, ?, ?, ?, ?)
                """,
                (event_id, action_type, record_id, json.dumps(safe_meta), now),
            )
            conn.commit()
        return {
            "id": event_id,
            "action_type": action_type,
            "record_id": record_id,
            "metadata": safe_meta,
            "created_at": now,
        }

    def list_audit_events(self, limit: int = 100) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                "select * from audit_events order by created_at desc limit ?",
                (limit,),
            ).fetchall()
            out: List[Dict[str, Any]] = []
            for r in rows:
                d = dict(r)
                d["metadata"] = json.loads(d.pop("metadata_json", "{}") or "{}")
                out.append(d)
            return out

