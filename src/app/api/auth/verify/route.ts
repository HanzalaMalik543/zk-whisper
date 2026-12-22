import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseSiweMessage, verifySiweSignature, resolveWalletRole, createSessionCookie } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";

const verifySchema = z.object({
  message: z.string().min(1),
  signature: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = verifySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const { message, signature } = validation.data;

    const siweMessage = parseSiweMessage(message);
    if (!siweMessage) {
      return NextResponse.json({ error: "Invalid SIWE message format" }, { status: 400 });
    }

    if (siweMessage.version !== "1") {
      return NextResponse.json({ error: "Invalid SIWE version" }, { status: 400 });
    }

    if (siweMessage.notBefore) {
      const notBefore = new Date(siweMessage.notBefore);
      if (Date.now() < notBefore.getTime()) {
        return NextResponse.json({ error: "Message not yet valid" }, { status: 400 });
      }
    }

    if (siweMessage.expirationTime) {
      const expiration = new Date(siweMessage.expirationTime);
      if (Date.now() > expiration.getTime()) {
        return NextResponse.json({ error: "Message expired" }, { status: 400 });
      }
    }

    const expectedChainId = parseInt(env.NEXT_PUBLIC_CHAIN_ID, 10);
    if (siweMessage.chainId !== expectedChainId) {
      return NextResponse.json({ error: "Invalid chain ID" }, { status: 400 });
    }

    const appUrl = new URL(env.NEXT_PUBLIC_APP_URL);
    if (siweMessage.domain !== appUrl.host && siweMessage.domain !== appUrl.hostname) {
      return NextResponse.json({ error: "Invalid domain" }, { status: 400 });
    }

    const isValid = await verifySiweSignature(siweMessage.address, message, signature);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const updated = await prisma.siweNonce.updateMany({
      where: {
        nonce: siweMessage.nonce,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });

    if (updated.count === 0) {
      return NextResponse.json({ error: "Invalid or expired nonce" }, { status: 401 });
    }

    const wallet = siweMessage.address.toLowerCase();
    const walletRole = await resolveWalletRole(wallet);
    if (!walletRole) {
      return NextResponse.json({ error: "Unauthorized wallet" }, { status: 403 });
    }

    await createSessionCookie({
      wallet,
      role: walletRole.role,
      orgId: walletRole.orgId,
    });

    return NextResponse.json({
      authenticated: true,
      wallet,
      role: walletRole.role,
      orgId: walletRole.orgId,
    });
  } catch {
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}