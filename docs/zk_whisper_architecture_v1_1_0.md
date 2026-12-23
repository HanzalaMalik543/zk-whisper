# ZK-Whisper — System Architecture (v1.1.0)

| Field | Value |
| :--- | :--- |
| **Project** | ZK-Whisper — Anonymous Whistleblowing SaaS Platform (FYP) |
| **Version** | v1.1.0 (Production Baseline + Chat, Timeline, Analytics & Audit Logs) |
| **Live Deployment** | `https://zk-whisper-ten.vercel.app` |
| **Stack** | Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS, Prisma 6.2, Neon PostgreSQL, Solidity/Hardhat (Sepolia), MetaMask SIWE, Web Crypto API |
| **Companion Docs** | `docs/PRD.md` & `docs/IMPLEMENTATION_PLAN.md` |

---

## 1. High-Level System Architecture

ZK-Whisper runs as a unified full-stack Next.js application on **Vercel**, backed by **Neon PostgreSQL** and **Ethereum Sepolia** smart contracts. There is no separate backend server required.

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Browser)"]
        EMP["Anonymous Employee\n(No Wallet / Incognito)"]
        CA["Company Admin\n(MetaMask SIWE)"]
        SA["Super Admin\n(MetaMask SIWE)"]
    end

    subgraph Vercel["Vercel Platform (Next.js 16 App Router)"]
        UI["Frontend Pages (CDN)\n/submit-report · /onboard\n/company-admin · /super-admin"]
        API["Serverless API Routes\n/api/auth/* · /api/reports/*\n/api/company-admin/* · /api/super-admin/*"]
        LIB["Shared Core Libraries\nreply-token.ts · audit.ts\ncsv.ts · validators/v11.ts"]
    end

    subgraph Data["Persistence & Web3 Layer"]
        DB[("Neon PostgreSQL\nvia Prisma 6.2")]
        CHAIN["Ethereum Sepolia\nZKWhisper Smart Contract\n(v2.0 On-Chain ZK Sync)"]
    end

    EMP --> UI
    CA --> UI
    SA --> UI
    UI --> API
    API --> LIB
    API --> DB
    CA -.->|"SIWE Sign-In"| API
    SA -.->|"SIWE Sign-In"| API
    API -.->|"RPC Read/Write"| CHAIN
