import { pool } from "./server/db/index.js";

try {
  const [rows] = await pool.query(
    "SHOW COLUMNS FROM notifications"
  );

  console.table(
    rows.map(row => ({
      Field: row.Field,
      Type: row.Type,
      Null: row.Null,
      Default: row.Default
    }))
  );
} catch (error) {
  console.error(error.message);
} finally {
  await pool.end();
}
