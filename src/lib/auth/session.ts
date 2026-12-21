import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { isAddress, verifyMessage } from "viem";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";

const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_NAME = "zk_whisper_session";

export type Role = "SUPER_ADMIN" | "COMPANY_ADMIN";

export interface SessionPayload {
  wallet: string;
  role: Role;
  orgId: string | null;
  exp: number;
}

export interface SiweMessage {
  domain: string;
  address: string;
  statement?: string;
  uri: string;
  version: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
  expirationTime?: string;
  notBefore?: string;
}

function getSessionSecret(): string {
  if (env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters long");
  }
  return env.SESSION_SECRET;
}

export function parseSiweMessage(message: string): SiweMessage | null {
  const lines = message.split(/\r?\n/);
  if (lines.length < 6) return null;

  const domainMatch = lines[0].match(/^(.+) wants you to sign in with your Ethereum account:$/);
  if (!domainMatch) return null;
  const domain = domainMatch[1].trim();

  const address = lines[1]?.trim();
  if (!address || !isAddress(address)) return null;

  let lineIndex = 2;
  if (lines[lineIndex] === "") {
    lineIndex++;
  }

  let statement: string | undefined;
  if (lines[lineIndex] && lines[lineIndex] !== "" && !lines[lineIndex].includes(": ")) {
    statement = lines[lineIndex];
    lineIndex++;
  }

  if (lines[lineIndex] === "") {
    lineIndex++;
  }

  const fields: Record<string, string> = {};
  for (let i = lineIndex; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const colonIndex = line.indexOf(": ");
    if (colonIndex === -1) continue;
    const key = line.substring(0, colonIndex);
    const value = line.substring(colonIndex + 2);
    fields[key] = value;
  }

  if (!fields["URI"] || !fields["Version"] || !fields["Chain ID"] || !fields["Nonce"] || !fields["Issued At"]) {
    return null;
  }

  if (fields["Version"] !== "1") return null;

  const chainId = parseInt(fields["Chain ID"], 10);
  if (Number.isNaN(chainId)) return null;

  return {
    domain,
    address,
    statement,
    uri: fields["URI"],
    version: fields["Version"],
    chainId,
    nonce: fields["Nonce"],
    issuedAt: fields["Issued At"],
    expirationTime: fields["Expiration Time"],
    notBefore: fields["Not Before"],
  };
}

export async function verifySiweSignature(
  address: string,
  message: string,
  signature: string
): Promise<boolean> {
  try {
    return await verifyMessage({
      address: address as `0x${string}`,
      message,
      signature: signature as `0x${string}`,
    });
  } catch {
    return false;
  }
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  if (!sessionCookie) return null;
  return verifySessionToken(sessionCookie.value);
}

export function createSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const exp = Date.now() + SESSION_DURATION;
  const fullPayload: SessionPayload = { ...payload, exp };
  const payloadJson = JSON.stringify(fullPayload);
  const payloadB64 = Buffer.from(payloadJson).toString("base64url");

  const hmac = createHmac("sha256", getSessionSecret());
  hmac.update(payloadB64);
  const signature = hmac.digest("base64url");

  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const [payloadB64, signature] = parts;

    const hmac = createHmac("sha256", getSessionSecret());
    hmac.update(payloadB64);
    const expectedSignature = hmac.digest("base64url");

    const signatureBuffer = Buffer.from(signature, "base64url");
    const expectedBuffer = Buffer.from(expectedSignature, "base64url");

    if (signatureBuffer.length !== expectedBuffer.length) return null;
    if (!timingSafeEqual(signatureBuffer, expectedBuffer)) return null;

    const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf8");
    const payload: SessionPayload = JSON.parse(payloadJson);

    if (Date.now() > payload.exp) return null;

    return payload;
  } catch {
    return null;
  }
}

export async function resolveWalletRole(
  wallet: string
): Promise<{ role: Role; orgId: string | null } | null> {
  const normalizedWallet = wallet.toLowerCase();

  if (env.SUPER_ADMIN_WALLET && normalizedWallet === env.SUPER_ADMIN_WALLET.toLowerCase()) {
    return { role: "SUPER_ADMIN", orgId: null };
  }

  const org = await prisma.organization.findFirst({
    where: { adminWallet: normalizedWallet, status: "ACTIVE" },
    select: { id: true },
  });

  if (org) {
    return { role: "COMPANY_ADMIN", orgId: org.id };
  }

  return null;
}

export async function createSessionCookie(payload: Omit<SessionPayload, "exp">): Promise<void> {
  const token = createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION / 1000,
    path: "/",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function generateNonce(): Promise<string> {
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.siweNonce.create({
    data: { nonce, expiresAt },
  });

  return nonce;
}