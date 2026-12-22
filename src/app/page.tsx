"use client";

import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { PublicCatalog } from "@/components/PublicCatalog";
import { Dashboard } from "@/components/Dashboard";

export default function HomePage() {
  return (
    <>
      <AuthLoading>
        <div className="min-h-screen flex items-center justify-center bg-stone-50 text-sm text-stone-500">
          Loading LendLoop...
        </div>
      </AuthLoading>
      <Unauthenticated>
        <PublicCatalog />
      </Unauthenticated>
      <Authenticated>
        <Dashboard />
      </Authenticated>
    </>
  );
}
