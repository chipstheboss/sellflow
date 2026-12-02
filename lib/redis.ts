import { createConnection } from "node:net";

export async function checkRedis() {
  const url = new URL(process.env.REDIS_URL ?? "");
  return new Promise<void>((resolve, reject) => {
    const socket = createConnection({ host: url.hostname, port: Number(url.port || 6379) });
    socket.setEncoding("utf8");
    socket.setTimeout(3000, () => socket.destroy(new Error("Redis timeout")));
    socket.once("error", reject);
    socket.once("close", () => reject(new Error("Redis connection closed")));
    socket.once("connect", () => socket.write("PING\r\n"));

    let reply = "";
    socket.on("data", (chunk: string) => {
      reply += chunk;
      if (!reply.includes("\r\n")) return;
      socket.destroy();
      if (reply === "+PONG\r\n") resolve();
      else reject(new Error("Redis did not respond to PING"));
    });
  });
}
