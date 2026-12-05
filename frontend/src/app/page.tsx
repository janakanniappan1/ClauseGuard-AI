import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/server-session";

async function HomeRedirect(): Promise<React.ReactNode> {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }
  redirect("/login");
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F8F7]" aria-busy="true" />
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}
