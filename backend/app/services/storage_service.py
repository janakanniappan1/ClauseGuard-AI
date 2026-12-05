"""Private PDF storage service with Supabase Storage and local fallback."""

from __future__ import annotations

from pathlib import Path
from urllib.parse import quote

import httpx

from app.core.config import Settings


class StorageConflictError(RuntimeError):
    """Raised if a storage object already exists (never overwrite silently)."""


class StorageService:
    """Stores and retrieves original tender PDFs without silent overwrites."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.local_root = Path(settings.local_data_dir) / "uploads"

    @property
    def mode(self) -> str:
        return "supabase" if self.settings.supabase_configured else "local_fallback"

    def build_storage_path(self, tender_id: str, safe_filename: str) -> str:
        return f"tenders/{tender_id}/{safe_filename}"

    def build_evidence_storage_path(self, document_id: str, safe_filename: str) -> str:
        return f"evidence/{document_id}/{safe_filename}"

    async def save_original_pdf(
        self,
        tender_id: str,
        safe_filename: str,
        data: bytes,
    ) -> str:
        storage_path = self.build_storage_path(tender_id, safe_filename)
        return await self._save_pdf_at_path(storage_path, data)

    async def save_original_evidence_pdf(
        self,
        document_id: str,
        safe_filename: str,
        data: bytes,
    ) -> str:
        storage_path = self.build_evidence_storage_path(document_id, safe_filename)
        return await self._save_pdf_at_path(storage_path, data)

    async def _save_pdf_at_path(self, storage_path: str, data: bytes) -> str:
        if self.settings.supabase_configured:
            await self._upload_to_supabase(storage_path, data)
            return storage_path

        target = self.local_root / storage_path
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            raise StorageConflictError(
                f"Refusing to overwrite existing PDF at {storage_path}"
            )
        target.write_bytes(data)
        return storage_path

    async def delete_pdf(self, storage_path: str) -> None:
        if self.settings.supabase_configured:
            base_url = self.settings.supabase_url.rstrip("/")
            bucket = quote(self.settings.supabase_storage_bucket, safe="")
            encoded_path = quote(storage_path, safe="/")
            url = f"{base_url}/storage/v1/object/{bucket}/{encoded_path}"
            headers = {
                "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
                "apikey": self.settings.supabase_service_role_key,
            }
            async with httpx.AsyncClient(timeout=20.0) as client:
                await client.delete(url, headers=headers)
            return

        target = self.local_root / storage_path
        if target.exists():
            target.unlink()
            try:
                target.parent.rmdir()
            except OSError:
                pass

    async def read_original_pdf(self, storage_path: str) -> bytes:
        if self.settings.supabase_configured:
            return await self._download_from_supabase(storage_path)

        target = self.local_root / storage_path
        if not target.exists():
            raise FileNotFoundError(f"Original PDF not found at {storage_path}")
        return target.read_bytes()

    async def _upload_to_supabase(self, storage_path: str, data: bytes) -> None:
        base_url = self.settings.supabase_url.rstrip("/")
        bucket = quote(self.settings.supabase_storage_bucket, safe="")
        encoded_path = quote(storage_path, safe="/")
        url = f"{base_url}/storage/v1/object/{bucket}/{encoded_path}"

        headers = {
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "apikey": self.settings.supabase_service_role_key,
            "Content-Type": "application/pdf",
            "x-upsert": "false",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, content=data)
            if resp.status_code == 409:
                raise StorageConflictError(
                    f"Refusing to overwrite existing object at {storage_path}"
                )
            if resp.status_code >= 400:
                raise RuntimeError(
                    f"Supabase Storage upload failed ({resp.status_code})."
                )

    async def _download_from_supabase(self, storage_path: str) -> bytes:
        base_url = self.settings.supabase_url.rstrip("/")
        bucket = quote(self.settings.supabase_storage_bucket, safe="")
        encoded_path = quote(storage_path, safe="/")
        url = f"{base_url}/storage/v1/object/{bucket}/{encoded_path}"

        headers = {
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "apikey": self.settings.supabase_service_role_key,
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code == 404:
                raise FileNotFoundError(f"Original PDF not found at {storage_path}")
            if resp.status_code >= 400:
                raise RuntimeError(
                    f"Supabase Storage download failed ({resp.status_code})."
                )
            return resp.content

