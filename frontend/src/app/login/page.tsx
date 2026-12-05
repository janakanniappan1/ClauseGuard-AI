"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, AlertCircle } from "lucide-react";
import { ClauseGuardLogo } from "@/components/brand/ClauseGuardLogo";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError("Please enter both your workspace username and password.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !data.ok) {
        setError(data.error || "Invalid credentials. Please try again.");
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to reach the authentication service. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F7F8F7] px-4 py-12 text-[#172B27] sm:px-6">
      <div className="mx-auto w-full max-w-[440px]">
        {/* Brand header */}
        <div className="mb-8 flex flex-col items-center text-center">
          <ClauseGuardLogo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#52615B]">
            Understand requirements. Verify evidence. Prepare with confidence.
          </p>
        </div>

        {/* Login card */}
        <div className="rounded-[16px] border border-[#E7EDE9] bg-white p-6 shadow-[0_2px_8px_rgba(23,43,39,0.05)] sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-[#172B27]">
              Sign in to workspace
            </h1>
            <p className="mt-1 text-sm text-[#52615B]">
              Enter your hackathon demo credentials to access ClauseGuard AI.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-[10px] border border-[#E7EDE9] bg-[#FDECEC] px-3.5 py-3 text-sm text-[#7A1F1F]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-sm font-medium text-[#172B27]"
              >
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                placeholder="Enter workspace username"
                className="cg-transition w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] placeholder:text-[#52615B]/60 focus:border-[#28745C] focus:ring-2 focus:ring-[#28745C]/15 focus:outline-none disabled:bg-[#F7F8F7] disabled:opacity-70"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-[#172B27]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  placeholder="Enter password"
                  className="cg-transition w-full rounded-[10px] border border-[#E7EDE9] bg-white py-2.5 pr-11 pl-3.5 text-sm text-[#172B27] placeholder:text-[#52615B]/60 focus:border-[#28745C] focus:ring-2 focus:ring-[#28745C]/15 focus:outline-none disabled:bg-[#F7F8F7] disabled:opacity-70"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  disabled={loading}
                  className="cg-transition absolute top-1/2 right-2 -translate-y-1/2 rounded-[8px] p-1.5 text-[#52615B] hover:bg-[#F7F8F7] hover:text-[#172B27] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#28745C]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="cg-transition mt-2 flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#173F36] px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#28745C] disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28745C]"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Sign in</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex items-center gap-2 rounded-[10px] bg-[#E8F3EC]/70 px-3.5 py-2.5 text-xs text-[#173F36]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#28745C]" aria-hidden="true" />
            <span>
              Protected by HTTP-only server-signed session cookies.
            </span>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-[#52615B]">
          ClauseGuard AI · Tender Evidence Intelligence for Indian MSMEs
        </p>
      </div>
    </div>
  );
}

