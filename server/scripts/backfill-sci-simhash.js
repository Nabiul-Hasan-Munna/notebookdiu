
import pool, { query } from "../db/index.js";
import { createTextSimHash } from "../services/fingerprint.service.js";

async function backfillSimHashes() {
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  try {
    console.log("\n========== SCI SIMHASH BACKFILL ==========\n");

    const records = await query.all(`
      SELECT
        f.id AS fingerprint_id,
        f.post_id,
        p.title,
        p.content
      FROM sci_content_fingerprints f
      INNER JOIN posts p ON p.id = f.post_id
      WHERE f.fingerprint_type = 'TEXT'
        AND f.similarity_hash IS NULL
      ORDER BY f.id ASC
    `);

    console.log(`Records requiring backfill: ${records.length}`);

    for (const record of records) {
      try {
        const similarityHash = createTextSimHash(
          record.title,
          record.content
        );

        const result = await query.run(
          `UPDATE sci_content_fingerprints
           SET similarity_hash = ?
           WHERE id = ?
             AND fingerprint_type = 'TEXT'
             AND similarity_hash IS NULL`,
          similarityHash,
          record.fingerprint_id
        );

        if (result.affectedRows === 1) {
          updated++;
          console.log(
            `[UPDATED] Post ${record.post_id}: ${similarityHash}`
          );
        } else {
          skipped++;
          console.log(
            `[SKIPPED] Post ${record.post_id}: Already updated`
          );
        }
      } catch (error) {
        failed++;
        console.error(
          `[FAILED] Post ${record.post_id}:`,
          error.message
        );
      }
    }

    console.log("\n========== BACKFILL SUMMARY ==========");
    console.log(`Total records: ${records.length}`);
    console.log(`Updated: ${updated}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Failed: ${failed}`);
    console.log("======================================\n");

  } catch (error) {
    console.error("[SCI BACKFILL ERROR]", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

backfillSimHashes();
