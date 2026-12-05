import mysql from 'mysql2/promise';

const required = ['DB_HOST','DB_USER','DB_NAME'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) console.warn(`[DB] Missing environment values: ${missing.join(', ')}`);

export const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'universediu',
  waitForConnections: true, connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
  queueLimit: 0, charset: 'utf8mb4', timezone: 'local',
  decimalNumbers: true,
});

export const query = {
  async all(sql, ...params) { const [rows] = await pool.execute(sql, params); return rows; },
  async get(sql, ...params) { const [rows] = await pool.execute(sql, params); return rows[0]; },
  async run(sql, ...params) { const [result] = await pool.execute(sql, params); return { ...result, lastInsertRowid: result.insertId }; },
  async exec(sql) { const [result] = await pool.query(sql); return result; },
};

export async function initDatabase() {
  await pool.query("SELECT 1");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pending_registrations (
      id INT NOT NULL AUTO_INCREMENT,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      student_id VARCHAR(100) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      department VARCHAR(255) DEFAULT 'Software Engineering',
      batch VARCHAR(50) DEFAULT '43',
      avatar_url TEXT,
      code_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_pending_email (email),
      UNIQUE KEY uq_pending_student_id (student_id),
      KEY idx_pending_expiry (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT NOT NULL,
      code_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

      PRIMARY KEY (id),
      UNIQUE KEY uq_password_reset_user (user_id),
      KEY idx_password_reset_expiry (expires_at),

      CONSTRAINT fk_password_reset_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS course_enrollments (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT NOT NULL,
      course_id INT NOT NULL,
      enrolled_at DATETIME DEFAULT CURRENT_TIMESTAMP,

      PRIMARY KEY (id),

      UNIQUE KEY uq_course_enrollment (user_id, course_id),

      KEY idx_enrollments_course (course_id),

      CONSTRAINT fk_enrollment_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE,

      CONSTRAINT fk_enrollment_course
        FOREIGN KEY (course_id) REFERENCES courses(id)
        ON DELETE CASCADE

    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sci_content_fingerprints (
      id BIGINT NOT NULL AUTO_INCREMENT,
      post_id INT NOT NULL,
      author_id INT NOT NULL,
      fingerprint_type VARCHAR(20) NOT NULL,
      fingerprint_hash CHAR(64) NOT NULL,
      similarity_hash CHAR(16) DEFAULT NULL,
      algorithm_version VARCHAR(50) NOT NULL DEFAULT 'sha256-v1',
      normalization_version VARCHAR(50) NOT NULL DEFAULT 'text-normalize-v1',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_sci_post_fingerprint
        (post_id, fingerprint_type, fingerprint_hash),
      KEY idx_sci_fingerprint_lookup (fingerprint_type, fingerprint_hash),
      KEY idx_sci_author (author_id),
      CONSTRAINT fk_sci_post FOREIGN KEY (post_id)
        REFERENCES posts(id) ON DELETE CASCADE,
      CONSTRAINT fk_sci_author FOREIGN KEY (author_id)
        REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // ==========================================
  // SCI SIMILARITY HASH COLUMN MIGRATION
  // ==========================================

  const [sciColumns] = await pool.query(`
    SELECT COUNT(*) AS columnExists
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'sci_content_fingerprints'
      AND COLUMN_NAME = 'similarity_hash'
  `);

  if (Number(sciColumns[0].columnExists) === 0) {
    await pool.query(`
      ALTER TABLE sci_content_fingerprints
      ADD COLUMN similarity_hash CHAR(16) DEFAULT NULL
      AFTER fingerprint_hash
    `);

    console.log("[DB] SCI similarity_hash column added.");
  }
  
  console.log("[DB] Connected to MySQL successfully.");
  console.log("[DB] Course enrollments table ready.");
}
export async function closeDatabase() { await pool.end(); }
export default pool;



export async function awardKnowledgePoints({
  userId,
  postId,
  points,
  eventType,
  eventKey,
  description,
  connection: existingConnection = null,
}) {
  const connection = existingConnection || (await pool.getConnection());

  const ownsConnection = !existingConnection;

  try {
    if (ownsConnection) {
      await connection.beginTransaction();
    }

    const [result] = await connection.execute(
      `
      INSERT IGNORE INTO knowledge_points_ledger
        (user_id, post_id, points, event_type, event_key, description)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [userId, postId, points, eventType, eventKey, description],
    );

    if (result.affectedRows === 1) {
      await connection.execute(
        `UPDATE users
         SET knowledge_points = knowledge_points + ?
         WHERE id = ?`,
        [points, userId],
      );
    }

    if (ownsConnection) {
      await connection.commit();
    }

    return result.affectedRows === 1;
  } catch (error) {
    if (ownsConnection) {
      await connection.rollback();
    }

    throw error;
  } finally {
    if (ownsConnection) {
      connection.release();
    }
  }
}

export const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

