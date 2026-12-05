import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import * as jose from "jose";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  try {
    const token = cookies().get("auth_token")?.value;
    
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
    }

    const secret = new TextEncoder().encode(process.env.JWT_SECRET || "nurani_board_khulna_secret_key_2024");
    const { payload } = await jose.jwtVerify(token, secret);
    
    return NextResponse.json(payload, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401, headers: NO_CACHE_HEADERS });
  }
}
