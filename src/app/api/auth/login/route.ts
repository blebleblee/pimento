import { readJsonObject } from "@/lib/requestBody";
import { NextResponse } from "next/server";
import { checkPassword, createSessionToken, getCookieName, isAuthConfigured, rejectCrossOrigin } from "@/lib/auth";

const ATTEMPT_WINDOW_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 30;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();

const SHARED_BUCKET = "shared";

/**
 * Forwarding headers are client-controlled unless a trusted reverse proxy sets them,
 * so without TRUST_PROXY=true every failed attempt shares one bucket. With a trusted
 * proxy, the rightmost X-Forwarded-For entry is the address that proxy appended.
 */
function getRateLimitKey(request: Request): string {
  if (process.env.TRUST_PROXY !== "true") return SHARED_BUCKET;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",");
  const last = forwarded?.[forwarded.length - 1]?.trim();
  return last || SHARED_BUCKET;
}

function checkRateLimit(ip: string): { limited: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  if (rateLimitMap.size > 1000) {
    for (const [key, entry] of rateLimitMap.entries()) {
      if (now >= entry.resetAt) rateLimitMap.delete(key);
    }
  }

  const entry = rateLimitMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    return { limited: false };
  }

  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      limited: true,
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    };
  }

  return { limited: false };
}

function recordFailedAttempt(ip: string) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    entry.count++;
  }
}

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

  const clientIp = getRateLimitKey(request);
  const rateLimit = checkRateLimit(clientIp);
  if (rateLimit.limited) {
    return NextResponse.json(
      { error: "Too many login attempts" },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds ?? 60) },
      }
    );
  }

  try {
    if (!password || !checkPassword(password)) {
      recordFailedAttempt(clientIp);
      return NextResponse.json(
        { error: "Invalid password" },
        { status: 401 }
      );
    }

    rateLimitMap.delete(clientIp);
    const { token, maxAge } = await createSessionToken(Boolean(rememberMe));

    const isSecure = process.env.COOKIE_SECURE === "false" ? false : process.env.NODE_ENV === "production";
    const response = NextResponse.json({ success: true });
    response.cookies.set({
      name: getCookieName(),
      value: token,
      httpOnly: true,
      secure: isSecure,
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
