import { SignJWT, jwtVerify } from "jose";

const COOKIE_NAME = "pimento_session";
const SECRET_KEY = process.env.AUTH_SECRET || "pimento-super-secure-local-auth-secret-change-in-prod";
const APP_PASSWORD = process.env.APP_PASSWORD || "changeme";

const secretEncoded = new TextEncoder().encode(SECRET_KEY);

export function getCookieName(): string {
  return COOKIE_NAME;
}

export function checkPassword(password: string): boolean {
  if (!password) return false;
  return password === APP_PASSWORD;
}

export async function createSessionToken(rememberMe: boolean): Promise<{
  token: string;
  maxAge: number;
}> {
  // 30 days for "remember me", 12 hours otherwise
  const maxAge = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
  const expirationTime = rememberMe ? "30d" : "12h";

  const token = await new SignJWT({ authenticated: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expirationTime)
    .sign(secretEncoded);

  return { token, maxAge };
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretEncoded);
    return Boolean(payload.authenticated);
  } catch {
    return false;
  }
}
