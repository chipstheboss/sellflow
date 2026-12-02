export async function inspectHealth(checks: Record<string, () => Promise<unknown>>) {
  const entries = Object.entries(checks);
  const results = await Promise.allSettled(entries.map(async ([, probe]) => probe()));
  const services = Object.fromEntries(entries.map(([name], index) => [
    name, results[index].status === "fulfilled" ? "up" : "down",
  ]));
  const healthy = results.every((result) => result.status === "fulfilled");

  return { healthy, services };
}
