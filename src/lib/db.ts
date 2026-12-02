import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db = globalForPrisma.prisma ?? new PrismaClient({ errorFormat: "minimal" });

export function loadScrubTerms() {
  return db.customTerm.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { term: true, replacement: true },
  });
}

export function reportDatabaseError(operation: string, error: unknown) {
  // Prisma messages may include the query arguments and raw document text.
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    console.error(operation, error.code);
  } else {
    console.error(operation);
  }
}

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
