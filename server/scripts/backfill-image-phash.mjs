import { join, basename } from "node:path";
import { access } from "node:fs/promises";

import {
  query,
  closeDatabase
} from "../db/index.js";

import { UPLOAD_DIR } from "../middleware/upload.js";

import {
  createFileFingerprint,
  createImagePerceptualHash
} from "../services/fingerprint.service.js";

let inserted = 0;
let updated = 0;
let alreadyDone = 0;
let missingFile = 0;
let failed = 0;

try {
  const attachments = await query.all(`
    SELECT
      a.id AS attachment_id,
      a.post_id,
      p.author_id,
      a.file_url,
      a.file_type
    FROM attachments a
    INNER JOIN posts p ON p.id = a.post_id
    WHERE LOWER(a.file_type) LIKE 'image/%'
      AND a.file_url IS NOT NULL
      AND a.file_url <> ''
    ORDER BY a.post_id, a.id
  `);

  console.log(`[SCI] Found ${attachments.length} image attachments.`);
  console.log(`[SCI] Upload directory: ${UPLOAD_DIR}`);

  for (const attachment of attachments) {
    try {
      const filename = basename(
        String(attachment.file_url).split(/[?#]/)[0]
      );

      const filePath = join(UPLOAD_DIR, filename);

      try {
        await access(filePath);
      } catch {
        console.log(`[SKIP] Missing file: ${filename}`);
        missingFile++;
        continue;
      }

      const sha256 = await createFileFingerprint(filePath);

      const existing = await query.all(
        `SELECT id, similarity_hash
         FROM sci_content_fingerprints
         WHERE post_id = ?
           AND fingerprint_type = 'FILE'
           AND fingerprint_hash = ?
         LIMIT 1`,
        attachment.post_id,
        sha256
      );

      const phash = await createImagePerceptualHash(filePath);

      if (existing.length > 0) {
        const record = existing[0];

        if (record.similarity_hash) {
          alreadyDone++;
          console.log(
            `[SKIP] Already complete: post ${attachment.post_id}`
          );
          continue;
        }

        await query.run(
          `UPDATE sci_content_fingerprints
           SET similarity_hash = ?,
               normalization_version = 'phash64-v1'
           WHERE id = ?
             AND (similarity_hash IS NULL OR similarity_hash = '')`,
          phash,
          record.id
        );

        updated++;

        console.log(
          `[UPDATED] Post ${attachment.post_id}: pHash added`
        );

        continue;
      }

      await query.run(
        `INSERT INTO sci_content_fingerprints (
          post_id,
          author_id,
          fingerprint_type,
          fingerprint_hash,
          similarity_hash,
          algorithm_version,
          normalization_version
        )
        VALUES (?, ?, 'FILE', ?, ?, 'sha256-v1', 'phash64-v1')`,
        attachment.post_id,
        attachment.author_id,
        sha256,
        phash
      );

      inserted++;

      console.log(
        `[INSERTED] Post ${attachment.post_id} | Author ${attachment.author_id} | ${phash}`
      );

    } catch (error) {
      failed++;

      console.error(
        `[ERROR] Attachment ${attachment.attachment_id}:`,
        error.message
      );
    }
  }

  console.log("\n========== SCI IMAGE BACKFILL SUMMARY ==========");
  console.log("Total image attachments:", attachments.length);
  console.log("New FILE fingerprints:", inserted);
  console.log("Existing FILE records updated:", updated);
  console.log("Already completed:", alreadyDone);
  console.log("Missing image files:", missingFile);
  console.log("Failed:", failed);
  console.log("================================================");

} catch (error) {
  console.error("[SCI] Fatal error:", error);
  process.exitCode = 1;

} finally {
  await closeDatabase();
}
