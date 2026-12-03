import { readJsonObject, isObject } from "@/lib/requestBody";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { db, loadScrubTerms, reportDatabaseError } from "@/lib/db";
import { obfuscateText, type ObfuscationRuleConfig } from "@/lib/obfuscator";

export async function POST(request: NextRequest) {
  const denied = await authorizeRequest(request);
  if (denied) return denied;

  const parsed = await readJsonObject(request);
  if (parsed.error) return parsed.error;

  try {
    const body = parsed.body;
    const { text, config = {}, saveRecord = true, title } = body;

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "Text is required" },
        { status: 400 }
      );
    }

    if (!isObject(config) || typeof saveRecord !== "boolean" ||
        (title !== undefined && typeof title !== "string")) {
      return NextResponse.json({ error: "Invalid obfuscation options" }, { status: 400 });
    }

    const flags = [
      "maskIps",
      "maskEmails",
      "maskHostnames",
      "maskUsers",
      "maskSecrets",
      "maskDbUrls",
      "maskUuids",
      "maskMacs",
      "maskFinancial",
      "hardRedactSecrets",
      "useCustomTerms",
    ] as const;
    const mergedConfig: ObfuscationRuleConfig = {};
    for (const flag of flags) {
      const value = config[flag];
      if (value !== undefined && typeof value !== "boolean") {
        return NextResponse.json({ error: `Invalid option: ${flag}` }, { status: 400 });
      }
      mergedConfig[flag] = value;
    }

    if (config.formatMode !== undefined) {
      if (config.formatMode !== "tokens" && config.formatMode !== "format-preserving") {
        return NextResponse.json({ error: "Invalid formatMode" }, { status: 400 });
      }
      mergedConfig.formatMode = config.formatMode;
    }

    const { customTerms = [] } = config;
    if (!Array.isArray(customTerms) || customTerms.length > 500 ||
        !customTerms.every((term): term is NonNullable<ObfuscationRuleConfig["customTerms"]>[number] =>
          isObject(term) && typeof term.term === "string" &&
          (term.replacement == null || typeof term.replacement === "string"))) {
      return NextResponse.json({ error: "Invalid custom terms" }, { status: 400 });
    }

    if (mergedConfig.useCustomTerms !== false) {
      const dbTerms = await loadScrubTerms();
      mergedConfig.customTerms = [...customTerms, ...dbTerms];
    }

    const result = obfuscateText(text, mergedConfig);

    let recordId: string | null = null;

    if (saveRecord) {
      // Auto-generate title if not supplied, and clamp to 120 chars
      let recordTitle = title?.trim();
      if (!recordTitle) {
        const firstLine = text.trim().split("\n")[0].slice(0, 60);
        recordTitle = firstLine ? firstLine : "Untitled Snippet";
      } else {
        recordTitle = recordTitle.slice(0, 120);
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
    reportDatabaseError("Obfuscation API error:", error);
    return NextResponse.json(
      { error: "Failed to process obfuscation request" },
      { status: 500 }
    );
  }
}
