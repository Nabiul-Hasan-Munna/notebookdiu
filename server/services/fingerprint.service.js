import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

export const SCI_ALGORITHM_VERSION = "sha256-v1";
export const SCI_NORMALIZATION_VERSION = "text-normalize-v1";
export const SCI_SIMILARITY_VERSION = "simhash64-v1";
export const SCI_IMAGE_SIMILARITY_VERSION = "phash64-v1";

export function normalizeText(value = "") {
  return String(value)
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function createTextFingerprint(title, content) {
  const normalized = [
    normalizeText(title),
    normalizeText(content)
  ].join("\n");

  return createHash("sha256")
    .update(normalized, "utf8")
    .digest("hex");
}

export function createTextSimHash(title, content) {
  const normalized = [
    normalizeText(title),
    normalizeText(content)
  ].join(" ");

  const tokens = normalized.match(/[\p{L}\p{N}]+/gu) || [];

  if (tokens.length === 0) return "0000000000000000";

  const weights = new Array(64).fill(0);

  for (const token of tokens) {
    const hash = createHash("sha256")
      .update(token, "utf8")
      .digest();

    const value = hash.readBigUInt64BE(0);

    for (let bit = 0; bit < 64; bit++) {
      const mask = 1n << BigInt(63 - bit);
      weights[bit] += (value & mask) !== 0n ? 1 : -1;
    }
  }

  let result = 0n;

  for (let bit = 0; bit < 64; bit++) {
    if (weights[bit] > 0) {
      result |= 1n << BigInt(63 - bit);
    }
  }

  return result.toString(16).padStart(16, "0");
}

export function calculateSimHashSimilarity(hashA, hashB) {
  if (
    typeof hashA !== "string" ||
    typeof hashB !== "string" ||
    !/^[a-f0-9]{16}$/i.test(hashA) ||
    !/^[a-f0-9]{16}$/i.test(hashB)
  ) {
    return 0;
  }

  let value = BigInt(`0x${hashA}`) ^ BigInt(`0x${hashB}`);
  let distance = 0;

  while (value > 0n) {
    distance += Number(value & 1n);
    value >>= 1n;
  }

  return Math.round(((64 - distance) / 64) * 100);
}

export async function createFileFingerprint(filePath) {
  const buffer = await readFile(filePath);

  return createHash("sha256")
    .update(buffer)
    .digest("hex");
}

// Generate a 64-bit perceptual hash using DCT.
export async function createImagePerceptualHash(filePath) {
  const { data } = await sharp(filePath, {
    failOn: "none"
  })
    .rotate()
    .greyscale()
    .resize(32, 32, {
      fit: "fill",
      kernel: "lanczos3"
    })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const size = 32;
  const coefficients = [];

  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let sum = 0;

      for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
          const pixel = data[y * size + x];

          sum += pixel *
            Math.cos(((2 * x + 1) * u * Math.PI) / (2 * size)) *
            Math.cos(((2 * y + 1) * v * Math.PI) / (2 * size));
        }
      }

      coefficients.push(sum);
    }
  }

  const acCoefficients = coefficients.slice(1).sort((a, b) => a - b);
  const median = acCoefficients[Math.floor(acCoefficients.length / 2)];

  let result = 0n;

  for (let i = 0; i < 64; i++) {
    if (coefficients[i] > median) {
      result |= 1n << BigInt(63 - i);
    }
  }

  return result.toString(16).padStart(16, "0");
}

export async function buildPostFingerprints({
  title,
  content,
  files = []
}) {
  const fingerprints = [{
    type: "TEXT",
    hash: createTextFingerprint(title, content),
    similarityHash: createTextSimHash(title, content)
  }];

  for (const file of files) {
    const hash = await createFileFingerprint(file.path);
    const isImage = String(file.mimetype || "").startsWith("image/");

    fingerprints.push({
      type: "FILE",
      hash,
      similarityHash: isImage
        ? await createImagePerceptualHash(file.path)
        : null
    });
  }

  return fingerprints;
}
