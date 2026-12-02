import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE_NAME = "pimento_session";

function signingKey() {
  const secret = process.env.AUTH_SECRET;
  const password = process.env.APP_PASSWORD;
  if (!password?.trim() || password === "changeme" || !secret || Buffer.byteLength(secret) < 32 ||
      secret === "pimento-super-secure-local-auth-secret-change-in-prod" ||
      secret === "pimento-default-session-secret-change-in-production") {
    return undefined;
  }
  return createHmac("sha256", secret).update("pimento/session/v2\0").update(password).digest();
}

export function getCookieName(): string {
  return COOKIE_NAME;
}

export function isAuthConfigured(): boolean {
  return Boolean(signingKey());
}

export function checkPassword(password: string): boolean {
  const configured = process.env.APP_PASSWORD;
  if (!configured || !isAuthConfigured()) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(password), digest(configured));
}

export async function createSessionToken(rememberMe: boolean) {
  const key = signingKey();
  if (!key) throw new Error("Authentication is not configured");

  const maxAge = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
  const token = await new SignJWT({ authenticated: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + maxAge)
    .sign(key);

  return { token, maxAge };
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const key = signingKey();
  if (!key) return false;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      requiredClaims: ["exp"],
    });
    return payload.authenticated === true;
  } catch {
    return false;
  }
}

export function rejectCrossOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site") {
    return NextResponse.json({ error: "Cross-origin request denied" }, { status: 403 });
  }
}

export async function authorizeRequest(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    const denied = rejectCrossOrigin(request);
    if (denied) return denied;
  }
  if (!await verifySessionToken(request.cookies.get(COOKIE_NAME)?.value)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
