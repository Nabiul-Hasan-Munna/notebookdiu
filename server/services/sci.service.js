import { join, basename } from "node:path";
import { access } from "node:fs/promises";
import { query } from "../db/index.js";
import { UPLOAD_DIR } from "../middleware/upload.js";
import {
  createTextFingerprint,
  createFileFingerprint
} from "./fingerprint.service.js";

export async function syncPostFingerprints({
  postId,
  authorId,
  title,
  content
}) {
  const textHash = createTextFingerprint(title, content);

  const fingerprints = [{
    type: "TEXT",
    hash: textHash
  }];

  const attachments = await query.all(
    `SELECT file_url FROM attachments WHERE post_id = ?`,
    postId
  );

  for (const attachment of attachments) {
    if (!attachment.file_url) continue;

    const filePath = join(UPLOAD_DIR, basename(attachment.file_url));

    try {
      await access(filePath);

      fingerprints.push({
        type: "FILE",
        hash: await createFileFingerprint(filePath)
      });
    } catch (error) {
      console.warn(
        `[SCI] Could not fingerprint attachment for post ${postId}:`,
        error.message
      );
    }
  }

  await query.run(
    `DELETE FROM sci_content_fingerprints WHERE post_id = ?`,
    postId
  );

  for (const item of fingerprints) {
    await query.run(
      `INSERT IGNORE INTO sci_content_fingerprints
       (post_id, author_id, fingerprint_type, fingerprint_hash,
        algorithm_version, normalization_version)
       VALUES (?, ?, ?, ?, ?, ?)`,
      postId,
      authorId,
      item.type,
      item.hash,
      "sha256-v1",
      item.type === "TEXT" ? "text-normalize-v1" : "binary-v1"
    );
  }

  return fingerprints;
}

/**
 * Find posts matching one or more supplied fingerprints.
 * Returns one row per matching post, with all matched types.
 *
 * Access permissions are intentionally NOT checked here.
 * The route applies canAccessPost() before exposing results.
 */
export async function findDuplicateFingerprints(
  fingerprints,
  excludePostId = null
) {
  if (!Array.isArray(fingerprints) || fingerprints.length === 0) {
    return [];
  }

  const uniqueFingerprints = [
    ...new Map(
      fingerprints.map(item => [
        `${item.type}:${item.hash.toLowerCase()}`,
        {
          type: item.type,
          hash: item.hash.toLowerCase()
        }
      ])
    ).values()
  ];

  const conditions = uniqueFingerprints.map(
    () => `(f.fingerprint_type = ? AND f.fingerprint_hash = ?)`
  );

  const params = [];

  for (const item of uniqueFingerprints) {
    params.push(item.type, item.hash);
  }

  let sql = `
    SELECT
      p.id AS post_id,
      p.title AS post_title,
      p.created_at AS post_created_at,
      u.id AS author_id,
      u.name AS author_name,
      u.avatar_url AS author_avatar,
      u.department AS author_department,
      u.batch AS author_batch,
      GROUP_CONCAT(
        DISTINCT f.fingerprint_type
        ORDER BY f.fingerprint_type
        SEPARATOR ','
      ) AS matched_types
    FROM sci_content_fingerprints f
    INNER JOIN posts p ON p.id = f.post_id
    INNER JOIN users u ON u.id = p.author_id
    WHERE (${conditions.join(" OR ")})
  `;

  if (excludePostId !== null) {
    sql += ` AND p.id <> ?`;
    params.push(excludePostId);
  }

  sql += `
    GROUP BY
      p.id,
      p.title,
      p.created_at,
      u.id,
      u.name,
      u.avatar_url,
      u.department,
      u.batch
    ORDER BY p.created_at DESC
  `;

  return query.all(sql, ...params);
}
