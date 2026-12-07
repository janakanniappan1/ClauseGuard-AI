# ClauseGuard AI — Tender Evidence Intelligence Agent

> **Understand requirements. Verify evidence. Prepare with confidence.**

- **Hackathon**: Homingo Hackathon — Edition 01
- **Track**: Agents Track
- **Repository**: https://github.com/janakanniappan1/ClauseGuard-AI

### Submission Links
- **Demo Video**: `[PLACEHOLDER — Add final demo video URL]`
- **Pitch Deck**: `[PLACEHOLDER — Add final pitch deck URL]`
- **Live Website (Optional)**: `[PLACEHOLDER — Add live deployment URL if applicable]`

---

## 1. Problem Statement

Indian MSMEs and suppliers participating in **GeM, CPPP, and PSU tenders** face high disqualification rates due to complex, multi-page, often bilingual tender documents. Critical eligibility rules (turnover thresholds, prior experience, EMD/ePBG terms, Make in India preferences, and mandatory attachments) are buried across dozens of clauses and external Buyer-Added ATC links. Missing a single mandatory document or submitting an expired certificate leads to technical rejection.

## 2. Proposed Solution

**ClauseGuard AI** is an evidence-grounded AI agent that transforms tender PDFs and company supporting documents into a **traceable, auditable bid-readiness workflow**:
- Extracts structured tender requirements, dates, financials, and risks with exact **1-indexed PDF page numbers** and verbatim excerpts.
- Verifies uploaded company PDFs in an **Evidence Vault**, extracting factual claims and checking explicit expiry dates.
- Matches each tender requirement strictly against verified documentary proof (never treating unverified user-entered profile text as proof).
- Provides a **Grounded AI Tender Copilot** with clickable source citations and exports a **Bid Readiness PDF Report** backed by a full **Audit Trail**.

## 3. Target Users

- **Indian MSMEs & Manufacturers** bidding on GeM, CPPP, and PSU procurements.
- **Medical, Industrial & IT Suppliers** managing recurring statutory and technical compliance packages.
- **Bid Operations & Compliance Teams** reviewing tender eligibility and preparing submission checklists.

## 4. Key Features

- **Server-Side Protected Workspace**: Login validated against server-side environment variables with HMAC-SHA256 signed `HttpOnly` session cookies.
- **Tender Ingestion & Page-Preserving Extraction**: PDF-only upload with extension, MIME, `%PDF-` magic header, size, and non-empty checks; original PDFs preserved without silent overwrites.
- **Structured Tender Intelligence**: Categorized extraction across Tender Overview, Eligibility, Financial, Technical, Mandatory Documents, Important Dates, and Risk & Ambiguity Alerts.
- **Company Profile (`User-entered / Unverified`)**: Editable organization context clearly separated from verified documentary evidence.
- **Evidence Vault**: 10 statutory/experience document categories, Gemini fact extraction, explicit expiry detection, human-review flagging, and safe deletion.
- **Requirement-to-Evidence Matching**: Deterministic + AI evaluation returning `MATCHED`, `MISSING`, `UNCLEAR`, `NEEDS_HUMAN_REVIEW`, or `NOT_VERIFIABLE` with source document & page citations.
- **Grounded AI Tender Copilot**: Per-tender Q&A with anti-prompt-injection framing and clickable citation pills opening **Source Citation Preview**.
- **Bid Readiness Report & PDF Export**: Transparent readiness labels (`Evidence Ready for Review`, `Action Required`, `Significant Gaps Identified`, `Insufficient Information`), preparation checklist, multi-page branded PDF export (`reportlab`), and workspace **Audit Trail**.

## 5. AI Agent Workflow & Uncertainty Handling

```
Tender PDF + Company Profile + Evidence Documents
  → Tender Requirement Extraction (page-numbered, chunked, Pydantic-validated)
  → Evidence Fact Extraction (verbatim excerpts + explicit issue/expiry dates)
  → Requirement-to-Evidence Matching
      ├── MATCHED
      ├── MISSING
      ├── UNCLEAR
      ├── NEEDS_HUMAN_REVIEW
      └── NOT_VERIFIABLE
  → Contextual AI Copilot (with clickable PDF page & document citations)
  → Bid Readiness PDF Report (with advisory disclaimer)
  → Audit Trail
```

