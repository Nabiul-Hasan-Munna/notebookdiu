import { Router } from 'express';
import { query, asyncRoute, pool, awardKnowledgePoints } from "../db/index.js";
import { verifyToken, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';

const router = Router();

// Protect all admin routes
router.use(verifyToken);
router.use(requireRole(['ADMIN', 'SUPER_ADMIN', 'MODERATOR']));


// ============================================
// POST MODERATION QUEUE
// ============================================

// GET /api/admin/moderation-queue
// View all posts waiting for human moderation.
router.get(
  "/moderation-queue",
  asyncRoute(async (req, res) => {
    const posts = await query.all(`
    SELECT
      q.id AS queue_id,
      q.post_id,
      q.ai_decision,
      q.risk_level,
      q.confidence,
      q.ai_reasons,
      q.ai_model,
      q.ai_checked_at,
      q.review_status,
      q.created_at AS queued_at,
      p.author_id,
      p.type,
      p.title,
      p.content,
      p.tags,
      p.status AS post_status,
      p.created_at AS post_created_at,
      u.name AS author_name,
      u.email AS author_email,
      u.student_id AS author_student_id
    FROM post_moderation_queue q
    INNER JOIN posts p ON p.id = q.post_id
    INNER JOIN users u ON u.id = p.author_id
    WHERE q.review_status IN ('PENDING', 'IN_REVIEW')
      AND p.status IN ('PENDING', 'UNDER_REVIEW')
    ORDER BY
      CASE q.risk_level
        WHEN 'CRITICAL' THEN 1
        WHEN 'HIGH' THEN 2
        WHEN 'MEDIUM' THEN 3
        ELSE 4
      END,
      q.created_at ASC
  `);

    const postIds = posts.map((post) => post.post_id);
    let attachments = [];

    if (postIds.length) {
      const placeholders = postIds.map(() => "?").join(",");

      attachments = await query.all(
        `SELECT id, post_id, file_name, file_size, file_type
       FROM attachments
       WHERE post_id IN (${placeholders})
       ORDER BY id ASC`,
        ...postIds,
      );
    }

    const attachmentMap = new Map();

    for (const file of attachments) {
      if (!attachmentMap.has(file.post_id)) {
        attachmentMap.set(file.post_id, []);
      }

      attachmentMap.get(file.post_id).push({
        id: file.id,
        name: file.file_name,
        size: file.file_size,
        type: file.file_type,
        previewUrl: `/api/posts/attachments/${file.id}/preview`,
        downloadUrl: `/api/posts/attachments/${file.id}/download`,
      });
    }

    const postsWithAttachments = posts.map((post) => ({
      ...post,
      attachments: attachmentMap.get(post.post_id) || [],
    }));

    res.json({
      count: postsWithAttachments.length,
      posts: postsWithAttachments,
    });
  }),
);


// PATCH /api/admin/moderation/:postId
// Approve or reject a post after human review.
router.patch('/moderation/:postId', asyncRoute(async (req, res) => {
  const postId = Number(req.params.postId);
  const action = String(req.body.action || '').toUpperCase();
  const notes = String(req.body.notes || '').trim();

  if (!Number.isInteger(postId) || postId <= 0) {
    return res.status(400).json({
      error: 'Invalid post ID.'
    });
  }

  if (!['APPROVE', 'REJECT'].includes(action)) {
    return res.status(400).json({
      error: 'Action must be APPROVE or REJECT.'
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Lock the moderation record to prevent simultaneous decisions.
    const [rows] = await connection.execute(
      `
      SELECT
        q.id AS queue_id,
        q.post_id,
        q.review_status,
        p.author_id,
        p.status AS post_status

      FROM post_moderation_queue q
      INNER JOIN posts p ON p.id = q.post_id

      WHERE q.post_id = ?
      FOR UPDATE
    `,
      [postId],
    );

    const item = rows[0];

    if (!item) {
      await connection.rollback();

      return res.status(404).json({
        error: "Moderation queue item not found.",
      });
    }

    if (!["PENDING", "IN_REVIEW"].includes(item.review_status)) {
      await connection.rollback();

      return res.status(409).json({
        error: `This post has already been reviewed: ${item.review_status}.`,
      });
    }

    const approved = action === "APPROVE";
    const newPostStatus = approved ? "PUBLISHED" : "HIDDEN";
    const newReviewStatus = approved ? "APPROVED" : "REJECTED";

    // Update post visibility.
    await connection.execute("UPDATE posts SET status = ? WHERE id = ?", [
      newPostStatus,
      postId,
    ]);

    // Update moderation queue.
    await connection.execute(
      `
      UPDATE post_moderation_queue
      SET
        review_status = ?,
        reviewed_by = ?,
        reviewed_at = NOW(),
        review_notes = ?,
        assigned_to = ?
      WHERE post_id = ?
    `,
      [newReviewStatus, req.user.id, notes || null, req.user.id, postId],
    );

    let pointsAwarded = 0;

    // Award +10 only once for the lifetime of this post.
    // Award +10 only once for the lifetime of this post.
    if (approved) {
      const rewarded = await awardKnowledgePoints({
        userId: item.author_id,
        postId,
        points: 10,
        eventType: "POST_PUBLISHED",
        eventKey: `post:${postId}:published`,
        description: "Post approved by moderator",
        connection,
      });

      if (rewarded) {
        pointsAwarded = 10;
      }
    }

    // Record user violation when a post is rejected.
    let violationRecorded = false;
    let violationSeverity = null;

    if (!approved) {
      // Remove SCI fingerprints from rejected posts.
      if (!approved) {
        await connection.execute(
          `DELETE FROM sci_content_fingerprints
     WHERE post_id = ?`,
          [postId],
        );
      }
      // Lock user row to prevent concurrent violation count conflicts.
      await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
        item.author_id,
      ]);

      const [violationCountRows] = await connection.execute(
        `
        SELECT COUNT(*) AS total
        FROM user_violations
        WHERE user_id = ?
          AND status = 'ACTIVE'
      `,
        [item.author_id],
      );

      const previousViolations = Number(violationCountRows[0]?.total || 0);

      violationSeverity = previousViolations === 0 ? "WARNING" : "STRIKE";

      const [violationResult] = await connection.execute(
        `
        INSERT IGNORE INTO user_violations (
          user_id,
          post_id,
          violation_type,
          severity,
          reason,
          status,
          reviewed_by
        )
        VALUES (?, ?, 'POST_REJECTED', ?, ?, 'ACTIVE', ?)
      `,
        [
          item.author_id,
          postId,
          violationSeverity,
          notes || "Post rejected during moderator review.",
          req.user.id,
        ],
      );

      violationRecorded = violationResult.affectedRows === 1;
    }

    // Record human moderation action.
    await connection.execute(
      `
      INSERT INTO moderation_audit_logs (
        post_id,
        queue_id,
        actor_type,
        actor_user_id,
        action,
        previous_status,
        new_status,
        details
      )
      VALUES (?, ?, 'USER', ?, ?, ?, ?, ?)
    `,
      [
        postId,
        item.queue_id,
        req.user.id,
        approved ? "MODERATOR_APPROVED_POST" : "MODERATOR_REJECTED_POST",
        item.post_status,
        newPostStatus,
        JSON.stringify({
          reviewStatus: newReviewStatus,
          notes,
          pointsAwarded,
        }),
      ],
    );

    // Notify post owner about moderator's final decision.
    const notificationType = approved ? "POST_PUBLISHED" : "POST_REJECTED";

    const notificationMessage = approved
      ? "Your post has been approved by a moderator and published."
      : `Your post was rejected by a moderator. Reason: ${
          notes || "The post did not meet community guidelines."
        }`;

    await connection.execute(
      `
  INSERT IGNORE INTO notifications
    (user_id, actor_id, post_id, type, message, event_key)
  VALUES (?, ?, ?, ?, ?, ?)
  `,
      [
        item.author_id,
        req.user.id,
        postId,
        notificationType,
        notificationMessage,
        approved ? `post:${postId}:published` : `post:${postId}:rejected`,
      ],
    );

    await connection.commit();

    return res.json({
      success: true,
      message: approved
        ? "Post approved and published successfully."
        : "Post rejected successfully.",
      postId,
      status: newPostStatus,
      reviewStatus: newReviewStatus,
      pointsAwarded,
    });
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;

  } finally {
    connection.release();
  }
}));



// ============================================
// USER VIOLATION MANAGEMENT
// ============================================

// GET /api/admin/violations
router.get(
  '/violations',
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  asyncRoute(async (req, res) => {
    const violations = await query.all(`
      SELECT
        v.id,
        v.user_id,
        v.post_id,
        v.violation_type,
        v.severity,
        v.reason,
        v.status,
        v.reviewed_by,
        v.created_at,
        u.name AS user_name,
        u.email AS user_email,
        u.student_id,
        u.status AS user_status,
        p.title AS post_title,
        reviewer.name AS reviewer_name
      FROM user_violations v
      JOIN users u ON u.id = v.user_id
      LEFT JOIN posts p ON p.id = v.post_id
      LEFT JOIN users reviewer ON reviewer.id = v.reviewed_by
      ORDER BY v.created_at DESC
      LIMIT 200
    `);

    res.json(violations);
  })
);


// GET /api/admin/users/:id/violations
router.get(
  '/users/:id/violations',
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const user = await query.get(`
      SELECT id, name, email, student_id, role, status,
             department, batch, knowledge_points
      FROM users
      WHERE id = ?
    `, userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const violations = await query.all(`
      SELECT
        v.id,
        v.user_id,
        v.post_id,
        v.violation_type,
        v.severity,
        v.reason,
        v.status,
        v.reviewed_by,
        v.created_at,
        p.title AS post_title,
        reviewer.name AS reviewer_name
      FROM user_violations v
      LEFT JOIN posts p ON p.id = v.post_id
      LEFT JOIN users reviewer ON reviewer.id = v.reviewed_by
      WHERE v.user_id = ?
      ORDER BY v.created_at DESC
    `, userId);

        const appeals = await query.all(`
      SELECT
        a.id,
        a.violation_id,
        a.user_id,
        a.appeal_reason,
        a.evidence,
        a.status,
        a.reviewer_note,
        a.created_at,
        a.reviewed_at,
        reviewer.name AS reviewer_name
      FROM violation_appeals a
      LEFT JOIN users reviewer ON reviewer.id = a.reviewed_by
      WHERE a.user_id = ?
      ORDER BY a.created_at DESC
    `, userId);

    res.json({ user, violations, appeals });
  })
);


