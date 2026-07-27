import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "payerproof-ai",
    mode: process.env.AUTH_MODE ?? "unknown",
    timestamp: new Date().toISOString(),
  });
}
