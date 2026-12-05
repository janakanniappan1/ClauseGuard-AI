import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { getServerSession } from "@/lib/server-session";

async function DashboardSessionGate() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  return <DashboardClient username={session.username} />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[400px] rounded-[16px] bg-white/50" aria-busy="true" />
      }
    >
      <DashboardSessionGate />
    </Suspense>
  );
}
