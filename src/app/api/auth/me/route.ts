import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth/session";

export async function GET() {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    return NextResponse.json({
      authenticated: true,
      wallet: session.wallet,
      role: session.role,
      orgId: session.orgId,
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
}