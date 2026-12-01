import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const terms = await db.customTerm.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ terms });
  } catch (error) {
    console.error("Terms fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch custom terms" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { term, replacement, category = "CUSTOM" } = body;

    if (!term || typeof term !== "string" || !term.trim()) {
      return NextResponse.json(
        { error: "Term text is required" },
        { status: 400 }
      );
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
    console.error("Term create error:", error);
    return NextResponse.json(
      { error: "Failed to save custom term" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Term ID is required" }, { status: 400 });
    }

    await db.customTerm.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Term delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete term" },
      { status: 500 }
    );
  }
}
