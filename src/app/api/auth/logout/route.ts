import { NextResponse } from "next/server";
import { getCookieName, rejectCrossOrigin } from "@/lib/auth";

export async function POST(request: Request) {
  const denied = rejectCrossOrigin(request);
  if (denied) return denied;

  const response = NextResponse.json({ success: true });
  response.cookies.set({
    name: getCookieName(),
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}