// GET /api/admin/violation-stats
router.get(
  '/violation-stats',
  requireRole(['ADMIN', 'SUPER_ADMIN']),
  asyncRoute(async (req, res) => {
    const violationCounts = await query.get(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN severity = 'WARNING' AND status = 'ACTIVE' THEN 1 ELSE 0 END) AS warnings,
        SUM(CASE WHEN severity = 'STRIKE' AND status = 'ACTIVE' THEN 1 ELSE 0 END) AS strikes,
        SUM(CASE WHEN severity = 'SEVERE' AND status = 'ACTIVE' THEN 1 ELSE 0 END) AS severe,
        SUM(CASE WHEN status = 'REVERSED' THEN 1 ELSE 0 END) AS reversed
      FROM user_violations
    `);

    const suspended = await query.get(`
      SELECT
        SUM(CASE WHEN status = 'SUSPENDED' THEN 1 ELSE 0 END) AS suspended,
        SUM(CASE WHEN status = 'BANNED' THEN 1 ELSE 0 END) AS banned
      FROM users
    `);

    res.json({
      total: Number(violationCounts?.total || 0),
      warnings: Number(violationCounts?.warnings || 0),
      strikes: Number(violationCounts?.strikes || 0),
      severe: Number(violationCounts?.severe || 0),
      reversed: Number(violationCounts?.reversed || 0),
      suspended: Number(suspended?.suspended || 0),
      banned: Number(suspended?.banned || 0)
    });
  })
);


// GET /api/admin/stats
router.get('/stats', asyncRoute(async (req, res) => {
  const studentsRow = await query.get(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'STUDENT'"
  );

  const resourcesRow = await query.get(
    "SELECT COUNT(*) AS count FROM posts WHERE type = 'Resource'"
  );

  const postsRow = await query.get(
    "SELECT COUNT(*) AS count FROM posts"
  );

  const commentsRow = await query.get(
    "SELECT COUNT(*) AS count FROM comments"
  );

  const coursesRow = await query.get(
    "SELECT COUNT(*) AS count FROM courses"
  );

  const reportsRow = await query.get(
    "SELECT COUNT(*) AS count FROM reports WHERE status = 'PENDING'"
  );

  // Convert MySQL COUNT results to JavaScript numbers.
  const totalStudents = Number(studentsRow?.count ?? 0);
  const totalResources = Number(resourcesRow?.count ?? 0);
  const totalDiscussions =
    Number(postsRow?.count ?? 0) + Number(commentsRow?.count ?? 0);
  const totalCourses = Number(coursesRow?.count ?? 0);
  const reportedContent = Number(reportsRow?.count ?? 0);

  // Get actual post uploads for the last six calendar months.
  const monthlyRows = await query.all(`
    SELECT
      DATE_FORMAT(created_at, '%Y-%m') AS month_key,
      COUNT(*) AS uploads
    FROM posts
    WHERE created_at >= DATE_SUB(
      DATE_FORMAT(CURDATE(), '%Y-%m-01'),
      INTERVAL 5 MONTH
    )
    GROUP BY DATE_FORMAT(created_at, '%Y-%m')
    ORDER BY month_key ASC
  `);

  const monthlyMap = new Map(
    monthlyRows.map(row => [row.month_key, Number(row.uploads)])
  );

  const chartData = [];

  const currentMonth = new Date();
  currentMonth.setDate(1);

  for (let i = 5; i >= 0; i--) {
    const monthDate = new Date(currentMonth);
    monthDate.setMonth(monthDate.getMonth() - i);

    const year = monthDate.getFullYear();
    const monthNumber = String(monthDate.getMonth() + 1).padStart(2, '0');
    const monthKey = `${year}-${monthNumber}`;

    chartData.push({
      month: monthDate.toLocaleString('en-US', { month: 'short' }),
      uploads: monthlyMap.get(monthKey) ?? 0
    });
  }

  res.json({
    kpis: {
      totalStudents,
      totalResources,
      totalDiscussions,
      totalCourses,
      reportedContent
    },
    chartData
  });
}));


// GET /api/admin/reports - Content Moderation Queue
router.get('/reports', asyncRoute(async (req, res) => {
  const sql = `
    SELECT 
      r.id, r.reason, r.status, r.created_at,
      p.id as post_id, p.title as post_title, p.content as post_content,
      u.name as reporter_name, u.email as reporter_email
    FROM reports r
    JOIN posts p ON r.post_id = p.id
    JOIN users u ON r.reporter_id = u.id
    ORDER BY r.created_at DESC
  `;

  const reports = await query.all(sql);
  res.json({ reports });
}));

// PATCH /api/admin/reports/:id - Resolve or Dismiss Report
router.patch('/reports/:id', asyncRoute(async (req, res) => {
  const { status, action } = req.body; // status: 'RESOLVED' or 'DISMISSED'
  const reportId = req.params.id;

  const report = await query.get('SELECT * FROM reports WHERE id = ?', reportId);
  if (!report) {
    return res.status(404).json({ error: 'Report not found.' });
  }

  await query.run('UPDATE reports SET status = ? WHERE id = ?', status || 'RESOLVED', reportId);

  // If action is to delete post
  if (action === "DELETE_POST") {
    await query.run(
      "DELETE FROM sci_content_fingerprints WHERE post_id = ?",
      report.post_id,
    );

    await query.run("DELETE FROM posts WHERE id = ?", report.post_id);
    await logAudit(
      req.user.id,
      "DELETE_REPORTED_POST",
      "POST",
      report.post_id,
      { reportId, reason: report.reason },
    );
  } else {
    await logAudit(req.user.id, "RESOLVE_REPORT", "REPORT", reportId, {
      status,
      reason: report.reason,
    });
  }

  res.json({ message: `Report marked as ${status}.`, success: true });
}));

// GET /api/admin/users - User Directory & RBAC management
router.get('/users', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const { search, role, status } = req.query;

  let sql = `
    SELECT id, name, email, student_id, role, department, batch, knowledge_points, status, created_at
    FROM users
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    sql += ` AND (name LIKE ? OR email LIKE ? OR student_id LIKE ?)`;
    const pat = `%${search}%`;
    params.push(pat, pat, pat);
  }
  if (role) {
    sql += ` AND role = ?`;
    params.push(role);
  }
  if (status) {
    sql += ` AND status = ?`;
    params.push(status);
  }

  sql += ` ORDER BY created_at DESC LIMIT 100`;

  const users = await query.all(sql, ...params);
  res.json({ users });
}));

