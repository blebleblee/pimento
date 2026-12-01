import { readJsonObject } from "@/lib/requestBody";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { db, reportDatabaseError } from "@/lib/db";
import { deobfuscateText, isTokenMapping } from "@/lib/obfuscator";

export async function POST(request: NextRequest) {
  const denied = await authorizeRequest(request);
  if (denied) return denied;

  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;

  try {
    const body = parsed.body;
    const { text, mapping, recordId } = body;

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "Text is required" },
        { status: 400 }
      );
    }

    if ((recordId != null && typeof recordId !== "string") ||
        (mapping != null && !isTokenMapping(mapping))) {
      return NextResponse.json({ error: "Invalid mapping or record ID" }, { status: 400 });
    }

    let resolvedMapping = mapping ?? {};

    if (recordId && Object.keys(resolvedMapping).length === 0) {
      const record = await db.obfuscationRecord.findUnique({
        where: { id: recordId },
        select: { mapping: true },
      });
      if (!record) {
        return NextResponse.json({ error: "Record not found" }, { status: 404 });
      }
      const storedMapping: unknown = JSON.parse(record.mapping);
      if (!isTokenMapping(storedMapping)) throw new Error("Invalid stored dictionary");
      resolvedMapping = storedMapping;
    }

    const tokenLength = Object.keys(resolvedMapping).reduce((length, token) => length + token.length, 0);
    if (tokenLength > 512 * 1024) {
      return NextResponse.json({ error: "Dictionary is too large" }, { status: 413 });
    }

    const restoredText = deobfuscateText(text, resolvedMapping, 8 * 1024 * 1024);

    return NextResponse.json({
      originalText: restoredText,
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: "Restored text is too large" }, { status: 413 });
    }
    reportDatabaseError("De-obfuscation API error:", error);
    return NextResponse.json(
      { error: "Failed to de-obfuscate text" },
      { status: 500 }
    );
  }
}
