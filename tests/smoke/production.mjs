import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { checkBrowser } from "./browser.mjs";
import { checkHttp } from "./http.mjs";

const run = promisify(execFile);
const temp = await mkdtemp(join(tmpdir(), "pimento-smoke-"));
const databaseFile = join(temp, "legacy.db");
const listener = createServer().listen(0, "127.0.0.1");
await once(listener, "listening");
const { port } = listener.address();
await promisify(listener.close.bind(listener))();
const origin = `http://127.0.0.1:${port}`;
const password = randomBytes(24).toString("hex");
const env = {
  ...process.env,
  APP_PASSWORD: password,
  AUTH_SECRET: randomBytes(32).toString("hex"),
  DATABASE_URL: `file:${databaseFile}`,
  NEXT_TELEMETRY_DISABLED: "1",
  PRISMA_HIDE_UPDATE_MESSAGE: "1",
};
let server;
try {
  const fixture = await readFile(new URL("../fixtures/legacy.sql", import.meta.url), "utf8");
  const database = new DatabaseSync(databaseFile);
  try {
    database.exec(fixture);
  } finally {
    database.close();
  }

  await run("sh", ["docker-entrypoint.sh", "true"], { env });
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env,
    stdio: "inherit",
  });
  const ready = await waitForServer();
  if (!ready) throw new Error("Production test server did not start");
  await checkHttp(origin, password);
  await checkBrowser(origin, password);
} finally {
  if (server && server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, "exit");
  }
  await rm(temp, { recursive: true, force: true });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 75; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) return false;
    try {
      if ((await fetch(origin + "/login", { signal: AbortSignal.timeout(1000) })).ok &&
          server.exitCode === null) return true;
    } catch {
      // The server might still be starting.
    }
    await delay(100);
  }
  return false;
}
