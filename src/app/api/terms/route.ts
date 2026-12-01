import { readJsonObject } from "@/lib/requestBody";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { db, loadScrubTerms, reportDatabaseError } from "@/lib/db";

export async function GET(request: NextRequest) {
  const denied = await authorizeRequest(request);
  if (denied) return denied;

  try {
    const scrubView = new URL(request.url).searchParams.get("view") === "scrub";
    const terms = scrubView
      ? await loadScrubTerms()
      : await db.customTerm.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    return NextResponse.json({ terms });
  } catch (error) {
    reportDatabaseError("Terms fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch custom terms" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorizeRequest(request);
  if (denied) return denied;

  const parsed = await readJsonObject(request, 16 * 1024);
  if (parsed.error) return parsed.error;

  try {
    const body = parsed.body;
    const { term, replacement, category = "CUSTOM" } = body;

    if (!term || typeof term !== "string" || !term.trim()) {
      return NextResponse.json(
        { error: "Term text is required" },
        { status: 400 }
      );
    }

    if ((replacement != null && typeof replacement !== "string") ||
        typeof category !== "string" || !category.trim()) {
      return NextResponse.json({ error: "Invalid replacement or category" }, { status: 400 });
    }

    const trimmedTerm = term.trim();
    const trimmedReplacement = replacement?.trim() || null;

    const newTerm = await db.customTerm.upsert({
      where: { term: trimmedTerm },
      update: {
        replacement: trimmedReplacement,
        category,
      },
      create: {
        term: trimmedTerm,
        replacement: trimmedReplacement,
        category,
      },
    });

    return NextResponse.json({ term: newTerm });
  } catch (error) {
    reportDatabaseError("Term create error:", error);
    return NextResponse.json(
      { error: "Failed to save custom term" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await authorizeRequest(request);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Term ID is required" }, { status: 400 });
    }

    await db.customTerm.deleteMany({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    reportDatabaseError("Term delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete term" },
      { status: 500 }
    );
  }
}