// PATCH /api/admin/users/:id/role - Role Assignment (Admin only)
router.patch('/users/:id/role', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const { role } = req.body;
  const targetUserId = req.params.id;

  if (!['STUDENT', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  // Prevent regular admin from promoting to super admin
  if (role === 'SUPER_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Only Super Administrators can assign the Super Admin role.' });
  }

  await query.run('UPDATE users SET role = ? WHERE id = ?', role, targetUserId);
  await logAudit(req.user.id, 'CHANGE_ROLE', 'USER', targetUserId, { newRole: role });

  res.json({ message: `User role updated to ${role}.`, success: true });
}));


// PATCH /api/admin/users/:id/status
// Temporary suspension, permanent ban and restoration.

router.patch(
  "/users/:id/status",
  requireRole(["ADMIN", "SUPER_ADMIN"]),
  asyncRoute(async (req, res) => {
    const targetUserId = Number(req.params.id);
    const { status, durationDays, reason } = req.body;

    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ error: "Invalid user ID." });
    }

    if (!["ACTIVE", "SUSPENDED", "BANNED"].includes(status)) {
      return res.status(400).json({ error: "Invalid account status." });
    }

    if (status === "SUSPENDED" &&
        ![1, 3, 7, 30].includes(Number(durationDays))) {
      return res.status(400).json({
        error: "Suspension must be 1, 3, 7 or 30 days."
      });
    }

    const cleanReason = String(reason || "").trim();

    if (status !== "ACTIVE" && !cleanReason) {
      return res.status(400).json({
        error: "A restriction reason is required."
      });
    }

    if (req.user.id === targetUserId && status !== "ACTIVE") {
      return res.status(403).json({
        error: "You cannot restrict your own account."
      });
    }

    const targetUser = await query.get(
      `SELECT id, name, role, status, suspended_until,
              restriction_reason
       FROM users WHERE id = ?`,
      targetUserId
    );

    if (!targetUser) {
      return res.status(404).json({ error: "User not found." });
    }

    if (
      targetUser.role === "SUPER_ADMIN" &&
      req.user.role !== "SUPER_ADMIN"
    ) {
      return res.status(403).json({
        error: "Only a SUPER_ADMIN can change this account."
      });
    }

    if (status === "SUSPENDED") {
      await query.run(
        `UPDATE users
         SET status = 'SUSPENDED',
             suspended_until = DATE_ADD(NOW(), INTERVAL ${Number(durationDays)} DAY),
             restriction_reason = ?,
             restricted_by = ?
         WHERE id = ?`,
        cleanReason,
        req.user.id,
        targetUserId
      );
    } else if (status === "BANNED") {
      await query.run(
        `UPDATE users
         SET status = 'BANNED',
             suspended_until = NULL,
             restriction_reason = ?,
             restricted_by = ?
         WHERE id = ?`,
        cleanReason,
        req.user.id,
        targetUserId
      );
    } else {
      if (targetUser.status === "ACTIVE") {
        return res.status(409).json({
          error: "This account is already active."
        });
      }

      await query.run(
        `UPDATE users
         SET status = 'ACTIVE',
             suspended_until = NULL,
             restriction_reason = NULL,
             restricted_by = NULL
         WHERE id = ?`,
        targetUserId
      );
    }

    await logAudit(
      req.user.id,
      status === "ACTIVE"
        ? "RESTORE_USER_ACCOUNT"
        : status === "BANNED"
        ? "PERMANENTLY_BAN_USER"
        : "TEMPORARILY_SUSPEND_USER",
      "USER",
      targetUserId,
      {
        userName: targetUser.name,
        previousStatus: targetUser.status,
        newStatus: status,
        durationDays: status === "SUSPENDED"
          ? Number(durationDays)
          : null,
        reason: cleanReason || null,
        previousReason: targetUser.restriction_reason,
        previousExpiry: targetUser.suspended_until
      }
    );

    res.json({
      success: true,
      message: status === "ACTIVE"
        ? "Account successfully restored."
        : status === "BANNED"
        ? "Account permanently banned."
        : `Account suspended for ${durationDays} days.`,
      status
    });
  })
);



