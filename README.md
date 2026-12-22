<div align="center">

# ZK-Whisper

**A Multi-Tenant, Zero-Knowledge Anonymous Whistleblowing Platform**

*Cryptographic anonymity meets enterprise accountability — employees prove organization membership and submit untraceable reports without wallets, accounts, or exposed identities.*

[![Next.js](https://img.shields.io/badge/Next.js-16%20(Turbopack)-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM%20(Neon%20PG)-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.28-363636?style=for-the-badge&logo=solidity&logoColor=white)](https://soliditylang.org/)
[![Hardhat](https://img.shields.io/badge/Hardhat-2.28-FFF100?style=for-the-badge&logo=hardhat&logoColor=black)](https://hardhat.org/)
[![Ethereum Sepolia](https://img.shields.io/badge/Network-Sepolia%20Testnet-627EEA?style=for-the-badge&logo=ethereum&logoColor=white)](https://sepolia.etherscan.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

[Overview](#overview) • [Features](#key-features) • [Architecture](#system-architecture) • [Security](#security--privacy-model) • [API Reference](#routes--api-reference) • [Setup](#local-setup) • [Roadmap](#roadmap)

</div>

---

## Overview

Traditional workplace whistleblowing systems force employees to trust a central server not to log their IP address, session cookies, email, or login credentials. On the other hand, completely open anonymous drop-boxes suffer from spam and unverifiable submissions from outsiders.

**ZK-Whisper** resolves that tension through a **multi-tenant, cryptography-first architecture**:

- **Verified Membership, Zero Identity Exposure:** Employees redeem a one-time organization invite code to register a client-side cryptographic commitment (`SHA-256(secret)`) — the server never sees the employee's secret, name, email, or wallet.
- **Role-Separated Multi-Tenancy:** Platform-level governance (**Super Admin**) is isolated from organization-level operations (**Company Admin**), authenticated via **Sign-In with Ethereum (SIWE)** over MetaMask on Sepolia.
- **Two-Way Privacy Loop:** Reporters receive a **Report Reference ID** to anonymously check investigation status (`PENDING` → `INVESTIGATING` → `RESOLVED` / `DISMISSED`) without creating an account or leaking report contents.
- **Smart Contract Foundation:** Includes Solidity contracts (`Groth16Verifier.sol`, `ZKWhisper.sol`) compiled with Hardhat for the next-stage transition to full on-chain Groth16 zk-SNARK verification.

---

## Key Features

### Super Admin (`/super-admin`)
- Wallet-based authentication via **MetaMask + SIWE** (`personal_sign`, Sepolia Chain ID `11155111`)
- Register new organizations with assigned Company Admin wallets and domains
- Manage organization lifecycle statuses (`PENDING`, `ACTIVE`, `SUSPENDED`)
- Direct wallet disconnect using `wallet_revokePermissions` alongside server cookie invalidation

### Company Admin (`/company-admin`)
- Tenant-isolated dashboard scoped strictly to the authenticated admin's `orgId`
- Generate batches of **1–20 one-time invite codes** with optional expiration
- Copy plaintext codes **once at generation time** (only `SHA-256` peppered hashes are persisted)
- Revoke unused invite codes before redemption
- Live summary stats cards (**Total Invites**, **Used / Joined**, **Unused / Available**, **Total Reports**)
- **Submitted Reports Inbox** with category badges, expandable content preview, submission timestamps, and persistent investigation status updates (`PENDING`, `INVESTIGATING`, `RESOLVED`, `DISMISSED`)
- Direct wallet disconnect and session logout controls

### Employee Onboarding (`/onboard`)
- **Zero wallet, email, or personal info required**
- Redeem an active, unexpired organization invite code
- In-browser generation of a **32-byte random Identity Secret** via Web Crypto API (`crypto.getRandomValues`)
- Client-side derivation of the `SHA-256` identity commitment before registration
- Atomic server-side verification, invite consumption, duplicate commitment rejection (`409`), and `MerkleLeaf` index insertion
- One-time secret reveal with **Copy Secret** and **Download JSON Backup** controls plus direct navigation to `/submit-report`

### Anonymous Reporting & Tracking (`/submit-report`)
- Tabbed interface: **Submit Report** and **Track Status** (no wallet or login required)
- Load Identity Secret either by **pasting the secret** or **uploading the JSON backup file** downloaded during onboarding
- Client-side derivation of `identityCommitment` and randomized `nullifierHash` — the raw secret **never leaves the browser**
- Structured reporting form supporting 7 categories (`HARASSMENT`, `DISCRIMINATION`, `FRAUD`, `SAFETY`, `ETHICS`, `RETALIATION`, `OTHER`), title (1–150 chars), and details (1–5000 chars)
- Confirmation screen with copyable **Report Reference ID**
- **Anonymous Status Lookup** (`GET /api/reports/[id]`) returning only safe status metadata — never report content, title, organization ID, or nullifier hash

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         CLIENT (Browser)                             │
│  ┌───────────────────────┐   ┌────────────────────────────────────┐  │
│  │ Admin Interfaces      │   │ Employee Interfaces (Zero Wallet)  │  │
│  │ /super-admin          │   │ /onboard  •  /submit-report        │  │
│  │ /company-admin        │   │                                    │  │
│  │ MetaMask + SIWE       │   │ Web Crypto API:                    │  │
│  │ wallet_revokePerms    │   │ • 32B secret (stays in browser)    │  │
│  └───────────┬───────────┘   │ • commitment = SHA-256(secret)     │  │
│              │               │ • nullifierHash = SHA-256(s+t+rnd) │  │
└──────────────┼───────────────┴──────────────────┬─────────────────┘  │
               │ HttpOnly Session Cookie          │ Commitment &       │
               │ + Role / orgId Scope             │ Nullifier Only     │
               ▼                                  ▼                    │
┌──────────────────────────────────────────────────────────────────────┐
│             NEXT.JS 16 APP ROUTER (Turbopack) API LAYER              │
│  • /api/auth/*            (Nonce, SIWE Verify, Session, Logout)      │
│  • /api/super-admin/*     (Org Registration & Status Governance)     │
│  • /api/company-admin/*   (Invites, Org Info, Reports Inbox/PATCH)   │
│  • /api/onboard           (Atomic Invite Redeem & Leaf Insert)       │
│  • /api/reports           (Anonymous Submit & Safe Status Lookup)    │
│  • Zod Validation  •  Structured Logger  •  Prisma Transactions      │
└────────────────────────┬───────────────────────────┬─────────────────┘
                         │                           │
                         ▼                           ▼
┌─────────────────────────────────┐  ┌─────────────────────────────────┐
│    NEON POSTGRESQL (PRISMA)     │  │  SMART CONTRACT LAYER (SEPOLIA) │
│  • Organization  • InviteCode   │  │  • ZKWhisper.sol                │
│  • MerkleLeaf    • ReportIndex  │  │  • Groth16Verifier.sol          │
│  • SiweNonce     • RateLimit    │  │  • MockVerifier.sol (testing)   │
│  (No raw secrets, IPs, or       │  │  (Hardhat 2.28 / Solidity 0.8.28│
│   employee identifiers stored)  │  │   scaffold for Phase 10+ sync)  │
└─────────────────────────────────┘  └─────────────────────────────────┘
```

### End-to-End Workflow

```text
[1] Super Admin signs in (SIWE) ──► Registers Organization (ACTIVE) + Admin Wallet
                                              │
[2] Company Admin signs in (SIWE) ◄───────────┘
    Generates One-Time Invite Codes (SHA-256 + INVITE_PEPPER hashed in DB)
                                              │
[3] Employee opens /onboard (no wallet) ◄─────┘
    Generates 32-byte Secret in browser ──► Sends commitment only ──► Receives JSON Backup
    Server marks invite USED & inserts MerkleLeaf inside Prisma $transaction
                                              │
[4] Employee opens /submit-report (no wallet)
    Loads Secret / JSON ──► Derives commitment + nullifierHash client-side
    Submits report ──► Receives Report Reference ID (UUID)
                                              │
[5] Company Admin reviews report in /company-admin ──► Updates status
    Employee checks status via Track Status tab (GET /api/reports/[id])
```

---

## Security & Privacy Model

| Concern | Protection Implemented |
| :--- | :--- |
| **Invite Code Theft** | Codes are hashed with `SHA-256` + server-side `INVITE_PEPPER` before storage. Plaintext codes are returned once on creation and cannot be recovered from the database. |
| **Invite Replay / Race Conditions** | Redemption runs inside an atomic Prisma `$transaction`: checks existence, expiry, reuse, org `ACTIVE` status, and duplicate commitments before consuming the code and inserting the leaf. |
| **Identity Secret Exposure** | The 32-byte employee secret is created exclusively via `crypto.getRandomValues()` in the browser and never transmitted to any API endpoint or stored in PostgreSQL. |
| **Reporter Metadata Leakage** | `POST /api/reports` intentionally persists no IP addresses, session cookies, wallet addresses, or raw secrets. |
| **Duplicate Submission Replay** | Every submission requires a unique `nullifierHash` constrained by `@@unique([organizationId, nullifierHash])` in PostgreSQL; duplicates return `409 Conflict`. |
| **Status Tracking Over-Exposure** | `GET /api/reports/[id]` validates UUID syntax with Zod and applies a strict Prisma `select` returning only `reportId`, `reportNumber`, `category`, `status`, and `submittedAt` (never `title`, `content`, `organizationId`, or `nullifierHash`). |
| **SIWE Replay Attacks** | Nonces are persisted in `siwe_nonces` with expiration and single-use consumption (`consumedAt`). |
| **Cross-Tenant Data Access** | All `/api/company-admin/*` routes verify `COMPANY_ADMIN` role and strictly scope database queries and mutations to `session.orgId`. |
| **Sticky Wallet Sessions** | Admin disconnect executes both server-side logout (`POST /api/auth/logout`) and MetaMask `wallet_revokePermissions` to revoke account permissions cleanly. |

### Honest Implementation Status (MVP vs. Next-Stage Roadmap)

| Capability | Current MVP Status |
| :--- | :--- |
| Multi-tenant Org & Role Management (`SUPER_ADMIN` / `COMPANY_ADMIN`) | Implemented & Verified |
| MetaMask SIWE Auth, Nonce Replay Protection & Wallet Revocation | Implemented & Verified |
| Peppered Invite Code Generation, Copy, Revoke & Stats | Implemented & Verified |
| Client-Side Web Crypto Identity Generation & JSON Backup | Implemented & Verified |
| Off-Chain Merkle Leaf Registry (`MerkleLeaf` + `syncedLeafCount`) | Implemented & Verified |
| Anonymous Report Submission & Investigation Workflow | Implemented & Verified |
| Reference-ID Anonymous Status Tracking (`GET /api/reports/[id]`) | Implemented & Verified |
| Hardhat Solidity Contracts (`ZKWhisper.sol`, `Groth16Verifier.sol`) | Compiled & Scaffolded |
| On-Chain Merkle Root Sync & Groth16 zk-SNARK Proof Generation (Circom/SnarkJS) | Planned (Roadmap) |
| IPFS Ciphertext Storage & Org-Level E2EE Report Payloads | Planned (Roadmap) |

> **Academic Note:** In this MVP milestone, membership verification and nullifier checks are enforced using client-side `SHA-256` commitments and nullifiers validated against PostgreSQL `MerkleLeaf` records, storing report payloads off-chain (`reportCID` and `txHash` are already nullable in `ReportIndex` for seamless migration). Full zero-knowledge proof generation via Circom/SnarkJS and on-chain verification via `ZKWhisper.sol` / `Groth16Verifier.sol` represent the next architectural stage.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, Turbopack, Cache Components & Partial Prefetching) |
| **UI & Styling** | React 19, TypeScript, Tailwind CSS 4 (responsive, dark-mode ready) |
| **Database & ORM** | PostgreSQL (Neon Serverless) + Prisma ORM (`v6.2.0`) |
| **Authentication** | SIWE (Sign-In with Ethereum) via MetaMask, DB-backed nonces, HttpOnly sessions |
| **Web3 Tooling** | Wagmi, Viem, RainbowKit, Ethereum Sepolia Testnet (`Chain ID: 11155111`) |
| **Smart Contracts** | Solidity `0.8.28`, Hardhat `2.28`, OpenZeppelin Contracts |
| **Cryptography / ZK** | Web Crypto API (client-side SHA-256 + CSPRNG); SnarkJS / Circom scaffold |
| **Validation & Logging** | Zod schemas, structured logger (`src/lib/logger.ts`) |
| **CI/CD & Quality** | GitHub Actions, ESLint, TypeScript (`tsc --noEmit`), Prettier |

---

## Repository Structure

```text
zk-whisper/
├── circuits/                         # Zero-knowledge circuit definitions (scaffold)
├── contracts/                        # Solidity smart contracts
│   ├── Groth16Verifier.sol           # Groth16 ZK proof verifier contract
│   ├── ZKWhisper.sol                 # Core organization & report registry contract
│   └── test/MockVerifier.sol         # Test helper verifier
├── deployments/                      # Contract deployment artifacts
├── scripts/                          # Deployment and utility scripts
├── test/
│   ├── circuits/                     # Circuit tests
│   ├── contracts/                    # Smart contract tests
│   └── integration/                  # End-to-end integration tests
├── public/zk/                        # Public ZK artifacts directory
├── prisma/
│   └── schema.prisma                 # PostgreSQL schema (6 models, 3 enums)
└── src/
    ├── app/
    │   ├── page.tsx                  # Landing page & 4-role navigation hub
    │   ├── super-admin/              # Super Admin dashboard
    │   ├── company-admin/            # Company Admin dashboard, invites & report inbox
    │   ├── onboard/                  # Anonymous employee onboarding & backup flow
    │   ├── submit-report/            # Anonymous report submission & status tracker
    │   └── api/
    │       ├── health/               # Service health check
    │       ├── auth/                 # nonce, verify, me, logout
    │       ├── super-admin/orgs/     # Organization CRUD & status updates
    │       ├── company-admin/        # org, invites (+ [id]), reports (+ [id])
    │       ├── onboard/              # Public invite redemption endpoint
    │       └── reports/              # Anonymous submit & [id] status lookup
    └── lib/
        ├── auth/session.ts           # Session cookie signing & verification
        ├── db/                       # Prisma singleton & database exports
        ├── blockchain/               # Blockchain interaction utilities (scaffold)
        ├── zk/                       # Zero-knowledge utilities (scaffold)
        ├── env.ts                    # Environment variable access & validation
        └── logger.ts                 # Structured server-side logger
```

---

## Database Schema Overview

Defined in `prisma/schema.prisma` targeting PostgreSQL (Neon):

| Model / Enum | Table / Values | Purpose |
| :--- | :--- | :--- |
| `OrgStatus` | `PENDING`, `ACTIVE`, `SUSPENDED` | Organization lifecycle control |
| `InvestigationStatus` | `PENDING`, `INVESTIGATING`, `RESOLVED`, `DISMISSED` | Report triage workflow |
| `ReportCategory` | `HARASSMENT`, `DISCRIMINATION`, `FRAUD`, `SAFETY`, `ETHICS`, `RETALIATION`, `OTHER` | Standardized report categorization |
| `Organization` | `organizations` | Multi-tenant org record, `adminWallet`, key fields, `activeEpochId`, `syncedLeafCount`, `currentMerkleRoot` |
| `InviteCode` | `invite_codes` | Hashed (`codeHash`) one-time invite tokens with `isUsed` and optional `expiresAt` |
| `MerkleLeaf` | `merkle_leaves` | Unique `(organizationId, commitment)` and `(organizationId, leafIndex)` registry |
| `ReportIndex` | `report_indices` | Anonymous report record (`category`, `title`, `content`, `nullifierHash`, `investigationStatus`, optional `reportCID` / `txHash`) |
| `SiweNonce` | `siwe_nonces` | Single-use SIWE nonces with expiration (`expiresAt`, `consumedAt`) |
| `RateLimit` | `rate_limits` | Window-based rate-limit tracking schema |

---

## Routes & API Reference

### Application Pages

| Route | Role | Description |
| :--- | :--- | :--- |
| `/` | Public | Landing page with 4-card role navigation and workflow overview |
| `/super-admin` | Super Admin | SIWE login, register organizations, update org statuses |
| `/company-admin` | Company Admin | SIWE login, org overview, invite stats & generation/revocation, anonymous reports inbox & status updates |
| `/onboard` | Employee (Anonymous) | Redeem invite code, generate client-side secret & commitment, download JSON backup |
| `/submit-report` | Employee (Anonymous) | Submit anonymous report (paste secret or upload JSON) & track status by Reference ID |

### API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Application health check |
| `GET` | `/api/auth/nonce` | Public | Issue single-use SIWE nonce |
| `POST` | `/api/auth/verify` | Public | Verify SIWE signature and issue HttpOnly session cookie |
| `GET` | `/api/auth/me` | Session | Return current authenticated wallet, role, and `orgId` |
| `POST` | `/api/auth/logout` | Session | Clear authentication session cookie |
| `GET` | `/api/super-admin/orgs` | `SUPER_ADMIN` | List all registered organizations |
| `POST` | `/api/super-admin/orgs` | `SUPER_ADMIN` | Register a new organization |
| `PATCH` | `/api/super-admin/orgs/[id]` | `SUPER_ADMIN` | Update organization status |
| `GET` | `/api/company-admin/org` | `COMPANY_ADMIN` | Fetch the authenticated admin's organization |
| `GET` | `/api/company-admin/invites` | `COMPANY_ADMIN` | List invite code metadata (never plaintext codes) |
| `POST` | `/api/company-admin/invites` | `COMPANY_ADMIN` | Generate 1–20 one-time invite codes (plaintext shown once) |
| `DELETE` | `/api/company-admin/invites/[id]` | `COMPANY_ADMIN` | Revoke an unused invite code |
| `GET` | `/api/company-admin/reports` | `COMPANY_ADMIN` | List org reports (newest first, no identifying metadata) |
| `PATCH` | `/api/company-admin/reports/[id]` | `COMPANY_ADMIN` | Update investigation status for an org report |
| `POST` | `/api/onboard` | Public | Validate invite, register `MerkleLeaf`, increment `syncedLeafCount` |
| `POST` | `/api/reports` | Public | Verify commitment membership, enforce unique `nullifierHash`, store anonymous report |
| `GET` | `/api/reports/[id]` | Public | Safe status lookup by report UUID (no title, content, org, or nullifier exposed) |

---

## Local Setup

### Prerequisites
- **Node.js** `20+` (LTS recommended)
- **PostgreSQL** database (e.g., [Neon](https://neon.tech/) serverless PostgreSQL)
- **MetaMask** browser extension configured for **Sepolia Testnet** (`Chain ID: 11155111`) for admin dashboards

### 1. Clone & Install

```bash
git clone [https://github.com/HanzalaMalik543/zk-whisper.git](https://github.com/HanzalaMalik543/zk-whisper.git)
cd zk-whisper
npm install
```

### 2. Configure Environment Variables

Copy the template file and fill in your own values (never commit `.env` or real secrets):

```bash
cp .env.example .env
```

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | Pooled PostgreSQL connection string (used at runtime) |
| `DIRECT_URL` | Direct (non-pooled) PostgreSQL connection string (used for Prisma schema push/migrations) |
| `SUPER_ADMIN_WALLET` | Ethereum wallet address authorized for `/super-admin` |
| `JWT_SECRET` | High-entropy secret used to sign/verify session cookies |
| `INVITE_PEPPER` | Server-side secret pepper mixed into `SHA-256` invite code hashing |
| `NEXT_PUBLIC_ZKWHISPER_ADDRESS` | Deployed `ZKWhisper` contract address on Sepolia |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect Cloud project ID for RainbowKit |

### 3. Sync Database & Generate Prisma Client

```bash
npx prisma db push
npx prisma generate
```

### 4. Compile Smart Contracts

```bash
npx hardhat compile
```

### 5. Start Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Scripts & Verification

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server (Turbopack) |
| `npm run build` | Build optimized production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint static analysis |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run format` | Format code with Prettier |
| `npm run hardhat:compile` | Compile Solidity smart contracts |
| `npm run hardhat:test` | Run Hardhat smart contract tests |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run prisma:migrate` | Run Prisma database migrations |
| `npm run verify` | Run the full verification suite |

### Pre-Commit Verification Suite

```bash
npx hardhat compile
npm run lint
npm run typecheck
npm run build
```

---

## Operational Notes & Troubleshooting

- **Neon DB Cold Starts:** On serverless Neon free tiers, the very first database request after an idle period may briefly fail or time out while the compute instance wakes up. Retrying once connects cleanly.
- **Benign Build-Time `cookies()` Logs:** During `npm run build`, Next.js prerender probing may print a `cookies()` rejection message for `/api/company-admin/org` and `/api/company-admin/reports`. Both routes are properly classified as dynamic (`ƒ`) and execute normally at request time.
- **MetaMask Network Switching:** Admin login enforces Sepolia (`Chain ID: 11155111`). If you switch wallets inside MetaMask while signed in, use **Disconnect** to clear both the HttpOnly session cookie and MetaMask site permissions via `wallet_revokePermissions`.
- **File Encoding:** Keep source files and `prisma/schema.prisma` encoded as **UTF-8 without BOM** to prevent Prisma/parser errors on Windows PowerShell.

---

## Engineering & Code Quality Standards

- **Zero inline comments** — source code is written to be clean and self-documenting
- **Zero `console.log` statements** — server-side diagnostics flow through `src/lib/logger.ts`
- **Strict validation** — all API inputs validated via Zod before database execution
- **Branching & CI** — feature branches PR into `develop`, verified by GitHub Actions CI before merging to `main`

---

## Roadmap

- [ ] **Production Deployment:** Merge `develop` → `main` and deploy on Vercel with Neon PostgreSQL environment configuration
- [ ] **On-Chain Merkle Tree Sync:** Synchronize `MerkleLeaf` commitments with `ZKWhisper.sol` roots on Sepolia
- [ ] **Full zk-SNARK Proofs:** Implement Circom circuits and in-browser SnarkJS Groth16 proof generation verified by `Groth16Verifier.sol`
- [ ] **Decentralized Storage & E2EE:** Encrypt report payloads client-side with the organization's public key and pin ciphertext to IPFS (`reportCID` + `txHash`)
- [ ] **API Rate Limiting:** Wire the existing `RateLimit` Prisma model into public onboarding and reporting routes
- [ ] **Automated E2E Tests:** Populate `test/integration/` and `test/circuits/` suites

---

## Author

**Hanzala Malik**  
Bachelor of Science in Artificial Intelligence — University of Haripur  
Final Year Project (ZK-Whisper)  
GitHub: [@HanzalaMalik543](https://github.com/HanzalaMalik543)

## License

This project is licensed under the [MIT License](LICENSE).