### How Uncertainty & Human Verification Are Handled
- **Excerpt Verification**: Every extracted tender requirement and evidence fact is checked against the original extracted page text; if an excerpt cannot be verified on the claimed page, `needs_human_review` is automatically set to `true`.
- **Expired & Unverified Guards**: Expired certificates (`expiry_date < today`) or documents flagged for review cannot support a `MATCHED` status and are downgraded to `NEEDS_HUMAN_REVIEW`.
- **Unverified Profile Separation**: User-entered Company Profile fields never satisfy documentary requirements on their own.
- **Missing External Attachments & Ambiguity**: Hyperlinked external specifications/ATC documents are flagged as high-severity risks without fabricating their contents, and the Copilot explicitly responds `"Not found in the available documents."` when evidence is absent. Human sign-off is required before bid submission.

## 6. System Architecture

```
┌───────────────────────────┐       HTTP / JSON       ┌───────────────────────────────┐
│   Next.js 16.5 Frontend   │ ──────────────────────► │    Python FastAPI Backend     │
│  App Router · TypeScript  │                         │  Pydantic v2 · pypdf · httpx  │
│  Tailwind CSS · Motion    │ ◄────────────────────── │  Google GenAI · ReportLab     │
│  HTTP-Only Session Auth   │                         │  SQLite + Local Disk Storage  │
└───────────────────────────┘                         └───────────────────────────────┘
```

## 7. Technology Stack

- **Frontend**: Next.js 16.5 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Motion for React (`motion`), `Geist` typography.
- **Backend**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`, `httpx`, `python-multipart`.
- **PDF & Reporting**: `pypdf` (text extraction), `reportlab` (PDF generation).
- **Database & Storage**: SQLite (`backend/data/tenders.db` with foreign keys enabled) and local disk storage (`backend/data/uploads/`). PostgreSQL & Storage DDL are included in `backend/supabase/schema.sql` for future cloud migration.

## 8. Gemini API Integration & Model Information

- **SDK**: Official `google-genai` Python SDK (`from google import genai; from google.genai import types`).
- **Model**: Configurable via `GEMINI_MODEL` (default: `gemini-3.8-flash`).
- **Structured Outputs**: Uses `response_mime_type="application/json"` and `response_schema=<PydanticModel>` across tender analysis, evidence extraction, requirement matching, and grounded Copilot responses.
- **Server-Side Only**: `GEMINI_API_KEY` is loaded strictly on the FastAPI backend and never exposed to frontend JavaScript.

## 9. Project Directory Structure

```
.
├── .env.example                    # Environment variable template (placeholders only)
├── .gitignore                      # Excludes .env*, data/, .venv/, node_modules/, .next/
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── supabase/schema.sql         # Reference PostgreSQL DDL
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint, CORS, error handling
│   │   ├── core/                   # Settings & secret-safe logging
│   │   ├── schemas/                # Pydantic v2 models (Phases 3–5)
│   │   ├── services/               # PDF processor, storage, analyzers, matcher, copilot, report PDF
│   │   └── api/v1/                 # REST endpoints (tenders, company_profile, evidence, copilot, reports)
│   └── tests/                      # Automated pytest suites (19 tests)
└── frontend/
    ├── package.json
    └── src/
        ├── proxy.ts                # Session route protection
        ├── lib/                    # Auth helpers & typed API clients
        ├── app/                    # App Router pages & Next.js auth/PDF API routes
        └── components/             # Quiet Forest UI, dashboard, tender, evidence, copilot & report views
```

## 10. Installation & Local Setup

### Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.11+ and **pip**
- **Google Gemini API Key**

### Environment Variable Configuration
Copy variable names from `.env.example` into `frontend/.env.local` and `backend/.env` (never commit real `.env` files):

- **`frontend/.env.local`**:
  - `CLAUSEGUARD_DEMO_USERNAME` — Workspace login username
  - `CLAUSEGUARD_DEMO_PASSWORD` — Workspace login password
  - `CLAUSEGUARD_SESSION_SECRET` — Random 32+ character secret for signing session cookies
  - `NEXT_PUBLIC_API_BASE_URL` — Backend URL (e.g., `http://localhost:8000`)