// GET /api/admin/audit-logs - View Audit History
router.get('/audit-logs', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const sql = `
    SELECT 
      a.id, a.action, a.target_type, a.target_id, a.details, a.created_at,
      COALESCE(u.name, 'System') as actor_name, COALESCE(u.email, 'Automatic system action') as actor_email, COALESCE(u.role, 'SYSTEM') as actor_role
    FROM audit_logs a
    LEFT JOIN users u ON a.actor_id = u.id
    ORDER BY a.created_at DESC LIMIT 50
  `;

  const logs = await query.all(sql);
  res.json({ logs });
}));


// ==========================================
// COURSE MANAGEMENT (ADMIN / SUPER ADMIN ONLY)
// ==========================================

// GET /api/admin/departments
router.get('/departments', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const departments = await query.all(
    'SELECT id, code, name FROM departments ORDER BY name ASC'
  );

  res.json({ departments });
}));

// GET /api/admin/courses
router.get('/courses', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const courses = await query.all(`
    SELECT
      c.id,
      c.code,
      c.name,
      c.department_id,
      c.semester,
      c.description,
      d.name AS department_name,
      d.code AS department_code,
      (SELECT COUNT(*) FROM posts p WHERE p.course_id = c.id) AS resources_count
    FROM courses c
    LEFT JOIN departments d ON d.id = c.department_id
    ORDER BY c.code ASC
  `);

  res.json({ courses });
}));

