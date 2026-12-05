"""Phase 5 Bid Readiness Report builder and ReportLab PDF exporter."""

from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.schemas.phase5 import (
    BidReadinessReportData,
    ReadinessLabel,
    ReportSummaryCounts,
)

DISCLAIMER_TEXT = (
    "AI-Assisted Preparation Report: This document is generated from extracted tender text "
    "and uploaded company evidence to support internal bid preparation. It is NOT a legal "
    "compliance certificate, procurement eligibility determination, or guarantee of bid acceptance."
)


def determine_readiness_label(
    summary: ReportSummaryCounts,
    risks: List[Dict[str, Any]],
    expired_certs: List[Dict[str, Any]],
    has_analysis: bool,
) -> tuple[ReadinessLabel, str]:
    """Determine transparent readiness label without misleading percentages or win probabilities."""
    if not has_analysis or summary.total_requirements == 0:
        return (
            "Insufficient Information",
            "Tender requirements have not been fully extracted yet, so bid readiness cannot be evaluated.",
        )

    high_risks = [r for r in risks if r.get("severity") == "High"]
    if summary.missing > 0 or len(expired_certs) > 0 or len(high_risks) > 0:
        reasons = []
        if summary.missing > 0:
            reasons.append(f"{summary.missing} missing requirement(s)")
        if len(expired_certs) > 0:
            reasons.append(f"{len(expired_certs)} expired certificate(s)")
        if len(high_risks) > 0:
            reasons.append(f"{len(high_risks)} high-severity tender risk(s)")
        return (
            "Significant Gaps Identified",
            f"Significant gaps require resolution before submission: {', '.join(reasons)}.",
        )

    if (
        summary.unclear > 0
        or summary.needs_human_review > 0
        or summary.not_verifiable > 0
    ):
        return (
            "Action Required",
            f"No missing items, but {summary.unclear} unclear, {summary.needs_human_review} human-review, and {summary.not_verifiable} non-verifiable item(s) require verification.",
        )

    return (
        "Evidence Ready for Review",
        f"All {summary.total_requirements} evaluated requirement(s) are supported by verified Evidence Vault documents and ready for final human sign-off.",
    )


