import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { obfuscateText, ObfuscationRuleConfig } from "@/lib/obfuscator";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { text, config = {}, saveRecord = true, title } = body;

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "Text is required" },
        { status: 400 }
      );
    }

    // Retrieve active custom terms from database
    const dbTerms = await db.customTerm.findMany({
      select: { term: true, replacement: true },
    });

    const mergedConfig: ObfuscationRuleConfig = {
      ...config,
      customTerms: [
        ...(config.customTerms || []),
        ...dbTerms.map((t) => ({ term: t.term, replacement: t.replacement })),
      ],
    };

    const result = obfuscateText(text, mergedConfig);

    let recordId: string | null = null;

    if (saveRecord) {
      // Auto-generate title if not supplied
      let recordTitle = title;
      if (!recordTitle) {
        const firstLine = text.trim().split("\n")[0].slice(0, 60);
        recordTitle = firstLine ? firstLine : "Untitled Snippet";
      }

      const created = await db.obfuscationRecord.create({
        data: {
          title: recordTitle,
          originalText: result.originalText,
          obfuscatedText: result.obfuscatedText,
          mapping: JSON.stringify(result.mapping),
          stats: JSON.stringify(result.stats),
        },
      });
      recordId = created.id;
    }

    return NextResponse.json({
      result,
      recordId,
    });
  } catch (error) {
    console.error("Obfuscation API error:", error);
    return NextResponse.json(
      { error: "Failed to process obfuscation request" },
      { status: 500 }
    );
  }
}