// POST /api/admin/courses
router.post('/courses', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const { code, name, department_id, semester, description } = req.body;

  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanSemester = typeof semester === 'string' ? semester.trim() : '';
  const cleanDescription = typeof description === 'string' ? description.trim() : '';

  if (!cleanCode || !cleanName || !department_id || !cleanSemester) {
    return res.status(400).json({
      error: 'Course code, name, department, and semester are required.'
    });
  }

  if (cleanCode.length > 50 || cleanName.length > 255 || cleanSemester.length > 100) {
    return res.status(400).json({ error: 'One or more fields exceed the allowed length.' });
  }

  const department = await query.get(
    'SELECT id FROM departments WHERE id = ?',
    department_id
  );

  if (!department) {
    return res.status(400).json({ error: 'Selected department does not exist.' });
  }

  const existing = await query.get(
    'SELECT id FROM courses WHERE code = ?',
    cleanCode
  );

  if (existing) {
    return res.status(409).json({ error: 'A course with this code already exists.' });
  }

  const result = await query.run(
    `INSERT INTO courses (code, name, department_id, semester, description)
     VALUES (?, ?, ?, ?, ?)`,
    cleanCode,
    cleanName,
    Number(department_id),
    cleanSemester,
    cleanDescription || null
  );

  await logAudit(req.user.id, 'CREATE_COURSE', 'COURSE', result.insertId, {
    code: cleanCode,
    name: cleanName
  });

  res.status(201).json({
    success: true,
    message: 'Course created successfully.',
    courseId: result.insertId
  });
}));

