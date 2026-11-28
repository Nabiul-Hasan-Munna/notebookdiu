import { query } from "../db/index.js";
import { unlink } from "node:fs/promises";
import { basename, join } from "node:path";
import { UPLOAD_DIR } from "../middleware/upload.js";

export async function cleanupExpiredMessageAttachments() {
  const expiredFiles = await query.all(
    `SELECT id, file_url
     FROM message_attachments
     WHERE expires_at <= CURRENT_TIMESTAMP
       AND file_deleted_at IS NULL`,
  );

  let deletedCount = 0;

  for (const file of expiredFiles) {
    try {
      const storedName = basename(file.file_url || "");

      if (storedName) {
        try {
          await unlink(join(UPLOAD_DIR, storedName));
        } catch (error) {
          // A missing file is already effectively deleted.
          if (error.code !== "ENOENT") {
            throw error;
          }
        }
      }

      await query.run(
        `UPDATE message_attachments
         SET file_deleted_at = CURRENT_TIMESTAMP
         WHERE id = ? AND file_deleted_at IS NULL`,
        file.id,
      );

      deletedCount++;
    } catch (error) {
      console.error(
        `[Attachment Cleanup] Failed for attachment ${file.id}:`,
        error.message,
      );
    }
  }

  if (deletedCount > 0) {
    console.log(
      `[Attachment Cleanup] Expired files processed: ${deletedCount}`,
    );
  }

  return deletedCount;
}
