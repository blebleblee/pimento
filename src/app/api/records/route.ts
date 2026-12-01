import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const limit = parseInt(searchParams.get("limit") || "50", 10);

    const whereClause = q
      ? {
          OR: [
            { title: { contains: q } },
            { originalText: { contains: q } },
            { obfuscatedText: { contains: q } },
          ],
        }
      : {};

    const [records, totalCount] = await Promise.all([
      db.obfuscationRecord.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        take: Math.min(limit, 100),
      }),
      db.obfuscationRecord.count({ where: whereClause }),
    ]);

    return NextResponse.json({ records, totalCount });
  } catch (error) {
    console.error("Records fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch records" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const olderThanDays = searchParams.get("olderThanDays");
    const clearAll = searchParams.get("all") === "true";

    if (id) {
      await db.obfuscationRecord.delete({
        where: { id },
      });
      return NextResponse.json({ success: true, deleted: 1 });
    }

    if (clearAll) {
      const result = await db.obfuscationRecord.deleteMany({});
      try {
        await db.$executeRawUnsafe("VACUUM;");
      } catch (e) {
        console.warn("VACUUM warning:", e);
      }
      return NextResponse.json({ success: true, deleted: result.count });
    }

    if (olderThanDays) {
      const days = parseInt(olderThanDays, 10);
      if (isNaN(days) || days < 1) {
        return NextResponse.json({ error: "Invalid days parameter" }, { status: 400 });
      }
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const result = await db.obfuscationRecord.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      try {
        await db.$executeRawUnsafe("VACUUM;");
      } catch (e) {
        console.warn("VACUUM warning:", e);
      }
      return NextResponse.json({ success: true, deleted: result.count });
    }

    return NextResponse.json({ error: "Missing delete criteria" }, { status: 400 });
  } catch (error) {
    console.error("Record delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete records" },
      { status: 500 }
    );
  }
}
