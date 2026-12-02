import { createQueue, probeJob } from "../lib/queue";

const queue = createQueue();

async function main() {
  try {
    const job = await queue.add(probeJob, {}, { timeout: 15000, removeOnComplete: 25, removeOnFail: 25 });
    const result = await job.finished();
    console.log(JSON.stringify(result));
  } finally {
    await queue.close();
  }
}

const deadline = setTimeout(() => {
  console.error("The worker did not complete the probe in time");
  process.exit(1);
}, 20000);

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => clearTimeout(deadline));
