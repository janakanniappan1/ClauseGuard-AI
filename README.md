# ClauseGuard AI

> **Understand requirements. Verify evidence. Prepare with confidence.**

An AI-powered **Tender Evidence Intelligence Agent** built for Indian MSMEs and government/PSU suppliers.

---

## 1. Problem & Target Users

Indian MSMEs and suppliers bidding on **GeM, CPPP, and PSU tenders** face a critical bottleneck: tender PDFs are long, bilingual, and packed with buried eligibility rules, turnover/EMD/ePBG conditions, and external annexures. Missing a single mandatory document or submitting an expired certificate leads to automatic technical disqualification.

**Target Users:** Indian MSMEs, medical/industrial equipment suppliers, service providers, and bid-operations teams preparing government tender submissions.

---

## 2. Solution & Key Differentiators

ClauseGuard AI turns tender preparation from manual guesswork into a **traceable, evidence-backed workflow**:

- **Zero-Hallucination Source Traceability**: Every extracted requirement, risk, evidence fact, and AI Copilot answer is tied to an exact **1-indexed PDF page number**, verbatim excerpt, and clause reference where present.
- **Strict Documentary Verification**: User-entered Company Profile fields are explicitly treated as *unverified* context and never mark a requirement `MATCHED` without verified supporting PDFs in the Evidence Vault.
- **Honest Gap & Limitation Reporting**: Missing external attachments (e.g., Buyer-Added ATC or external technical specification links), expired certificates, and ambiguous clauses are flagged for human review rather than fabricated.
- **No Fake Bid-Win Probabilities**: Readiness reports use transparent, evidence-based labels (`Evidence Ready for Review`, `Action Required`, `Significant Gaps Identified`, `Insufficient Information`) with an explicit advisory disclaimer.

---

## 3. Architecture & Technology Stack

```
┌───────────────────────────┐       HTTP / JSON       ┌───────────────────────────────┐
│   Next.js 16.5 Frontend   │ ──────────────────────► │    Python FastAPI Backend     │
│  App Router · TypeScript  │                         │  Pydantic v2 · pypdf · httpx  │
│  Tailwind CSS · Motion    │ ◄────────────────────── │  Google GenAI · ReportLab     │
│  HTTP-Only Session Auth   │                         │  SQLite + Local Disk Fallback │
└───────────────────────────┘                         └───────────────────────────────┘
```

- **Frontend**: Next.js 16.5 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide icons, `motion` for React, `Geist` typography.
- **Backend**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2 & Pydantic Settings.
- **AI & Models**: Google Gemini API via official `google-genai` SDK (`GEMINI_MODEL=gemini-3.8-flash`, configurable via environment variable; server-side only).
- **PDF Processing & Export**: `pypdf` (page-preserving text extraction) and `reportlab` (multi-page Bid Readiness Report PDF export).
- **Persistence (Active Local Mode)**: SQLite (`backend/data/tenders.db` with foreign keys enabled) + local immutable PDF storage (`backend/data/uploads/`). Supabase PostgreSQL & Storage DDL are prepared in `backend/supabase/schema.sql` for post-hackathon migration.

---

## 4. Features & End-to-End Workflow

1. **Workspace Authentication (`/login`)**: Server-side validated demo login with HMAC-SHA256 signed `HttpOnly` session cookies.
2. **Dashboard (`/dashboard`)**: Quiet Forest workspace with live tender summary counts, recent tenders list, quick actions, and collapsible AI Assistant preview.
3. **Tender Upload & AI Analysis (`/tender-analysis`)**:
   - PDF-only upload with extension, MIME, `%PDF-` magic header, size (max 25 MB), and non-empty validation; original PDFs are preserved without silent overwrites.
   - Structured Gemini extraction across **Tender Overview**, **Eligibility**, **Financial**, **Technical**, **Mandatory Documents**, **Important Dates**, and **Risk & Ambiguity Alerts**, with clickable `Page X` source navigation.
