// Image file/blob → compressed data URL that fits a Firestore document.
const MAX_SIDE = 1600, MAX_BYTES = 900 * 1024;

async function load(blob) {
  if ("createImageBitmap" in window) return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
}

function encode(src, w, h, q) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d").drawImage(src, 0, 0, w, h);
  let data = c.toDataURL("image/webp", q);
  // Safari cannot encode WebP and silently returns PNG
  if (!data.startsWith("data:image/webp")) data = c.toDataURL("image/jpeg", q);
  return data;
}

export async function compress(blob) {
  if (!blob?.type?.startsWith("image/")) throw new Error("Not an image");
  const src = await load(blob);
  let scale = Math.min(1, MAX_SIDE / Math.max(src.width, src.height)), q = 0.82, data;
  for (let i = 0; i < 6; i++) {
    const w = Math.round(src.width * scale), h = Math.round(src.height * scale);
    data = encode(src, w, h, q);
    if (data.length * 0.75 <= MAX_BYTES) return { data, w, h };
    if (q > 0.6) q -= 0.12; else scale *= 0.8;
  }
  throw new Error("Image too large");
}

export function imageFrom(dataTransfer) {
  for (const it of dataTransfer?.items || []) if (it.kind === "file" && it.type.startsWith("image/")) return it.getAsFile();
  for (const f of dataTransfer?.files || []) if (f.type.startsWith("image/")) return f;
  return null;
}
