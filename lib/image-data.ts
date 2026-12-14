export function decodeImageDataUrl(value: unknown, limit: number) {
  if (typeof value !== "string" || value.length > Math.ceil(limit / 3) * 4 + 32) return null;
  const match = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;

  const data = Buffer.from(match[2], "base64");
  if (data.length > limit) return null;
  const format = match[1];
  const signatures: Record<string, boolean> = {
    png: data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
    jpeg: data.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")),
    gif: /^GIF8[79]a$/.test(data.subarray(0, 6).toString("ascii")),
    webp: data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP",
  };
  return signatures[format] ? { type: `image/${format}`, data } : null;
}
