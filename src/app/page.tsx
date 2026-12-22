import Link from "next/link";

const NAV_CARDS = [
  {
    title: "Super Admin",
    description: "Register & manage organizations",
    href: "/super-admin",
    icon: "shield",
  },
  {
    title: "Company Admin",
    description: "Manage invite codes & review reports",
    href: "/company-admin",
    icon: "building",
  },
  {
    title: "Employee Onboarding",
    description: "Redeem invite code & generate anonymous identity",
    href: "/onboard",
    icon: "user",
  },
  {
    title: "Submit & Track Report",
    description: "Submit anonymous report or check status by ID",
    href: "/submit-report",
    icon: "document",
  },
];

const WORKFLOW_STEPS = [
  {
    step: 1,
    title: "Register Organization",
    description: "Super admin registers company with wallet signature",
  },
  {
    step: 2,
    title: "Create Invite Codes",
    description: "Company admin generates secure invite codes",
  },
  {
    step: 3,
    title: "Onboard Employees",
    description: "Employees redeem codes to create anonymous identities",
  },
  {
    step: 4,
    title: "Submit Reports",
    description: "Submit & track anonymous reports securely",
  },
];

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
      />
    </svg>
  );
}

function BuildingIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21"
      />
    </svg>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
      />
    </svg>
  );
}

function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
      />
    </svg>
  );
}

function NavCardIcon({ icon, className }: { icon: string; className?: string }) {
  switch (icon) {
    case "shield":
      return <ShieldIcon className={className} />;
    case "building":
      return <BuildingIcon className={className} />;
    case "user":
      return <UserIcon className={className} />;
    case "document":
      return <DocumentIcon className={className} />;
    default:
      return null;
  }
}

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <section className="px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-6 inline-flex items-center rounded-full bg-blue-50 px-4 py-2 dark:bg-blue-900/20">
            <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
              Zero-Knowledge Cryptography
            </span>
          </div>
          <h1 className="mb-6 text-4xl font-bold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50">
            ZK-Whisper
          </h1>
          <p className="mb-4 text-xl text-zinc-600 dark:text-zinc-400">
            Anonymous Whistleblowing Platform
          </p>
          <p className="mx-auto max-w-2xl text-base text-zinc-500 dark:text-zinc-500">
            A secure platform for anonymous reporting built with Next.js, SIWE wallet authentication,
            client-side cryptography, Sepolia smart contracts, and Prisma with Neon PostgreSQL.
            Your identity is protected using zero-knowledge proofs.
          </p>
        </div>
      </section>

      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {NAV_CARDS.map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-lg border border-zinc-200 bg-white p-6 shadow-sm transition-all hover:border-blue-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-blue-700"
              >
                <div className="mb-4 inline-flex rounded-lg bg-blue-50 p-3 dark:bg-blue-900/20">
                  <NavCardIcon
                    icon={card.icon}
                    className="h-6 w-6 text-blue-600 dark:text-blue-400"
                  />
                </div>
                <h3 className="mb-2 text-lg font-semibold text-zinc-900 group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400">
                  {card.title}
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{card.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-200 bg-white px-4 py-16 sm:px-6 lg:px-8 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto max-w-5xl">
          <h2 className="mb-12 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            How It Works
          </h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-lg font-bold text-green-700 dark:bg-green-900/20 dark:text-green-400">
                  {item.step}
                </div>
                <h3 className="mb-2 font-semibold text-zinc-900 dark:text-zinc-100">
                  {item.title}
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-200 px-4 py-8 dark:border-zinc-800">
        <div className="mx-auto max-w-5xl text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-500">
            Built with Next.js, TypeScript, Tailwind CSS, Prisma, and Ethereum
          </p>
        </div>
      </footer>
    </div>
  );
}