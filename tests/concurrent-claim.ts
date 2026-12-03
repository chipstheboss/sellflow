import assert from "node:assert/strict";
import { prisma } from "../repositories/database";
import { processConfirmation } from "../worker/confirmation";
import { claimJob, closeDispatcher } from "../worker/jobs";

async function main() {
  const run = process.argv[2] ?? "";
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Disposable fixture ID required.");
  const pointer = { id: `${run}-recovery-race`, companyId: `${run}-company` };
  const claims = await Promise.all(Array.from({ length: 4 }, () => claimJob(pointer)));
  const ownership = claims.filter((claim) => claim !== null);
  assert.equal(ownership.length, 1);
  await processConfirmation(ownership[0]);
  console.log("Concurrent claim passed: one lease holder for four contenders.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => { await Promise.all([prisma.$disconnect(), closeDispatcher()]); });
