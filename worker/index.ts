import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { createMailTransport } from "../lib/mail";
import { createQueue, probeJob } from "../lib/queue";
import { checkRedis } from "../lib/redis";
import { checkDatabase, prisma } from "../repositories/database";
import { inspectHealth } from "../services/health";
import { smsPreview } from "../lib/confirmation/messages";
import { closeConfirmationDispatcher, confirmationQueueJob, pendingConfirmations, processConfirmation } from "./confirmation";

const queue = createQueue();
queue.on("error", () => console.error("SellFlow worker: Redis connection error"));
queue.process(probeJob, async () => {
  await checkDatabase();
  await createMailTransport().verify();
  return { postgres: "up", smtp: "up" };
});
queue.process(confirmationQueueJob, async (job) => processConfirmation(job.data));

let dispatching = false;
const dispatchTimer = setInterval(async () => {
  if (dispatching) return;
  dispatching = true;
  try {
    for (const job of await pendingConfirmations()) {
      await queue.add(confirmationQueueJob, job, { jobId: job.id, removeOnComplete: true, removeOnFail: true });
    }
  } catch {
    console.error("SellFlow worker: confirmation dispatch failed");
  } finally {
    dispatching = false;
  }
}, 1000);

const server = createServer(async (request, response) => {
  const smsId = request.url?.match(/^\/sms\/([a-zA-Z0-9_-]+)$/)?.[1];
  if (request.method === "GET" && smsId) {
    const key = process.env.SMS_SIMULATOR_KEY;
    const received = Buffer.from(request.headers.authorization ?? "");
    const expected = Buffer.from(`Bearer ${key}`);
    if (!key || received.length !== expected.length || !timingSafeEqual(received, expected)) {
      response.writeHead(403).end();
      return;
    }
    const message = smsPreview(smsId);
    response.writeHead(message ? 200 : 404, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify(message));
    return;
  }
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

server.listen(3100, "0.0.0.0", () => console.log("SellFlow worker started"));

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(dispatchTimer);
  server.close();
  try {
    await queue.close();
  } finally {
    await Promise.all([prisma.$disconnect(), closeConfirmationDispatcher()]);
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
