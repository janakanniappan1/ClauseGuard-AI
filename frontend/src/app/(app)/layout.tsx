import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getServerSession } from "@/lib/server-session";

async function AuthenticatedGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  return <AppShell username={session.username}>{children}</AppShell>;
}

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F8F7]" aria-busy="true" />
      }
    >
      <AuthenticatedGate>{children}</AuthenticatedGate>
    </Suspense>
  );
}
