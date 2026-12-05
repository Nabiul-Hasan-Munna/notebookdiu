import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const SCI_ALGORITHM_VERSION = "sha256-v1";
export const SCI_NORMALIZATION_VERSION = "text-normalize-v1";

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

export async function createFileFingerprint(filePath) {
  const buffer = await readFile(filePath);

  return createHash("sha256")
    .update(buffer)
    .digest("hex");
}

export async function buildPostFingerprints({
  title,
  content,
  files = []
}) {
  const fingerprints = [{
    type: "TEXT",
    hash: createTextFingerprint(title, content)
  }];

  for (const file of files) {
    fingerprints.push({
      type: "FILE",
      hash: await createFileFingerprint(file.path)
    });
  }

  return fingerprints;
}
