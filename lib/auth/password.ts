import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const keyLength = 64;

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, hash: string | undefined) {
  const parts = hash?.match(/^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/);
  const candidate = await derive(password, parts ? Buffer.from(parts[1], "hex") : Buffer.alloc(16));
  return Boolean(parts && timingSafeEqual(candidate, Buffer.from(parts[2], "hex")));
}