def build_bid_readiness_report(
    tender: Dict[str, Any],
    tender_analysis: Optional[Dict[str, Any]],
    company_profile: Optional[Dict[str, Any]],
    evidence_docs: List[Dict[str, Any]],
    matching: Optional[Dict[str, Any]],
    model_name: str,
    analysis_version: str,
) -> BidReadinessReportData:
    """Assemble deterministic BidReadinessReportData from verified Phase 3 & 4 records."""
    now_iso = datetime.now(timezone.utc).isoformat()
    has_analysis = bool(tender_analysis and tender_analysis.get("status") == "Completed")
    requirements = (tender_analysis or {}).get("requirements", [])
    risks = (tender_analysis or {}).get("risks", [])
    matches = (matching or {}).get("matches", [])
    match_by_req = {m["requirement_id"]: m for m in matches}

    breakdown: List[Dict[str, Any]] = []
    missing_docs: List[Dict[str, Any]] = []
    checklist: List[str] = []

    for req in requirements:
        req_id = req["requirement_id"]
        m = match_by_req.get(req_id)
        status = m["match_status"] if m else "NOT_VERIFIABLE"
        explanation = (
            m["explanation"]
            if m
            else "Evidence matching has not been executed for this requirement yet."
        )
        ev_names = m.get("evidence_document_names", []) if m else []
        ev_pages = m.get("evidence_page_numbers", []) if m else []

        row = {
            "requirement_id": req_id,
            "category": req.get("category"),
            "title": req.get("title"),
            "tender_page": req.get("page_number"),
            "tender_clause": req.get("clause_reference"),
            "match_status": status,
            "explanation": explanation,
            "evidence_documents": ev_names,
            "evidence_pages": ev_pages,
            "human_review_reason": m.get("human_review_reason") if m else None,
        }
        breakdown.append(row)

        if status == "MISSING":
            missing_docs.append(
                {
                    "requirement_id": req_id,
                    "title": req.get("title"),
                    "tender_page": req.get("page_number"),
                    "explanation": explanation,
                }
            )
            checklist.append(
                f"[{req_id}] Obtain and upload supporting document for '{req.get('title')}' (Tender Page {req.get('page_number')})."
            )
        elif status in ("UNCLEAR", "NEEDS_HUMAN_REVIEW", "NOT_VERIFIABLE"):
            checklist.append(
                f"[{req_id}] Manually verify '{req.get('title')}' ({status}): {m.get('human_review_reason') or explanation}"
            )

    expired_certs = [
        {
            "document_id": d["id"],
            "filename": d["original_filename"],
            "category": d["document_category"],
            "expiry_date": d.get("expiry_date"),
        }
        for d in evidence_docs
        if d.get("verification_status") == "Expired"
    ]
    for exp in expired_certs:
        checklist.append(
            f"Renew expired certificate '{exp['filename']}' (expired {exp.get('expiry_date') or 'date stated in document'})."
        )

    for risk in risks:
        checklist.append(
            f"[{risk.get('risk_id', 'RISK')}] {risk.get('suggested_action', risk.get('title'))}"
        )

    if not checklist and has_analysis:
        checklist.append("Conduct final human pre-submission sign-off on all matched documents.")

    summary = ReportSummaryCounts(
        total_requirements=len(breakdown),
        matched=sum(1 for r in breakdown if r["match_status"] == "MATCHED"),
        missing=sum(1 for r in breakdown if r["match_status"] == "MISSING"),
        unclear=sum(1 for r in breakdown if r["match_status"] == "UNCLEAR"),
        needs_human_review=sum(
            1 for r in breakdown if r["match_status"] == "NEEDS_HUMAN_REVIEW"
        ),
        not_verifiable=sum(
            1 for r in breakdown if r["match_status"] == "NOT_VERIFIABLE"
        ),
    )

    label, basis = determine_readiness_label(summary, risks, expired_certs, has_analysis)

    profile_summary = (
        {
            "legal_name": company_profile.get("legal_name") or "Not specified",
            "business_constitution": company_profile.get("business_constitution") or "Not specified",
            "gst_registration_status": company_profile.get("gst_registration_status") or "Not specified",
            "msme_udyam_status": company_profile.get("msme_udyam_status") or "Not specified",
            "is_demo_sample": bool(company_profile.get("is_demo_sample")),
            "verification_note": "User-entered (Unverified documentary proof)",
        }
        if company_profile
        else {"status": "Not configured"}
    )

    return BidReadinessReportData(
        report_id=str(uuid.uuid4()),
        tender_id=tender["id"],
        tender_title=tender.get("title") or tender["original_filename"],
        readiness_label=label,
        readiness_basis=basis,
        disclaimer=DISCLAIMER_TEXT,
        tender_overview=(tender_analysis or {}).get("overview", {}),
        company_profile_summary=profile_summary,
        summary=summary,
        requirements_breakdown=breakdown,
        detected_risks=risks,
        expired_certificates=expired_certs,
        missing_documents=missing_docs,
        preparation_checklist=checklist,
        model_name=(matching or {}).get("model_name") or (tender_analysis or {}).get("model_name") or model_name,
        analysis_version=analysis_version,
        generated_at=now_iso,
    )


