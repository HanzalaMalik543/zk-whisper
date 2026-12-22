import { NextResponse } from "next/server";
import { generateNonce } from "@/lib/auth/session";

export async function GET() {
  try {
    const nonce = await generateNonce();
    return NextResponse.json({ nonce });
  } catch {
    return NextResponse.json({ error: "Failed to generate nonce" }, { status: 500 });
  }
}