// PUT /api/admin/courses/:id
router.put('/courses/:id', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const courseId = Number(req.params.id);

  if (!Number.isInteger(courseId) || courseId <= 0) {
    return res.status(400).json({ error: 'Invalid course ID.' });
  }

  const { code, name, department_id, semester, description } = req.body;

  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanSemester = typeof semester === 'string' ? semester.trim() : '';
  const cleanDescription = typeof description === 'string' ? description.trim() : '';

  if (!cleanCode || !cleanName || !department_id || !cleanSemester) {
    return res.status(400).json({
      error: 'Course code, name, department, and semester are required.'
    });
  }

  if (cleanCode.length > 50 || cleanName.length > 255 || cleanSemester.length > 100) {
    return res.status(400).json({ error: 'One or more fields exceed the allowed length.' });
  }

  const currentCourse = await query.get(
    'SELECT id FROM courses WHERE id = ?',
    courseId
  );

  if (!currentCourse) {
    return res.status(404).json({ error: 'Course not found.' });
  }

  const department = await query.get(
    'SELECT id FROM departments WHERE id = ?',
    department_id
  );

  if (!department) {
    return res.status(400).json({ error: 'Selected department does not exist.' });
  }

  const duplicate = await query.get(
    'SELECT id FROM courses WHERE code = ? AND id <> ?',
    cleanCode,
    courseId
  );

  if (duplicate) {
    return res.status(409).json({ error: 'Another course already uses this code.' });
  }

  await query.run(
    `UPDATE courses
     SET code = ?, name = ?, department_id = ?, semester = ?, description = ?
     WHERE id = ?`,
    cleanCode,
    cleanName,
    Number(department_id),
    cleanSemester,
    cleanDescription || null,
    courseId
  );

  await logAudit(req.user.id, 'UPDATE_COURSE', 'COURSE', courseId, {
    code: cleanCode,
    name: cleanName
  });

  res.json({ success: true, message: 'Course updated successfully.' });
}));

