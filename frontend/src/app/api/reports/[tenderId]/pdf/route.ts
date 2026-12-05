import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenderId: string }> }
) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tenderId } = await context.params;
  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";

  const backendRes = await fetch(
    `${apiBase}/api/v1/tenders/${encodeURIComponent(tenderId)}/report/pdf`,
    { cache: "no-store" }
  );

  if (!backendRes.ok) {
    return NextResponse.json(
      { error: "Unable to export PDF report." },
      { status: backendRes.status }
    );
  }

  const pdfBuffer = await backendRes.arrayBuffer();
  const disposition =
    backendRes.headers.get("content-disposition") ||
    `attachment; filename="ClauseGuard_Report_${tenderId}.pdf"`;

  return new NextResponse(pdfBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
    },
  });
}