4. **Company Profile (`/company-profile`)**: Create/edit organisation details, clearly labelled `User-entered (Unverified)`.
5. **Evidence Vault (`/evidence-vault`)**: Upload supporting PDFs across 10 statutory/experience categories, run Gemini fact extraction with page citations, detect expired certificates, and delete documents with confirmation.
6. **Requirement Matching (`/tender-analysis`)**: Evaluates every tender requirement as `MATCHED`, `MISSING`, `UNCLEAR`, `NEEDS_HUMAN_REVIEW`, or `NOT_VERIFIABLE` with supporting document & page references.
7. **Grounded AI Tender Copilot (`/ai-assistant`)**: Per-tender Q&A grounded in extracted tender pages, Evidence Vault facts, and matching results, with clickable citation pills opening **Source Citation Preview**.
8. **Bid Readiness Report & PDF Export (`/reports`)**: Generates readiness summary, preparation checklist, risks/expired certificate alerts, downloadable branded PDF (`/api/reports/[tenderId]/pdf`), and **Workspace Audit Trail**.

---

## 5. Local Setup Instructions

### Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.11+ and **pip**
- **Google Gemini API Key**

### Environment Variables
See `.env.example` for the full template. Configure:

1. `frontend/.env.local`:
   - `CLAUSEGUARD_DEMO_USERNAME=Cartford tech`
   - `CLAUSEGUARD_DEMO_PASSWORD=Cart@1234`
   - `CLAUSEGUARD_SESSION_SECRET=<32+ character random hex string>`
   - `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`

2. `backend/.env`:
   - `ENVIRONMENT=development`
   - `BACKEND_PORT=8000`
   - `FRONTEND_ORIGIN=http://localhost:3000`
   - `LOG_LEVEL=INFO`
   - `GEMINI_API_KEY=<your Gemini API key>`
   - `GEMINI_MODEL=gemini-3.8-flash`
   - Leave `SUPABASE_URL=` and `SUPABASE_SERVICE_ROLE_KEY=` blank for local SQLite + disk mode.

### Run Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Run Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### Demo Credentials
- **Username**: `Cartford tech`
- **Password**: `Cart@1234`

---

## 6. Test Results

- **Backend Automated Suite** (`.\.venv\Scripts\python.exe -m pytest -v` in `backend/`): **19/19 passed** covering Phase 2 PDF validation/extraction/retry, Phase 3 structured analysis/chunking/traceability/error handling, Phase 4 company profile/evidence vault/expiry/matching, and Phase 5 copilot/PDF report/audit trail.
- **Frontend Production Build** (`npm run build` in `frontend/`): **Passed** (exit code 0; TypeScript check and all 14 App Router routes compiled).
- **Live Real-Tender Validation**: Tested end-to-end against the 7-page Raman Research Institute GeM tender (`GEM/2026/B/7994638`, labelled `HISTORICAL / CLOSED TENDER`), extracting 16 requirements, 4 risks (including missing external specification & ATC links), grounded Copilot citations, and a 4-page Bid Readiness PDF.

---

## 7. Known Limitations & Demo Data Disclaimer

- **No OCR**: PDF ingestion uses `pypdf` text extraction; scanned/image-only PDFs or complex diagrams without text streams are flagged honestly rather than OCR'd.
- **External Tender Attachments**: Hyperlinked external GeM files (e.g., Buyer-Added ATC or separate Buyer Specification PDFs) are flagged as missing attachments when not embedded in the uploaded PDF.
- **Local Persistence Mode**: Supabase is intentionally disabled for the hackathon demo; data is stored in local SQLite (`backend/data/tenders.db`) and `backend/data/uploads/`.
- **Demo Data Disclaimer**:
  - The **Raman Research Institute Desktop Computers tender (`GEM/2026/B/7994638`)** is a **HISTORICAL / CLOSED TENDER** used strictly for demonstration and validation.
  - The **Company Profile** and **Evidence Vault** sample PDFs (`demo_udyam_certificate.pdf`, `demo_expired_iso_certificate.pdf`, `demo_experience_letter_unclear.pdf`) are synthetic **DEMO SAMPLE** records and do not represent a real company.
  - Bid Readiness Reports and Copilot outputs are **AI-assisted preparation tools**, not legal compliance certificates or guarantees of bid acceptance.
