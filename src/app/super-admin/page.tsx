import { Suspense } from "react";
import SuperAdminClient from "./super-admin-client";

export default function SuperAdminPage() {
  return (
    <Suspense fallback={<SuperAdminLoading />}>
      <SuperAdminClient />
    </Suspense>
  );
}

function SuperAdminLoading() {
  return (
    <div className="min-h-screen bg-[var(--warm-platinum)] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[var(--royal-sapphire)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