```

---

## 2. Trust & Privacy Boundaries

Strict separation of trust domains ensures anonymity and prevents privilege escalation:

| Actor / Zone | Can Access | Strictly Cannot Access |
| :--- | :--- | :--- |
| **Anonymous Employee** | Submit report, view status timeline via `refId`, read/write own chat via `X-Report-Token` | Any other report, org admin views, audit logs, internal `orgId` or admin wallet addresses |
| **Company Admin** | Own `session.orgId` reports, status/severity updates, follow-up chat, invites, org analytics, org CSV export, org audit logs | Other organizations' data, Super Admin controls, employee identity/IP/secrets |
| **Super Admin** | Register/pause/activate orgs, platform aggregate KPIs/trends, org directory CSV export, platform-wide audit log metadata | **Any report body, any follow-up chat message, or any employee onboarding secret** |

---

## 3. Database Schema & ER Diagram (v1.1.0)

```mermaid
erDiagram
    ORGANIZATION ||--o{ INVITE : issues
    ORGANIZATION ||--o{ REPORT : receives
    ORGANIZATION ||--o{ AUDIT_LOG : scopes
    REPORT ||--o{ REPORT_STATUS_HISTORY : tracks
    REPORT ||--o{ REPORT_MESSAGE : contains

    REPORT {
        uuid id PK
        uuid orgId FK
        string referenceId UK
        enum status
        enum severity "LOW | MEDIUM | HIGH | CRITICAL"
        string replyTokenHash "nullable for legacy v1.0.0"
        datetime createdAt
        datetime lastActivityAt
    }

    REPORT_STATUS_HISTORY {
        uuid id PK
        uuid reportId FK
        string fromStatus
        string toStatus
        string changedByRole
        string publicNote "nullable, reporter-visible"
        datetime createdAt
    }

    REPORT_MESSAGE {
        uuid id PK
        uuid reportId FK
        enum senderRole "REPORTER | COMPANY_ADMIN"
        string body "max 2000 chars"
        datetime createdAt
    }

    AUDIT_LOG {
        uuid id PK
        uuid orgId "nullable for platform actions"
        string actorWallet "lowercased"
        enum actorRole "SUPER_ADMIN | COMPANY_ADMIN"
        enum action
        enum targetType
        string targetId
        json metadata "non-PII structured diff only"
        datetime createdAt
    }
```

---

## 4. Key Runtime Flows

### 4.1 Report Submission & One-Time Reply Key Issuance

```mermaid
sequenceDiagram
    participant E as Employee Browser
    participant API as POST /api/reports
    participant DB as Neon PostgreSQL

    E->>API: Submit report + category + optional severity + onboarding proof
    API->>API: Validate with Zod + generate 256-bit replyToken
    API->>API: Compute HMAC-SHA256 replyTokenHash
    API->>DB: $transaction: create Report + initial ReportStatusHistory
    DB-->>API: Saved record
    API-->>E: 201 { referenceId, status, severity, replyToken (ONE-TIME), createdAt }
    E->>E: Display Receipt + Download .json backup (never auto-save to localStorage)
```

### 4.2 Two-Way Anonymous Follow-Up Chat

```mermaid
sequenceDiagram
    participant E as Employee (No Wallet)
    participant API as /api/reports/[refId]/messages*
    participant CA as Company Admin (SIWE)
    participant DB as Neon PostgreSQL

    E->>API: POST /messages/read (Header: X-Report-Token)
    API->>DB: Lookup Report by referenceId
    API->>API: timingSafeEqual(HMAC(token), replyTokenHash)
    alt Invalid Token
        API-->>E: 403 Forbidden
    else Legacy Report (replyTokenHash == null)
        API-->>E: 409 Conflict (chat unavailable)
    else Valid Token
        API-->>E: 200 { messages[], status, lastActivityAt }
    end

    E->>API: POST /messages (Header: X-Report-Token, body)
    API->>DB: $transaction: insert ReportMessage(REPORTER) + update lastActivityAt
    CA->>API: POST /api/company-admin/reports/[id]/messages (SIWE Cookie)
    API->>DB: $transaction: insert ReportMessage(COMPANY_ADMIN) + update lastActivityAt + write AuditLog
```

---

## 5. Application Layer Structure

```text
src/
├── app/
│   ├── submit-report/          # Submit tab, Receipt backup, Track timeline & chat
│   ├── onboard/                # Invite redemption & Web Crypto secret generator
│   ├── company-admin/          # Tabs: Overview, Reports Inbox, Invites, Audit Logs
│   ├── super-admin/            # Tabs: Overview, Organizations, Audit Logs
│   └── api/
│       ├── auth/               # MetaMask SIWE nonce, verify, session, me
│       ├── reports/            # Submit + [refId]/timeline + [refId]/messages*
│       ├── company-admin/      # org, invites, reports, analytics, export, audit-logs
│       └── super-admin/        # orgs, analytics, orgs/export, audit-logs
└── lib/
    ├── reply-token.ts          # generate / HMAC hash / timingSafeEqual verify
    ├── audit.ts                # typed writeAuditLog(tx, input) helper
    ├── csv.ts                  # formula-injection neutralization + RFC-4180 quoting
    └── validators/v11.ts       # Zod schemas for v1.1.0 endpoints
```

---

## 6. Deployment & Environment Architecture

- **Hosting:** Vercel Serverless Functions + Edge CDN (`https://zk-whisper-ten.vercel.app`).
- **Build Command:** `npx prisma generate && npx hardhat compile && npm run build`.
- **Database:** Neon PostgreSQL (`DATABASE_URL` pooled runtime, `DIRECT_URL` migrations).
- **Environment Variable Rule:** `NEXT_PUBLIC_APP_URL` must be configured as **`Config`** (not `Secret`) on Vercel (`https://zk-whisper-ten.vercel.app`) so SIWE domain validation matches production. Local `.env` retains `http://localhost:3000`.
- **Prerender Hygiene:** Dynamic API routes follow the project's Cache Components convention so static page probing does not emit `[ERROR]` logs.

---

## 7. Security Controls & Threat Mitigation

1. **Replay & Token Hijacking:** 256-bit `replyToken` sent strictly via `X-Report-Token` header or POST body (never query strings), compared in constant time via `crypto.timingSafeEqual`.
2. **Tenant Isolation:** Every Company Admin query/mutation derives `orgId` strictly from the verified server session cookie.
3. **CSV Formula Injection:** Cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'`, escaped, and served with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
4. **Transactional Audit Integrity:** All admin mutations write their corresponding `AuditLog` record inside the same `prisma.$transaction`.
5. **Anonymity Preservation:** Anonymous employee actions, IP addresses, and User-Agent headers are never written to `AuditLog`, `Report`, or `ReportMessage`.