- **`backend/.env`**:
  - `ENVIRONMENT=development`
  - `BACKEND_PORT=8000`
  - `FRONTEND_ORIGIN=http://localhost:3000`
  - `LOG_LEVEL=INFO`
  - `GEMINI_API_KEY` — Server-side Google Gemini API key
  - `GEMINI_MODEL=gemini-3.8-flash`
  - Leave `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` blank for local SQLite + disk mode.

### Startup Commands

**Backend (FastAPI):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend (Next.js):**
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` and sign in using the credentials configured in `frontend/.env.local`.

## 11. Complete Demo Workflow

1. **Login (`/login`)**: Authenticate with the configured workspace credentials.
2. **Dashboard (`/dashboard`)**: Review live tender summary counts, recent tenders, and quick actions.
3. **Tender Upload & Analysis (`/tender-analysis`)**: Upload a PDF (or inspect the **HISTORICAL / CLOSED TENDER — RRI Desktop Computers (`GEM/2026/B/7994638`)**), review extracted requirements & missing-attachment risks, and click `Page X` links to jump to source pages.
4. **Company Profile (`/company-profile`) & Evidence Vault (`/evidence-vault`)**: Review synthetic **DEMO SAMPLE** company profile (`User-entered / Unverified`) and supporting PDFs (`demo_udyam_certificate.pdf`, `demo_expired_iso_certificate.pdf`, `demo_experience_letter_unclear.pdf`).
5. **Requirement Matching (`/tender-analysis`)**: Run **Match with Evidence Vault** to inspect `MATCHED`, `MISSING`, `UNCLEAR`, `NEEDS_HUMAN_REVIEW`, and `NOT_VERIFIABLE` statuses.
6. **AI Tender Copilot (`/ai-assistant`)**: Ask tender/evidence questions and click citation pills to preview exact source pages.
7. **Bid Readiness Report & Audit Trail (`/reports`)**: View readiness label, checklist, export the multi-page PDF report, and inspect the workspace audit trail.

## 12. Verified Testing & Evaluation Results

- **Backend Automated Tests** (`.\.venv\Scripts\python.exe -m pytest -v` in `backend/`): **19/19 passed**.
- **Frontend Production Build** (`npm run build` in `frontend/`): **Passed** (exit code `0`, all 14 routes compiled).
- **Seven Frontend Routes Verified**: `/dashboard`, `/tender-analysis`, `/evidence-vault`, `/reports`, `/ai-assistant`, `/company-profile`, `/settings` rendered with `0` console errors.
- **Historical RRI Tender Analysis (`GEM/2026/B/7994638`)**: Extracted **16 requirements** and **4 risks** (including missing external Buyer Specification and Buyer-Added ATC attachments).
- **Copilot, PDF Report & Audit Trail**: Copilot source references verified; Bid Readiness PDF export (`11,807 bytes`, 4 pages) and Audit Trail verified end-to-end.

## 13. Limitations & Future Improvements

- **No Scanned PDF OCR**: Only text-based PDFs are extracted (`pypdf`); scanned/image-only PDFs are flagged rather than OCR'd.
- **External Tender Attachments**: Hyperlinked external GeM/CPPP documents (e.g., Buyer-Added ATC or separate technical specifications) must be uploaded separately.
- **Human Verification Required**: AI outputs and readiness reports are advisory preparation aids and do not guarantee tender eligibility, legal compliance, or automated bid submission.
- **Free-Tier Hosting Considerations**: Render Free deployments may experience cold-start sleep, ephemeral local storage without a persistent disk, or transient upstream Gemini API errors (including regional egress restrictions).
- **Future Work**: OCR support for scanned PDFs, full Supabase PostgreSQL + private Storage migration (`Phase4Repository` / `Phase5Repository`), and multi-workspace user management.

## 14. Security & Data Privacy

- All secrets (`GEMINI_API_KEY`, `CLAUSEGUARD_SESSION_SECRET`, `CLAUSEGUARD_DEMO_PASSWORD`) are stored strictly in server-side `.env` files excluded by `.gitignore`.
- Internal storage paths (`storage_path`) are stripped from Evidence Vault API responses.
- Audit logs record action types, record IDs, and non-sensitive metadata without storing API keys, passwords, or personal data.
- Demo records use clearly labelled synthetic **DEMO SAMPLE** files and a **HISTORICAL / CLOSED TENDER** PDF.
