import { createServer } from "node:http";
import { createMailTransport } from "../lib/mail";
import { createQueue, probeJob } from "../lib/queue";
import { checkRedis } from "../lib/redis";
import { checkDatabase, prisma } from "../repositories/database";
import { inspectHealth } from "../services/health";

const queue = createQueue();
queue.on("error", () => console.error("SellFlow worker: Redis connection error"));
queue.process(probeJob, async () => {
  await checkDatabase();
  await createMailTransport().verify();
  return { postgres: "up", smtp: "up" };
});

const server = createServer(async (request, response) => {
  if (request.method !== "GET" || request.url !== "/health") {
    response.writeHead(404).end();
    return;
  }
  const health = await inspectHealth({
    postgres: checkDatabase,
    redis: checkRedis,
    smtp: () => createMailTransport().verify(),
  });
  response.writeHead(health.healthy ? 200 : 503, { "Content-Type": "application/json" });
  response.end(JSON.stringify(health));
});

server.listen(3100, "127.0.0.1", () => console.log("SellFlow worker started"));

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close();
  try {
    await queue.close();
  } finally {
    await prisma.$disconnect();
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    shutdown().catch(() => {
      console.error("SellFlow worker: shutdown failed");
      process.exitCode = 1;
    });
  });
}
