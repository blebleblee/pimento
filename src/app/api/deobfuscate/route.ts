import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { deobfuscateText } from "@/lib/obfuscator";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { text, mapping, recordId } = body;

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "Text is required" },
        { status: 400 }
      );
    }

    let resolvedMapping: Record<string, string> = mapping || {};

    if (recordId && Object.keys(resolvedMapping).length === 0) {
      const record = await db.obfuscationRecord.findUnique({
        where: { id: recordId },
      });
      if (record?.mapping) {
        resolvedMapping = JSON.parse(record.mapping);
      }
    }

    const restoredText = deobfuscateText(text, resolvedMapping);

    return NextResponse.json({
      originalText: restoredText,
    });
  } catch (error) {
    console.error("De-obfuscation API error:", error);
    return NextResponse.json(
      { error: "Failed to de-obfuscate text" },
      { status: 500 }
    );
  }
}