// DELETE /api/admin/courses/:id
router.delete('/courses/:id', requireRole(['ADMIN', 'SUPER_ADMIN']), asyncRoute(async (req, res) => {
  const courseId = Number(req.params.id);

  if (!Number.isInteger(courseId) || courseId <= 0) {
    return res.status(400).json({ error: 'Invalid course ID.' });
  }

  const course = await query.get(
    'SELECT id, code, name FROM courses WHERE id = ?',
    courseId
  );

  if (!course) {
    return res.status(404).json({ error: 'Course not found.' });
  }

  const resourceCount = await query.get(
    'SELECT COUNT(*) AS count FROM posts WHERE course_id = ?',
    courseId
  );

  if (Number(resourceCount?.count || 0) > 0) {
    return res.status(409).json({
      error: `This course has ${resourceCount.count} associated posts/resources. Remove or reassign them before deleting the course.`
    });
  }

  await query.run('DELETE FROM courses WHERE id = ?', courseId);

  await logAudit(req.user.id, 'DELETE_COURSE', 'COURSE', courseId, {
    code: course.code,
    name: course.name
  });

  res.json({ success: true, message: 'Course deleted successfully.' });
}));


// ============================================
// VIOLATION APPEAL MANAGEMENT
// ============================================

// GET /api/admin/appeals
router.get(
  "/appeals",
  requireRole(["ADMIN", "SUPER_ADMIN"]),
  asyncRoute(async (req, res) => {
    const appeals = await query.all(`
      SELECT
        a.id,
        a.violation_id,
        a.user_id,
        a.appeal_reason,
        a.evidence,
        a.status,
        a.reviewer_note,
        a.created_at,
        u.name AS user_name,
        u.email AS user_email,
        u.student_id,
        v.post_id,
        v.severity,
        v.reason AS violation_reason,
        p.title AS post_title,
        reviewer.name AS reviewer_name
      FROM violation_appeals a
      JOIN users u ON u.id = a.user_id
      JOIN user_violations v ON v.id = a.violation_id
      LEFT JOIN posts p ON p.id = v.post_id
      LEFT JOIN users reviewer ON reviewer.id = a.reviewed_by
      ORDER BY
        CASE WHEN a.status = 'PENDING' THEN 0 ELSE 1 END,
        a.created_at DESC
      LIMIT 200
    `);

    res.json(appeals);
  })
);


