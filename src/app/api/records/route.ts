import { NextResponse, type NextRequest } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { db, reportDatabaseError } from "@/lib/db";

export async function GET(request: NextRequest) {
  const denied = await authorizeRequest(request);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const view = searchParams.get("view");
    if (id) {
      const record = view === "mapping"
        ? await db.obfuscationRecord.findUnique({ where: { id }, select: { mapping: true } })
        : await db.obfuscationRecord.findUnique({ where: { id } });
      if (!record) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ record });
    }

    const q = searchParams.get("q")?.trim().slice(0, 100) || "";
    const requestedLimit = searchParams.get("limit") ?? "50";
    if (!/^\d+$/.test(requestedLimit) || Number(requestedLimit) < 1) {
      return NextResponse.json({ error: "Invalid limit" }, { status: 400 });
    }
    const limit = Math.min(Number(requestedLimit), 100);
    const requestedOffset = searchParams.get("offset") ?? "0";
    const offset = Number(requestedOffset);
    if (!/^\d+$/.test(requestedOffset) || !Number.isSafeInteger(offset)) {
      return NextResponse.json({ error: "Invalid offset" }, { status: 400 });
    }

    if (searchParams.get("countOnly") === "true") {
      const totalCount = await db.obfuscationRecord.count();
      return NextResponse.json({ totalCount });
    }

    const whereClause = q
      ? {
          OR: [
            { title: { contains: q } },
            { originalText: { contains: q } },
            { obfuscatedText: { contains: q } },
          ],
        }
      : {};

    const query = {
      where: whereClause,
      orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
      skip: offset,
      take: limit,
    };
    const [records, totalCount] = await db.$transaction([
      view === "summary"
        ? db.obfuscationRecord.findMany({
            ...query,
            select: { id: true, title: true, createdAt: true, stats: true },
          })
        : db.obfuscationRecord.findMany(query),
      db.obfuscationRecord.count({ where: whereClause }),
    ]);

    return NextResponse.json({ records, totalCount });
  } catch (error) {
    reportDatabaseError("Records fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch records" },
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
    const olderThanDays = searchParams.get("olderThanDays");
    const clearAll = searchParams.get("all") === "true";

    if (id) {
      const result = await db.obfuscationRecord.deleteMany({
        where: { id },
      });
      return NextResponse.json({ success: true, deleted: result.count });
    }

    if (clearAll) {
      const result = await db.obfuscationRecord.deleteMany({});
      try {
        await db.$executeRaw`VACUUM`;
      } catch (e) {
        reportDatabaseError("VACUUM warning:", e);
      }
      return NextResponse.json({ success: true, deleted: result.count });
    }

    if (olderThanDays) {
      const days = Number(olderThanDays);
      if (!/^\d+$/.test(olderThanDays) || days < 1 || days > 100_000_000) {
        return NextResponse.json({ error: "Invalid days parameter" }, { status: 400 });
      }
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const result = await db.obfuscationRecord.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      try {
        await db.$executeRaw`VACUUM`;
      } catch (e) {
        reportDatabaseError("VACUUM warning:", e);
      }
      return NextResponse.json({ success: true, deleted: result.count });
    }

    return NextResponse.json({ error: "Missing delete criteria" }, { status: 400 });
  } catch (error) {
    reportDatabaseError("Record delete error:", error);
    return NextResponse.json(
      { error: "Failed to delete records" },
      { status: 500 }
    );
  }
}
