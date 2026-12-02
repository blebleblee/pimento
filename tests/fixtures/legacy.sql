CREATE TABLE "ObfuscationRecord" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT,
  "originalText" TEXT NOT NULL,
  "obfuscatedText" TEXT NOT NULL,
  "mapping" TEXT NOT NULL,
  "stats" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE TABLE "CustomTerm" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "term" TEXT NOT NULL,
  "replacement" TEXT,
  "category" TEXT NOT NULL DEFAULT 'CUSTOM',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "CustomTerm_term_key" ON "CustomTerm"("term");

INSERT INTO "ObfuscationRecord"
  ("id", "title", "originalText", "obfuscatedText", "mapping", "stats", "createdAt", "updatedAt")
VALUES
  ('legacy-record', 'Legacy snippet', 'host 192.0.2.7', 'host [IP_1]', '{"[IP_1]":"192.0.2.7"}', '{"IP":1}', 1700000000000, 1700000000000);

INSERT INTO "CustomTerm" ("id", "term", "replacement", "createdAt")
VALUES ('legacy-term', 'Legacy Project', '[LEGACY_PROJECT]', 1700000000000);
