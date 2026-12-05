import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  validateDemoCredentials,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      username?: unknown;
      password?: unknown;
    };

    const username = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username.trim() || !password) {
      return NextResponse.json(
        { error: "Please enter both username and password." },
        { status: 400 }
      );
    }

    const { valid, configured } = validateDemoCredentials(username, password);

    if (!configured) {
      return NextResponse.json(
        {
          error:
            "Demo authentication is not configured on the server. Check environment variables.",
        },
        { status: 500 }
      );
    }

    if (!valid) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    const canonicalUsername =
      process.env.CLAUSEGUARD_DEMO_USERNAME?.trim() || username.trim();
    const token = await signSessionToken(canonicalUsername);

    const response = NextResponse.json(
      { ok: true, username: canonicalUsername },
      { status: 200 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to process login request." },
      { status: 400 }
    );
  }
}

