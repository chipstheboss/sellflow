import Queue from "bull";

export const queueName = "sellflow-system";
export const probeJob = "connectivity-probe";

export function createQueue() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL is required");
  return new Queue(queueName, redisUrl);
}
