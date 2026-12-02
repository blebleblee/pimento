import { readJsonObject } from "@/lib/requestBody";
import { NextResponse } from "next/server";
import { checkPassword, createSessionToken, getCookieName, isAuthConfigured, rejectCrossOrigin } from "@/lib/auth";

const ATTEMPT_WINDOW_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 30;
let failedAttempts = 0;
let retryAt = 0;

export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json({ error: "Authentication is not configured" }, { status: 503 });
  }

  const denied = rejectCrossOrigin(request);
  if (denied) return denied;

  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ error: "A JSON request is required" }, { status: 415 });
  }

  const parsed = await readJsonObject(request, 8 * 1024);
  if (parsed.error) return parsed.error;
  const { password, rememberMe } = parsed.body;
  if (typeof password !== "string" || (rememberMe !== undefined && typeof rememberMe !== "boolean")) {
    return NextResponse.json({ error: "Invalid login request" }, { status: 400 });
  }

  const now = Date.now();
  if (now >= retryAt) {
    failedAttempts = 0;
    retryAt = now + ATTEMPT_WINDOW_MS;
  }
  if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
    return NextResponse.json({ error: "Too many login attempts" }, {
      status: 429,
      headers: { "Retry-After": String(Math.ceil((retryAt - now) / 1000)) },
    });
  }

  try {
    if (!password || !checkPassword(password)) {
      failedAttempts++;
      return NextResponse.json(
        { error: "Invalid password" },
        { status: 401 }
      );
    }

    const { token, maxAge } = await createSessionToken(Boolean(rememberMe));

    const response = NextResponse.json({ success: true });
    response.cookies.set({
      name: getCookieName(),
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge,
      path: "/",
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