def render_bid_readiness_pdf(report: Dict[str, Any]) -> bytes:
    """Render a professional, multi-page ClauseGuard AI Bid Readiness Report PDF."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
        title=f"ClauseGuard Bid Readiness Report - {report.get('tender_title', '')}",
    )

    styles = getSampleStyleSheet()
    forest_dark = colors.HexColor("#173F36")
    forest_accent = colors.HexColor("#28745C")
    forest_light = colors.HexColor("#E8F3EC")
    border_col = colors.HexColor("#E7EDE9")
    muted_col = colors.HexColor("#52615B")

    title_style = ParagraphStyle(
        "CGTitle",
        parent=styles["Heading1"],
        fontSize=18,
        leading=22,
        textColor=forest_dark,
        spaceAfter=4,
    )
    h2_style = ParagraphStyle(
        "CGH2",
        parent=styles["Heading2"],
        fontSize=12,
        leading=16,
        textColor=forest_dark,
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "CGBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#172B27"),
    )
    muted_style = ParagraphStyle(
        "CGMuted",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=12,
        textColor=muted_col,
    )

    story: List[Any] = []

    # Header
    story.append(Paragraph("ClauseGuard AI — Bid Readiness Report", title_style))
    story.append(
        Paragraph(
            f"<b>Tender:</b> {escape(str(report.get('tender_title', '')))} &nbsp;|&nbsp; "
            f"<b>Generated:</b> {escape(str(report.get('generated_at', '')))} &nbsp;|&nbsp; "
            f"<b>Model:</b> {escape(str(report.get('model_name', '')))}",
            muted_style,
        )
    )
    story.append(Spacer(1, 8))

    # Readiness Banner
    banner_data = [
        [
            Paragraph(
                f"<b>Overall Readiness: {escape(str(report.get('readiness_label', '')))}</b><br/>"
                f"{escape(str(report.get('readiness_basis', '')))}",
                body_style,
            )
        ]
    ]
    banner = Table(banner_data, colWidths=[178 * mm])
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), forest_light),
                ("BOX", (0, 0), (-1, -1), 0.75, forest_accent),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(banner)
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"<i>{escape(str(report.get('disclaimer', DISCLAIMER_TEXT)))}</i>", muted_style))

    # Summary Counts Table
    s = report.get("summary", {})
    story.append(Paragraph("1. Requirement Evaluation Summary", h2_style))
    sum_table = Table(
        [
            ["Total", "Matched", "Missing", "Unclear", "Needs Review", "Not Verifiable"],
            [
                str(s.get("total_requirements", 0)),
                str(s.get("matched", 0)),
                str(s.get("missing", 0)),
                str(s.get("unclear", 0)),
                str(s.get("needs_human_review", 0)),
                str(s.get("not_verifiable", 0)),
            ],
        ],
        colWidths=[29.6 * mm] * 6,
    )
    sum_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), forest_dark),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("GRID", (0, 0), (-1, -1), 0.5, border_col),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(sum_table)

    # Requirements Breakdown
    story.append(Paragraph("2. Requirement-by-Requirement Breakdown", h2_style))
    reqs = report.get("requirements_breakdown", [])
    if not reqs:
        story.append(Paragraph("No evaluated requirements available.", muted_style))
    else:
        req_rows = [["ID & Title", "Status", "Sources & Explanation"]]
        for r in reqs:
            ev_docs = ", ".join(r.get("evidence_documents") or []) or "None"
            ev_pages = ", ".join(str(p) for p in (r.get("evidence_pages") or []))
            ev_ref = f"{ev_docs}" + (f" (p. {ev_pages})" if ev_pages else "")
            tender_ref = f"Tender p. {r.get('tender_page', '—')}" + (
                f", {r.get('tender_clause')}" if r.get("tender_clause") else ""
            )
            req_rows.append(
                [
                    Paragraph(
                        f"<b>{escape(str(r.get('requirement_id', '')))}</b><br/>{escape(str(r.get('title', '')))}",
                        body_style,
                    ),
                    Paragraph(f"<b>{escape(str(r.get('match_status', '')))}</b>", body_style),
                    Paragraph(
                        f"{escape(str(r.get('explanation', '')))}<br/>"
                        f"<font size='8' color='#52615B'><b>Tender:</b> {escape(tender_ref)} | "
                        f"<b>Evidence:</b> {escape(ev_ref)}</font>",
                        body_style,
                    ),
                ]
            )
        req_table = Table(req_rows, colWidths=[48 * mm, 34 * mm, 96 * mm], repeatRows=1)
        req_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), forest_light),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 9),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("GRID", (0, 0), (-1, -1), 0.5, border_col),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(req_table)

    # Risks & Expired Certificates
    story.append(Paragraph("3. Detected Tender Risks & Expired Certificates", h2_style))
    risks = report.get("detected_risks", [])
    expired = report.get("expired_certificates", [])
    if not risks and not expired:
        story.append(Paragraph("No tender risks or expired certificates recorded.", muted_style))
    for rk in risks:
        story.append(
            Paragraph(
                f"• <b>[{escape(str(rk.get('severity', '')))}] {escape(str(rk.get('title', '')))}</b>: "
                f"{escape(str(rk.get('explanation', '')))}",
                body_style,
            )
        )
    for ex in expired:
        story.append(
            Paragraph(
                f"• <b>[EXPIRED] {escape(str(ex.get('filename', '')))}</b> "
                f"(Category: {escape(str(ex.get('category', '')))}, Expiry: {escape(str(ex.get('expiry_date', 'N/A')))})",
                body_style,
            )
        )

    # Preparation Checklist
    story.append(Paragraph("4. Actionable Preparation Checklist", h2_style))
    for item in report.get("preparation_checklist", []):
        story.append(Paragraph(f"• {escape(str(item))}", body_style))

    def _draw_footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(muted_col)
        canvas.drawString(
            16 * mm,
            10 * mm,
            "ClauseGuard AI · AI-Assisted Preparation Report (Not a legal compliance certificate)",
        )
        canvas.drawRightString(194 * mm, 10 * mm, f"Page {doc_obj.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buf.getvalue()

