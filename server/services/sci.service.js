
import { join, basename } from "node:path";
import { access } from "node:fs/promises";
import { pool, query } from "../db/index.js";
import { UPLOAD_DIR } from "../middleware/upload.js";

import {
  createTextFingerprint,
  createTextSimHash,
  createFileFingerprint,
  createImagePerceptualHash,
  calculateSimHashSimilarity,
  SCI_ALGORITHM_VERSION,
  SCI_NORMALIZATION_VERSION,
  SCI_IMAGE_SIMILARITY_VERSION
} from "./fingerprint.service.js";

// ==========================================
// SCI CONFIGURATION
// ==========================================

export const SCI_SIMILARITY_THRESHOLD = 85;
export const IMAGE_SIMILARITY_THRESHOLD = 85;

const IMAGE_MIME_PREFIX = "image/";

// ==========================================
// POST FINGERPRINT SYNCHRONIZATION
// ==========================================

export async function syncPostFingerprints({
  postId,
  authorId,
  title,
  content
}) {
  if (!postId || !authorId) {
    throw new Error("[SCI] postId and authorId are required.");
  }

  // Generate text fingerprints first.
  const fingerprints = [
    {
      type: "TEXT",
      hash: createTextFingerprint(title, content),
      similarityHash: createTextSimHash(title, content),
      algorithmVersion: SCI_ALGORITHM_VERSION,
      normalizationVersion: SCI_NORMALIZATION_VERSION
    }
  ];

  // Load all attachments belonging to this post.
  const attachments = await query.all(
    `SELECT id, file_url, file_type
     FROM attachments
     WHERE post_id = ?
     ORDER BY id ASC`,
    postId
  );

  // Generate file fingerprints.
  for (const attachment of attachments) {
    if (!attachment.file_url) {
      throw new Error(
        `[SCI] Attachment ${attachment.id} has no file_url.`
      );
    }

    const storedFileName = basename(
      String(attachment.file_url).split(/[?#]/, 1)[0]
    );

    if (
      !storedFileName ||
      storedFileName === "." ||
      storedFileName === ".."
    ) {
      throw new Error(
        `[SCI] Invalid attachment path for attachment ${attachment.id}.`
      );
    }

    const filePath = join(UPLOAD_DIR, storedFileName);

    try {
      await access(filePath);

      const isImage = String(attachment.file_type || "")
        .toLowerCase()
        .startsWith(IMAGE_MIME_PREFIX);

      // Exact binary fingerprint.
      const hash = await createFileFingerprint(filePath);

      // Perceptual hash only for images.
      const similarityHash = isImage
        ? await createImagePerceptualHash(filePath)
        : null;

      fingerprints.push({
        type: "FILE",
        hash,
        similarityHash,
        algorithmVersion: SCI_ALGORITHM_VERSION,
        normalizationVersion: isImage
          ? SCI_IMAGE_SIMILARITY_VERSION
          : "binary-v1"
      });

    } catch (error) {
      console.error(
        `[SCI] Attachment fingerprint failed:`,
        {
          postId,
          attachmentId: attachment.id,
          file: attachment.file_url,
          error: error.message
        }
      );

      // Preserve existing fingerprints if any attachment fails.
      throw new Error(
        `[SCI] Cannot synchronize post ${postId}: ${error.message}`
      );
    }
  }

  // Remove duplicate fingerprints inside this batch.
  const uniqueFingerprints = [
    ...new Map(
      fingerprints.map(item => [
        `${item.type}:${item.hash.toLowerCase()}`,
        {
          ...item,
          hash: item.hash.toLowerCase(),
          similarityHash: item.similarityHash
            ? item.similarityHash.toLowerCase()
            : null
        }
      ])
    ).values()
  ];

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Delete old fingerprints only after all files were processed.
    await connection.execute(
      `DELETE FROM sci_content_fingerprints
       WHERE post_id = ?`,
      [postId]
    );

    // Insert the latest fingerprints.
    for (const item of uniqueFingerprints) {
      await connection.execute(
        `INSERT INTO sci_content_fingerprints (
          post_id,
          author_id,
          fingerprint_type,
          fingerprint_hash,
          similarity_hash,
          algorithm_version,
          normalization_version
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          postId,
          authorId,
          item.type,
          item.hash,
          item.similarityHash,
          item.algorithmVersion,
          item.normalizationVersion
        ]
      );
    }

    await connection.commit();

    console.log(
      `[SCI] Post ${postId} synchronized successfully.`,
      {
        total: uniqueFingerprints.length,
        text: uniqueFingerprints.filter(x => x.type === "TEXT").length,
        files: uniqueFingerprints.filter(x => x.type === "FILE").length,
        images: uniqueFingerprints.filter(
          x => x.type === "FILE" && x.similarityHash
        ).length
      }
    );

    return uniqueFingerprints;

  } catch (error) {
    await connection.rollback();

    console.error(
      `[SCI] Transaction failed for post ${postId}:`,
      error
    );

    throw error;

  } finally {
    connection.release();
  }
}

// ==========================================
// DUPLICATE FINGERPRINT DETECTION
// ==========================================

export async function findDuplicateFingerprints(
  fingerprints,
  excludePostId = null
) {
  if (!Array.isArray(fingerprints) || fingerprints.length === 0) {
    return [];
  }

  // Normalize and remove repeated inputs.
  const uniqueFingerprints = [
    ...new Map(
      fingerprints
        .filter(item =>
          item &&
          (item.type === "TEXT" || item.type === "FILE") &&
          typeof item.hash === "string" &&
          item.hash.length > 0
        )
        .map(item => [
          `${item.type}:${item.hash.toLowerCase()}`,
          {
            type: item.type,
            hash: item.hash.toLowerCase(),
            similarityHash:
              typeof item.similarityHash === "string"
                ? item.similarityHash.toLowerCase()
                : null
          }
        ])
    ).values()
  ];

  if (uniqueFingerprints.length === 0) {
    return [];
  }

  // ==========================================
  // 1. EXACT MATCH DETECTION
  // ==========================================

  const exactConditions = uniqueFingerprints.map(
    () => `(f.fingerprint_type = ? AND f.fingerprint_hash = ?)`
  );

  const exactParams = uniqueFingerprints.flatMap(item => [
    item.type,
    item.hash
  ]);

  let exactSql = `
    SELECT
      p.id AS post_id,
      p.title AS post_title,
      p.created_at AS post_created_at,
      u.id AS author_id,
      u.name AS author_name,
      u.avatar_url AS author_avatar,
      u.department AS author_department,
      u.batch AS author_batch,
      GROUP_CONCAT(DISTINCT f.fingerprint_type) AS matched_types
    FROM sci_content_fingerprints f
    INNER JOIN posts p ON p.id = f.post_id
    INNER JOIN users u ON u.id = p.author_id
    WHERE (${exactConditions.join(" OR ")})
  `;

  if (excludePostId !== null) {
    exactSql += ` AND p.id <> ?`;
    exactParams.push(excludePostId);
  }

  exactSql += `
    GROUP BY
      p.id,
      p.title,
      p.created_at,
      u.id,
      u.name,
      u.avatar_url,
      u.department,
      u.batch
  `;

  const exactMatches = await query.all(
    exactSql,
    ...exactParams
  );

  const results = new Map();

  for (const post of exactMatches) {
    results.set(Number(post.post_id), {
      ...post,
      matched_types: post.matched_types
        ? post.matched_types.split(",")
        : [],
      similarity: 100,
      matchType: "EXACT"
    });
  }

  // ==========================================
  // 2. SIMILARITY MATCH DETECTION
  // ==========================================

  // TEXT = SimHash
  // IMAGE FILE = pHash
  // Non-image FILE = exact SHA-256 only

  const similarityInputs = uniqueFingerprints.filter(
    item =>
      item.similarityHash &&
      /^[a-f0-9]{16}$/i.test(item.similarityHash)
  );

  if (similarityInputs.length === 0) {
    return [...results.values()].sort(
      (a, b) => b.similarity - a.similarity
    );
  }

  const candidateTypes = [
    ...new Set(similarityInputs.map(item => item.type))
  ];

  const typePlaceholders = candidateTypes
    .map(() => "?")
    .join(", ");

  const candidateParams = [...candidateTypes];

  let candidateSql = `
    SELECT
      p.id AS post_id,
      p.title AS post_title,
      p.created_at AS post_created_at,
      u.id AS author_id,
      u.name AS author_name,
      u.avatar_url AS author_avatar,
      u.department AS author_department,
      u.batch AS author_batch,
      f.fingerprint_type,
      f.similarity_hash
    FROM sci_content_fingerprints f
    INNER JOIN posts p ON p.id = f.post_id
    INNER JOIN users u ON u.id = p.author_id
    WHERE f.fingerprint_type IN (${typePlaceholders})
      AND f.similarity_hash IS NOT NULL
  `;

  if (excludePostId !== null) {
    candidateSql += ` AND p.id <> ?`;
    candidateParams.push(excludePostId);
  }

  const candidates = await query.all(
    candidateSql,
    ...candidateParams
  );

  // Compare each candidate with all relevant inputs.
  for (const post of candidates) {
    const postId = Number(post.post_id);
    const candidateType = post.fingerprint_type;

    const threshold = candidateType === "FILE"
      ? IMAGE_SIMILARITY_THRESHOLD
      : SCI_SIMILARITY_THRESHOLD;

    let bestSimilarity = 0;

    for (const input of similarityInputs) {
      if (input.type !== candidateType) continue;

      const similarity = calculateSimHashSimilarity(
        input.similarityHash,
        post.similarity_hash
      );

      if (similarity >= threshold) {
        bestSimilarity = Math.max(
          bestSimilarity,
          similarity
        );
      }
    }

    if (bestSimilarity < threshold) continue;

    const existing = results.get(postId);

    if (existing) {
      existing.similarity = Math.max(
        existing.similarity,
        bestSimilarity
      );

      if (!existing.matched_types.includes(candidateType)) {
        existing.matched_types.push(candidateType);
      }

      existing.matchType =
        existing.similarity === 100
          ? "EXACT_AND_SIMILAR"
          : "EXACT_AND_SIMILAR";

      continue;
    }

    results.set(postId, {
      ...post,
      matched_types: [candidateType],
      similarity: bestSimilarity,
      matchType: "SIMILAR"
    });
  }

  // ==========================================
  // 3. FINAL RESULTS
  // ==========================================

  return [...results.values()].sort(
    (a, b) =>
      b.similarity - a.similarity ||
      Number(b.post_created_at || 0) -
        Number(a.post_created_at || 0)
  );
}
