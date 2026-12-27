import { Suspense } from "react";
import CompanyAdminClient from "./company-admin-client";

export default function CompanyAdminPage() {
  return (
    <Suspense fallback={<CompanyAdminLoading />}>
      <CompanyAdminClient />
    </Suspense>
  );
}

function CompanyAdminLoading() {
  return (
    <div className="min-h-screen bg-[var(--warm-platinum)] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[var(--royal-sapphire)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