// PATCH /api/admin/appeals/:id/review
router.patch(
  "/appeals/:id/review",
  requireRole(["ADMIN", "SUPER_ADMIN"]),
  asyncRoute(async (req, res) => {
    const appealId = Number(req.params.id);
    const decision = String(req.body.decision || "").toUpperCase();
    const reviewerNote = String(req.body.reviewer_note || "").trim();

    if (!Number.isInteger(appealId) || appealId <= 0) {
      return res.status(400).json({ error: "Invalid appeal ID." });
    }

    if (!["APPROVED", "REJECTED"].includes(decision)) {
      return res.status(400).json({
        error: "Decision must be APPROVED or REJECTED."
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [appealRows] = await connection.execute(
        `SELECT
           a.id, a.violation_id, a.user_id, a.status,
           v.post_id, v.status AS violation_status
         FROM violation_appeals a
         JOIN user_violations v ON v.id = a.violation_id
         WHERE a.id = ?
         FOR UPDATE`,
        [appealId],
      );

      const appeal = appealRows[0];

      if (!appeal) {
        await connection.rollback();
        return res.status(404).json({ error: "Appeal not found." });
      }

      if (appeal.status !== "PENDING") {
        await connection.rollback();
        return res.status(409).json({
          error: "This appeal has already been reviewed.",
        });
      }

      if (decision === "APPROVED" && appeal.violation_status !== "ACTIVE") {
        await connection.rollback();
        return res.status(409).json({
          error: "This violation is no longer active.",
        });
      }

      const newViolationStatus =
        decision === "APPROVED" ? "REVERSED" : appeal.violation_status;

      await connection.execute(
        `UPDATE violation_appeals
         SET status = ?,
             reviewed_by = ?,
             reviewer_note = ?,
             reviewed_at = NOW()
         WHERE id = ?`,
        [decision, req.user.id, reviewerNote || null, appealId],
      );

      if (decision === "APPROVED") {
        await connection.execute(
          `UPDATE user_violations
           SET status = 'REVERSED',
               reviewed_by = ?
           WHERE id = ? AND status = 'ACTIVE'`,
          [req.user.id, appeal.violation_id],
        );
      }

      await connection.execute(
        `INSERT INTO moderation_audit_logs (
          post_id,
          actor_type,
          actor_user_id,
          action,
          previous_status,
          new_status,
          details
        )
        VALUES (?, 'USER', ?, ?, ?, ?, ?)`,
        [
          appeal.post_id,
          req.user.id,
          `VIOLATION_APPEAL_${decision}`,
          appeal.violation_status,
          newViolationStatus,
          JSON.stringify({
            appeal_id: appealId,
            violation_id: appeal.violation_id,
            student_id: appeal.user_id,
            reviewer_note: reviewerNote || null,
          }),
        ],
      );

      // Notify the student about the final appeal decision.
      const notificationType =
        decision === "APPROVED"
          ? "APPEAL_APPROVED"
          : "APPEAL_REJECTED";

      const notificationMessage =
        decision === "APPROVED"
          ? "Your violation appeal was approved. The violation has been reversed."
          : `Your violation appeal was rejected.${
              reviewerNote ? ` Reviewer note: ${reviewerNote}` : ""
            }`;

      const notificationEventKey =
        decision === "APPROVED"
          ? `appeal:${appeal.id}:approved`
          : `appeal:${appeal.id}:rejected`;

      await connection.execute(
        `INSERT IGNORE INTO notifications
          (user_id, actor_id, post_id, type, message, event_key)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          appeal.user_id,
          req.user.id,
          appeal.post_id,
          notificationType,
          notificationMessage,
          notificationEventKey,
        ],
      );

      await connection.commit();

      res.json({
        success: true,
        message: `Appeal ${decision.toLowerCase()} successfully.`,
        status: decision,
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);


export default router;




