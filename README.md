# ZK-Whisper

Zero-knowledge whistleblowing platform - Phase 1 infrastructure scaffold.

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS
- **Smart Contracts**: Hardhat 2.28, Solidity 0.8.28, OpenZeppelin Contracts
- **Database**: PostgreSQL with Prisma ORM
- **Web3**: Wagmi, Viem, RainbowKit
- **ZK**: SnarkJS

## Project Structure

```
├── circuits/              # Zero-knowledge circuit definitions
├── contracts/             # Solidity smart contracts
├── deployments/           # Contract deployment artifacts
├── scripts/               # Deployment and utility scripts
├── test/
│   ├── circuits/          # Circuit tests
│   ├── contracts/         # Smart contract tests
│   └── integration/       # End-to-end tests
├── public/zk/             # Public ZK artifacts
├── prisma/                # Database schema and migrations
└── src/
    ├── app/               # Next.js App Router pages
    │   ├── api/           # API routes
    │   ├── super-admin/   # Super admin dashboard
    │   ├── company-admin/ # Company admin dashboard
    │   ├── onboard/       # Onboarding flow
    │   └── submit-report/ # Report submission
    └── lib/               # Shared utilities
        ├── db/            # Database utilities
        ├── zk/            # Zero-knowledge utilities
        ├── blockchain/    # Blockchain interaction
        └── auth/          # Authentication utilities
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy environment variables:
   ```bash
   cp .env.example .env
   ```

3. Configure your `.env` file with proper values.

4. Generate Prisma Client:
   ```bash
   npm run prisma:generate
   ```

5. Run database migrations (requires PostgreSQL):
   ```bash
   npm run prisma:migrate
   ```

## Development

```bash
npm run dev
```

## Verification

Run the full verification suite (lint, typecheck, compile contracts, build):

```bash
npm run verify
```

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier
- `npm run typecheck` - Run TypeScript type checking
- `npm run hardhat:compile` - Compile Solidity contracts
- `npm run hardhat:test` - Run contract tests
- `npm run prisma:generate` - Generate Prisma Client
- `npm run verify` - Run full verification suite

## Code Quality Rules

- **Zero inline comments**: Code must be self-documenting
- **Zero console.log**: Use the logger utility from `src/lib/logger.ts`
- All code must pass ESLint, TypeScript, and Prettier checks

## CI/CD

GitHub Actions runs the verification suite on all PRs to `main`.
