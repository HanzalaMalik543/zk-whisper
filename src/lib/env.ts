import { z } from "zod";

const DEV_SESSION_SECRET = "dev-session-secret-replace-before-production";
const DEV_INVITE_PEPPER = "dev-invite-pepper-replace-before-production";
const DEV_RATE_LIMIT_SALT = "dev-rate-limit-salt-replace-before-production";

const envSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  NEXT_PUBLIC_CHAIN_ID: z.string().default("11155111"),
  NEXT_PUBLIC_RPC_URL: z.string().default(""),
  NEXT_PUBLIC_ZKWHISPER_ADDRESS: z
    .string()
    .default("0x0000000000000000000000000000000000000000"),
  NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: z.string().default(""),
  NEXT_PUBLIC_IPFS_GATEWAY_URL: z
    .string()
    .default("https://gateway.pinata.cloud/ipfs"),
  DATABASE_URL: z
    .string()
    .default("postgresql://user:password@localhost:5432/zk_whisper"),
  DIRECT_URL: z
    .string()
    .default("postgresql://user:password@localhost:5432/zk_whisper"),
  SESSION_SECRET: z.string().default(DEV_SESSION_SECRET),
  INVITE_PEPPER: z.string().default(DEV_INVITE_PEPPER),
  RATE_LIMIT_SALT: z.string().default(DEV_RATE_LIMIT_SALT),
  SUPER_ADMIN_WALLET: z.string().default(""),
  RELAYER_PRIVATE_KEY: z.string().optional(),
  SEPOLIA_RPC_URL: z.string().optional(),
  PINATA_JWT: z.string().optional(),
  PINATA_GATEWAY: z.string().optional(),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

export type Env = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(
    `Environment validation failed:\n${parsed.error.errors
      .map((e) => `  - ${e.path.join(".")}: ${e.message}`)
      .join("\n")}`
  );
}

export const env: Env = parsed.data;

export function assertProductionSecrets(): void {
  if (process.env.VERCEL_ENV !== "production") {
    return;
  }
  const missing: string[] = [];
  if (env.SESSION_SECRET === DEV_SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    missing.push("SESSION_SECRET");
  }
  if (env.INVITE_PEPPER === DEV_INVITE_PEPPER || env.INVITE_PEPPER.length < 16) {
    missing.push("INVITE_PEPPER");
  }
  if (env.RATE_LIMIT_SALT === DEV_RATE_LIMIT_SALT || env.RATE_LIMIT_SALT.length < 16) {
    missing.push("RATE_LIMIT_SALT");
  }
  if (!env.SUPER_ADMIN_WALLET) {
    missing.push("SUPER_ADMIN_WALLET");
  }
  if (missing.length > 0) {
    throw new Error(`Missing or weak production secrets: ${missing.join(", ")}`);
  }
}