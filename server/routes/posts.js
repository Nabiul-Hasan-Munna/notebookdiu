
import { randomUUID } from "node:crypto";
import { Router } from 'express';

import { query, asyncRoute, pool, awardKnowledgePoints } from "../db/index.js";
import { canAccessPost } from "../middleware/postAccess.js";
import { verifyToken, optionalAuth } from '../middleware/auth.js';
import { upload, UPLOAD_DIR } from '../middleware/upload.js';
import { unlink } from 'node:fs/promises';
import { basename, extname, join } from "node:path";

import { moderatePost } from "../services/moderation.js";
import { syncPostFingerprints } from '../services/sci.service.js';

const router = Router();

const allowedPostTypes = [
  'Knowledge',
  'Resource',
  'Question',
  'Project',
  'Link',
  'Media',
  'Discussion'
];

function parseTags(tags) {
  if (Array.isArray(tags)) return tags;

  if (typeof tags === 'string') {
    try {
      const parsed = JSON.parse(tags);
      return Array.isArray(parsed) ? parsed : [tags];
    } catch {
      return tags ? [tags] : [];
    }
  }

  return [];
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function getAttachments(postIds) {
  if (!postIds.length) return new Map();

  const placeholders = postIds.map(() => '?').join(',');

  const rows = await query.all(
    `SELECT id, post_id, file_name, file_size, file_type
     FROM attachments
     WHERE post_id IN (${placeholders})
     ORDER BY id ASC`,
    ...postIds
  );

  const attachmentMap = new Map();

  for (const row of rows) {
    if (!attachmentMap.has(row.post_id)) {
      attachmentMap.set(row.post_id, []);
    }

    attachmentMap.get(row.post_id).push({
      id: row.id,
      name: row.file_name,
      size: row.file_size,
      type: row.file_type,
      url: `/api/posts/attachments/${row.id}/download`
    });
  }

  return attachmentMap;
}

function formatPost(row, attachments = []) {
  return {
    id: row.id,
    status: row.status || "PUBLISHED",
    type: row.type,
    title: row.title,
    content: row.content,
    tags: parseTags(row.tags),
    helpfulCount: row.helpful_count,
    commentsCount: row.comments_count,
    hasLiked: Boolean(row.has_liked),
    isSaved: Boolean(row.is_saved),
    createdAt: row.created_at,
    author: {
      id: row.author_id,
      name: row.author_name,
      meta: `${row.author_department} • Batch ${row.author_batch}`,
      avatar: row.author_avatar,
    },
    course: row.course_code
      ? { code: row.course_code, name: row.course_name }
      : null,
    attachments,
    moderation: {
      aiDecision: row.ai_decision || null,
      riskLevel: row.ai_risk_level || null,
      confidence: row.ai_confidence != null ? Number(row.ai_confidence) : null,
      reasons: (() => {
        try {
          return JSON.parse(row.ai_reasons || "[]");
        } catch {
          return [];
        }
      })(),
      reviewStatus: row.review_status || null,
      reviewNotes: row.review_notes || null,
      reviewedAt: row.reviewed_at || null,
    },
    attachment: attachments[0] || null,
  };
}

// GET /api/posts - Browse Feed
router.get(
  "/",
  optionalAuth,
  asyncRoute(async (req, res) => {
    const { course, type, search } = req.query;
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 50, 1),
      100,
    );
    const currentUserId = req.user ? req.user.id : 0;

    let sql = `
    SELECT
      p.id, p.type, p.title, p.content, p.tags,q.ai_decision,
q.risk_level AS ai_risk_level,
q.confidence AS ai_confidence,
q.ai_reasons,
q.review_status,
q.review_notes,
q.reviewed_at,
      p.helpful_count, p.comments_count, p.created_at,
      u.id AS author_id, u.name AS author_name,
      u.department AS author_department, u.batch AS author_batch,
      u.avatar_url AS author_avatar,
      c.code AS course_code, c.name AS course_name,
      EXISTS(
        SELECT 1 FROM post_likes
        WHERE post_id = p.id AND user_id = ?
      ) AS has_liked,
      EXISTS(
        SELECT 1 FROM saved_posts
        WHERE post_id = p.id AND user_id = ?
      ) AS is_saved
    FROM posts p
    JOIN users u ON p.author_id = u.id
    LEFT JOIN courses c ON p.course_id = c.id
    LEFT JOIN post_moderation_queue q ON q.post_id = p.id
    WHERE p.status = 'PUBLISHED'
  `;

    const params = [currentUserId, currentUserId];

    if (course) {
      sql += ` AND c.code = ? AND p.course_id IS NOT NULL`;
      params.push(course);

      if (!["ADMIN", "SUPER_ADMIN"].includes(req.user?.role)) {
        if (!req.user) {
          return res.status(401).json({ error: "Authentication required." });
        }

        sql += ` AND EXISTS (
        SELECT 1
        FROM course_enrollments ce
        WHERE ce.course_id = p.course_id
          AND ce.user_id = ?
      )`;
        params.push(req.user.id);
      }
    } else {
      sql += ` AND p.course_id IS NULL`;
    }

    if (type && type !== "all") {
      sql += ` AND LOWER(p.type) = LOWER(?)`;
      params.push(type);
    }

    // Global Post Search
    if (search !== undefined) {
      const searchTerm = String(search).trim();

      if (searchTerm.length < 2) {
        return res.json({ posts: [] });
      }

      if (searchTerm.length > 50) {
        return res.status(400).json({
          error: "Search query is too long.",
        });
      }

      sql += `
    AND (
      p.title LIKE ?
      OR p.content LIKE ?
      OR p.tags LIKE ?
    )
  `;

      const pattern = `%${searchTerm}%`;

      params.push(pattern, pattern, pattern);
    }

    sql += ` ORDER BY p.created_at DESC LIMIT ?`;
    params.push(limit);

    const rows = await query.all(sql, ...params);

    const attachmentMap = await getAttachments(rows.map((row) => row.id));

    const posts = rows.map((row) =>
      formatPost(row, attachmentMap.get(row.id) || []),
    );

    res.json({ posts });
  }),
);

// GET /api/posts/attachments/:id/download
// Authenticated attachment download
router.get('/attachments/:id/download', verifyToken, asyncRoute(async (req, res) => {
  const attachment = await query.get(
    'SELECT file_name, file_url FROM attachments WHERE id = ?',
    req.params.id
  );

    const access = await query.get(
      "SELECT post_id FROM attachments WHERE id = ?",
      req.params.id,
    );

    const canModerate = ["ADMIN", "SUPER_ADMIN", "MODERATOR"].includes(
      req.user?.role,
    );

    if (
      !access ||
      (!canModerate && !(await canAccessPost(req.user, access.post_id)))
    ) {
      return res.status(403).json({ error: "Access denied." });
    }

  if (!attachment || !attachment.file_url) {
    return res.status(404).json({ error: 'Attachment not found.' });
  }

  const storedFilename = basename(attachment.file_url);
  const filePath = join(UPLOAD_DIR, storedFilename);

  res.download(filePath, attachment.file_name, (error) => {
    if (error && !res.headersSent) {
      res.status(404).json({ error: 'File could not be downloaded.' });
    }
  });
}));


// GET /api/posts/attachments/:id/preview
// Authenticated inline attachment preview

// GET /api/posts/attachments/:id/preview
// Authenticated inline attachment preview
router.get('/attachments/:id/preview', verifyToken, asyncRoute(async (req, res) => {
  const attachment = await query.get(
    'SELECT file_name, file_type, file_url FROM attachments WHERE id = ?',
    req.params.id
  );

  if (!attachment || !attachment.file_url) {
    return res.status(404).json({ error: 'Attachment not found.' });
  }

  // Check access to the parent post
  const access = await query.get(
    'SELECT post_id FROM attachments WHERE id = ?',
    req.params.id
  );

  if (!access || !(await canAccessPost(req.user, access.post_id))) {
    return res.status(403).json({ error: 'Access denied.' });
  }
const fileExtension = extname(attachment.file_name || "").toLowerCase();

const imageExtensions = [
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".bmp",
  ".svg",
];

const isImage =
  attachment.file_type?.toLowerCase().startsWith("image/") ||
  imageExtensions.includes(fileExtension);

const isPDF =
  attachment.file_type?.toLowerCase() === "application/pdf" ||
  fileExtension === ".pdf";

if (!isImage && !isPDF) {
  return res.status(400).json({
    error: "This attachment type cannot be previewed.",
  });
}

  const storedFilename = basename(attachment.file_url);
  const filePath = join(UPLOAD_DIR, storedFilename);

  if (isPDF) {
    res.type("application/pdf");
  } else {
    const mimeTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".bmp": "image/bmp",
      ".svg": "image/svg+xml",
    };

    res.type(mimeTypes[fileExtension] || attachment.file_type);
  }
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) {
      res.status(404).json({ error: 'Image could not be previewed.' });
    }
  });
}));



// GET /api/posts/user/saved - Get Bookmarked Resources
// Keep this route before /:id.

// GET /api/posts/user/saved - Get Bookmarked Resources
// Keep this route before /:id.
router.get('/user/saved', verifyToken, asyncRoute(async (req, res) => {
  const sql = `
    SELECT
      p.id, p.type, p.title, p.content, p.tags,
      p.helpful_count, p.comments_count, p.created_at,
      u.name AS author_name
    FROM saved_posts s
    JOIN posts p ON s.post_id = p.id
    JOIN users u ON p.author_id = u.id
    WHERE s.user_id = ?
      AND p.status = 'PUBLISHED'
      AND (
        p.course_id IS NULL
        OR ? IN ('ADMIN', 'SUPER_ADMIN')
        OR EXISTS (
          SELECT 1
          FROM course_enrollments ce
          WHERE ce.course_id = p.course_id
            AND ce.user_id = ?
        )
      )
    ORDER BY s.created_at DESC
  `;

  const rows = await query.all(
    sql,
    req.user.id,
    req.user.role,
    req.user.id
  );

  const attachmentMap = await getAttachments(rows.map(row => row.id));

  const items = rows.map(row => {
    const attachments = attachmentMap.get(row.id) || [];
    const firstAttachment = attachments[0] || null;

    return {
      id: row.id,
      title: row.title,
      content: row.content,
      author: row.author_name,
      type: row.type,
      helpfulCount: row.helpful_count,
      commentsCount: row.comments_count,
      fileType: firstAttachment?.type || 'PDF',
      fileName: firstAttachment?.name || null,
      fileSize: firstAttachment?.size || null,
      attachments,
      tags: parseTags(row.tags),
      createdAt: row.created_at
    };
  });

  res.json({ savedItems: items });
}));


// GET /api/posts/:id - Single Post Detail
router.get('/:id', optionalAuth, asyncRoute(async (req, res) => {
  const currentUserId = req.user ? req.user.id : 0;

  const sql = `
    SELECT
  p.id, p.status, p.type, p.title, p.content, p.tags,
      q.ai_decision,
q.risk_level AS ai_risk_level,
q.confidence AS ai_confidence,
q.ai_reasons,
q.review_status,
q.review_notes,
q.reviewed_at,
      p.helpful_count, p.comments_count, p.created_at,
      u.id AS author_id, u.name AS author_name,
      u.department AS author_department, u.batch AS author_batch,
      u.avatar_url AS author_avatar,
      c.code AS course_code, c.name AS course_name,
      EXISTS(
        SELECT 1 FROM post_likes
        WHERE post_id = p.id AND user_id = ?
      ) AS has_liked,
      EXISTS(
        SELECT 1 FROM saved_posts
        WHERE post_id = p.id AND user_id = ?
      ) AS is_saved
    FROM posts p
    JOIN users u ON p.author_id = u.id
    LEFT JOIN courses c ON p.course_id = c.id
    LEFT JOIN post_moderation_queue q ON q.post_id = p.id
    WHERE p.id = ?
  `;

  const row = await query.get(sql, currentUserId, currentUserId, req.params.id);

  if (!row) {
    return res.status(404).json({ error: "Post not found." });
  }

  // Prevent unauthorized access to private course posts
  // Protect private and moderation-related posts.
  if (!(await canAccessPost(req.user, row.id))) {
    return res.status(403).json({
      error: "This post is not publicly accessible.",
    });
  }

  const attachmentMap = await getAttachments([row.id]);
  const post = formatPost(row, attachmentMap.get(row.id) || []);

  res.json({ post });
})
);

// POST /api/posts - Create Post with Multiple Attachments
router.post(
  '/',
  verifyToken,
  upload.array('attachments', 10),
  asyncRoute(async (req, res) => {
console.log('[POST DEBUG] Request body:', req.body);
console.log('[POST DEBUG] Uploaded files:', req.files?.length || 0);
    const { title, content, type = "Knowledge", courseCode = null } = req.body;

    const tags = parseTags(req.body.tags);
    const files = req.files || [];

    if (!title?.trim() || !content?.trim()) {
      for (const file of files) {
        await unlink(file.path).catch(() => {});
      }

      return res.status(400).json({
        error: 'Post title and description are required.'
      });
    }

    if (!allowedPostTypes.includes(type)) {
      for (const file of files) {
        await unlink(file.path).catch(() => {});
      }

      return res.status(400).json({
        error: 'Invalid post type.'
      });
    }

    let postId = null;

    try {
      let courseId = null;

      if (courseCode) {
        const course = await query.get(
          "SELECT id FROM courses WHERE code = ?",
          courseCode.trim().toUpperCase(),
        );

        if (!course) {
          for (const file of files) {
            await unlink(file.path).catch(() => {});
          }

          return res.status(404).json({
            error: "Course not found.",
          });
        }

        const isAdmin = ["ADMIN", "SUPER_ADMIN"].includes(req.user.role);

        if (!isAdmin) {
          const enrollment = await query.get(
            `SELECT id FROM course_enrollments
     WHERE user_id = ? AND course_id = ?`,
            req.user.id,
            course.id,
          );

          if (!enrollment) {
            for (const file of files) {
              await unlink(file.path).catch(() => {});
            }

            return res.status(403).json({
              error: "You must be enrolled in this course to publish here.",
            });
          }
        }

        courseId = course.id;
      }

      const tagsJson = JSON.stringify(tags);

      // Run moderation before making the post visible.
      const moderation = await moderatePost({
        title: title.trim(),
        content: content.trim(),
        type,
        tags,
        files,
      });

      // Build a user-facing moderation result.
      // Internal model/provider details are deliberately not returned.
      const moderationResponse = {
        decision: moderation.decision,
        riskLevel: moderation.riskLevel,
        confidence: moderation.confidence,
        reasons: moderation.reasons || [],
        checked: moderation.checked,
      };

      // PREVIEW MODE: Do not create a post or save any records.
      if (req.body.moderationPreview === "true") {
        for (const file of files) {
          await unlink(file.path).catch(() => {});
        }

        return res.json({
          preview: true,
          status:
            moderation.decision === "AUTO_PUBLISH" ? "PUBLISHED" : "PENDING",
          moderation: moderationResponse,
        });
      }

      // A confirmation is required before creating the post.
      let expectedModeration = null;

      try {
        expectedModeration = JSON.parse(
          req.body.moderationConfirmation || "null",
        );
      } catch {
        expectedModeration = null;
      }

      if (
        !expectedModeration ||
        typeof expectedModeration.decision !== "string" ||
        typeof expectedModeration.riskLevel !== "string" ||
        typeof expectedModeration.checked !== "boolean"
      ) {
        for (const file of files) {
          await unlink(file.path).catch(() => {});
        }

        return res.status(400).json({
          error:
            "Content review confirmation is required. Please preview again.",
        });
      }

      // Moderation runs again at confirmation time. If the result changed,
      // ask the user to review the updated result before creating the post.
      const moderationChanged =
        expectedModeration.decision !== moderation.decision ||
        expectedModeration.riskLevel !== moderation.riskLevel ||
        expectedModeration.checked !== moderation.checked;

      if (moderationChanged) {
        for (const file of files) {
          await unlink(file.path).catch(() => {});
        }

        return res.status(409).json({
          moderationChanged: true,
          preview: true,
          status:
            moderation.decision === "AUTO_PUBLISH" ? "PUBLISHED" : "PENDING",
          moderation: moderationResponse,
        });
      }

      const postStatus =
        moderation.decision === "AUTO_PUBLISH" ? "PUBLISHED" : "PENDING";

      const insertPost = await query.run(
        `
  INSERT INTO posts
    (author_id, course_id, type, title, content, tags, status)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`,
        req.user.id,
        courseId,
        type,
        title.trim(),
        content.trim(),
        tagsJson,
        postStatus,
      );

      postId = insertPost.lastInsertRowid;

      // Notify post owner about the initial AI moderation decision.
      const notificationConfig = {
        AUTO_PUBLISH: {
          type: "POST_PUBLISHED",
          message: "Your post has been reviewed and published.",
          eventKey: `post:${postId}:ai-approved`,
        },

        HUMAN_REVIEW: {
          type: "POST_REVIEW",
          message: "Your post has been submitted and is awaiting review.",
          eventKey: `post:${postId}:ai-review`,
        },

        REJECT_RECOMMENDED: {
          type: "POST_SUBMITTED",
          message: "Your post is awaiting further review.",
          eventKey: `post:${postId}:ai-rejection-review`,
        },
      };

      const notification =
        notificationConfig[moderation.decision] ||
        notificationConfig.HUMAN_REVIEW;

      await query.run(
        `INSERT IGNORE INTO notifications
    (user_id, actor_id, post_id, type, message, metadata, event_key)
   VALUES (?, NULL, ?, ?, ?, ?, ?)`,
        req.user.id,
        postId,
        notification.type,
        notification.message,
        JSON.stringify({
          aiDecision: moderation.decision,
          riskLevel: moderation.riskLevel,
          confidence: Math.round((moderation.confidence || 0) * 100),
          reasons: moderation.reasons || [],
          model: moderation.model || null,
        }),
        notification.eventKey,
      );

      // Save the AI decision and review state.
      const queueResult = await query.run(
        `
  INSERT INTO post_moderation_queue
    (post_id, ai_decision, risk_level, confidence, ai_reasons,
     ai_model, ai_checked_at, review_status)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`,
        postId,
        moderation.decision,
        moderation.riskLevel,
        moderation.confidence,
        JSON.stringify(moderation.reasons),
        moderation.model,
        moderation.checked ? new Date() : null,
        postStatus === "PUBLISHED" ? "NOT_REQUIRED" : "PENDING",
      );

      // Record the moderation decision in the audit history.
      await query.run(
        `
  INSERT INTO moderation_audit_logs
    (post_id, queue_id, actor_type, actor_user_id, action,
     previous_status, new_status, details)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`,
        postId,
        queueResult.lastInsertRowid,
        moderation.checked ? "AI" : "SYSTEM",
        null,
        moderation.checked
          ? "AI_MODERATION_DECISION"
          : "MODERATION_FALLBACK_REVIEW",
        null,
        postStatus,
        JSON.stringify({
          decision: moderation.decision,
          riskLevel: moderation.riskLevel,
          confidence: moderation.confidence,
          reasons: moderation.reasons,
        }),
      );

      // Insert all uploaded files.
      for (const file of files) {
        await query.run(
          `
          INSERT INTO attachments
            (post_id, file_name, file_size, file_type, file_url)
          VALUES (?, ?, ?, ?, ?)
        `,
          postId,
          file.originalname,
          formatFileSize(file.size),
          file.mimetype,
          file.filename,
        );
      }

      // Preserve support for older JSON-based single attachments.
      if (files.length === 0 && req.body.attachment) {
        let attachment = req.body.attachment;

        if (typeof attachment === "string") {
          try {
            attachment = JSON.parse(attachment);
          } catch {
            attachment = null;
          }
        }

        if (attachment?.name) {
          await query.run(
            `
            INSERT INTO attachments
              (post_id, file_name, file_size, file_type, file_url)
            VALUES (?, ?, ?, ?, ?)
          `,
            postId,
            attachment.name,
            attachment.size || "1.0 MB",
            attachment.type || "PDF",
            attachment.url || "",
          );
        }
      }

      // Award publication points only for AI-approved posts.
      // The unique event key prevents duplicate rewards after re-moderation.
      // Award points only when AI approves the post.
      // The helper handles duplicate prevention and balance updates.
      // SCI: Register fingerprints after post and attachments are saved.
      try {
        await syncPostFingerprints({
          postId,
          authorId: req.user.id,
          title,
          content,
        });
      } catch (sciError) {
        console.error(
          "[SCI] Create fingerprint registration failed:",
          sciError,
        );
      }

      if (moderation.decision === "AUTO_PUBLISH") {
        await awardKnowledgePoints({
          userId: req.user.id,
          postId,
          points: 10,
          eventType: "POST_PUBLISHED",
          eventKey: `post:${postId}:published`,
          description: "Post published after content review",
        });
      }

      res.status(201).json({
        message:
          postStatus === "PUBLISHED"
            ? "Post published successfully!"
            : "Post submitted successfully and is awaiting moderator review.",

        postId,
        status: postStatus,

        moderation: moderationResponse,

        attachmentCount: files.length,
      });
    } catch (error) {
      // Remove uploaded files if post creation fails.
      for (const file of files) {
        await unlink(file.path).catch(() => {});
      }

      // Remove the incomplete post and its attachment records.
      if (postId) {
        await query.run('DELETE FROM posts WHERE id = ?', postId).catch(() => {});
      }

      throw error;
    }
  })
);


// DELETE /api/posts/:id - Delete Own Post
router.delete('/:id', verifyToken, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  const userId = req.user.id;

  if (!Number.isInteger(postId) || postId <= 0) {
    return res.status(400).json({ error: 'Invalid post ID.' });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [posts] = await connection.execute(
      'SELECT id, author_id FROM posts WHERE id = ? FOR UPDATE',
      [postId]
    );

    if (!posts.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (Number(posts[0].author_id) !== Number(userId)) {
      await connection.rollback();
      return res.status(403).json({
        error: 'You are not allowed to delete this post.'
      });
    }

    const [attachments] = await connection.execute(
      'SELECT file_url FROM attachments WHERE post_id = ?',
      [postId]
    );

    await connection.execute(
      'DELETE FROM posts WHERE id = ? AND author_id = ?',
      [postId, userId]
    );

    await connection.commit();

    for (const attachment of attachments) {
      const filename = basename(attachment.file_url || '');

      if (filename) {
        await unlink(join(UPLOAD_DIR, filename)).catch(() => {});
      }
    }

    return res.json({
      message: 'Post deleted successfully!',
      postId
    });

  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}));



// PUT /api/posts/:id - Edit Existing Post with AI Moderation
router.put(
  '/:id',
  verifyToken,
  upload.array('attachments', 10),
  asyncRoute(async (req, res) => {
    const postId = Number(req.params.id);
    const userId = req.user.id;
    const files = req.files || [];

    const cleanupFiles = async () => {
      for (const file of files) {
        await unlink(file.path).catch(() => {});
      }
    };

    const {
      title,
      content,
      type,
      courseCode
    } = req.body;

    const tags = parseTags(req.body.tags);

    if (!Number.isInteger(postId) || postId <= 0) {
      await cleanupFiles();
      return res.status(400).json({ error: 'Invalid post ID.' });
    }

    if (!title?.trim() || !content?.trim()) {
      await cleanupFiles();
      return res.status(400).json({
        error: 'Post title and description are required.'
      });
    }

    if (!allowedPostTypes.includes(type)) {
      await cleanupFiles();
      return res.status(400).json({
        error: 'Invalid post type.'
      });
    }

    let connection;

    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [posts] = await connection.execute(
        `SELECT id, author_id, course_id, status
         FROM posts
         WHERE id = ?
         FOR UPDATE`,
        [postId]
      );

      if (!posts.length) {
        await connection.rollback();
        await cleanupFiles();
        return res.status(404).json({ error: 'Post not found.' });
      }

      const existingPost = posts[0];
      const previousStatus = existingPost.status;

      if (Number(existingPost.author_id) !== Number(userId)) {
        await connection.rollback();
        await cleanupFiles();
        return res.status(403).json({
          error: 'You are not allowed to edit this post.'
        });
      }

      // Verify access to the existing course post.
      if (existingPost.course_id) {
        const isAdmin = ['ADMIN', 'SUPER_ADMIN'].includes(req.user.role);

        if (!isAdmin) {
          const [enrollments] = await connection.execute(
            `SELECT id FROM course_enrollments
             WHERE user_id = ? AND course_id = ?`,
            [userId, existingPost.course_id]
          );

          if (!enrollments.length) {
            await connection.rollback();
            await cleanupFiles();

            return res.status(403).json({
              error: 'You no longer have access to this course post.'
            });
          }
        }
      }

      // Find the selected course.
      let courseId = existingPost.course_id;

      if (courseCode?.trim()) {
        const [courses] = await connection.execute(
          'SELECT id FROM courses WHERE code = ?',
          [courseCode.trim().toUpperCase()]
        );

        if (!courses.length) {
          await connection.rollback();
          await cleanupFiles();

          return res.status(404).json({
            error: 'Course not found.'
          });
        }

        courseId = courses[0].id;

        const isAdmin = ['ADMIN', 'SUPER_ADMIN'].includes(req.user.role);

        if (!isAdmin) {
          const [enrollments] = await connection.execute(
            `SELECT id FROM course_enrollments
             WHERE user_id = ? AND course_id = ?`,
            [userId, courseId]
          );

          if (!enrollments.length) {
            await connection.rollback();
            await cleanupFiles();

            return res.status(403).json({
              error: 'You must be enrolled in this course.'
            });
          }
        }
      }

      // Load existing attachments as well as new uploads.
      const [existingAttachments] = await connection.execute(
        `SELECT file_name, file_type, file_url
         FROM attachments
         WHERE post_id = ?`,
        [postId]
      );

      const moderationFiles = [
        ...existingAttachments.map((file) => ({
          originalname: file.file_name,
          mimetype: file.file_type,
          path: join(UPLOAD_DIR, basename(file.file_url || "")),
        })),
        ...files,
      ];

      // Run Groq AI moderation again after every edit.
      const moderation = await moderatePost({
        title: title.trim(),
        content: content.trim(),
        type,
        tags,
        files: moderationFiles
      });


      const moderationResponse = {
        decision: moderation.decision,
        riskLevel: moderation.riskLevel,
        confidence: moderation.confidence,
        reasons: moderation.reasons || [],
        checked: moderation.checked,
      };

      // PREVIEW: Analyze without saving anything.
      if (req.body.moderationPreview === "true") {
        await connection.rollback();
        await cleanupFiles();

        return res.json({
          preview: true,
          status:
            moderation.decision === "AUTO_PUBLISH" ? "PUBLISHED" : "PENDING",
          moderation: moderationResponse,
        });
      }

      // Require the exact preview decision before allowing a save.
      let expectedModeration = null;

      try {
        expectedModeration = JSON.parse(
          req.body.moderationConfirmation || "null",
        );
      } catch {
        expectedModeration = null;
      }

      if (!expectedModeration) {
        await connection.rollback();
        await cleanupFiles();

        return res.status(400).json({
          error: "Moderation confirmation is required. Please preview again.",
        });
      }

      const moderationChanged =
        expectedModeration.decision !== moderation.decision ||
        expectedModeration.riskLevel !== moderation.riskLevel ||
        expectedModeration.checked !== moderation.checked;

      if (moderationChanged) {
        await connection.rollback();
        await cleanupFiles();

        return res.status(409).json({
          moderationChanged: true,
          preview: true,
          status:
            moderation.decision === "AUTO_PUBLISH" ? "PUBLISHED" : "PENDING",
          moderation: moderationResponse,
        });
      }

      // Only high-confidence, low-risk safe posts can be published.
      const postStatus =
        moderation.decision === 'AUTO_PUBLISH'
          ? 'PUBLISHED'
          : 'PENDING';

      const reviewStatus =
        postStatus === 'PUBLISHED'
          ? 'NOT_REQUIRED'
          : 'PENDING';

      // Update post information and moderation-controlled status.
      await connection.execute(
        `UPDATE posts
         SET title = ?,
             content = ?,
             type = ?,
             course_id = ?,
             tags = ?,
             status = ?
         WHERE id = ? AND author_id = ?`,
        [
          title.trim(),
          content.trim(),
          type,
          courseId,
          JSON.stringify(tags),
          postStatus,
          postId,
          userId
        ]
      );

      // Add newly uploaded attachments.
      for (const file of files) {
        await connection.execute(
          `INSERT INTO attachments
            (post_id, file_name, file_size, file_type, file_url)
           VALUES (?, ?, ?, ?, ?)`,
          [
            postId,
            file.originalname,
            formatFileSize(file.size),
            file.mimetype,
            file.filename
          ]
        );
      }

      // Insert or update the existing moderation queue entry.
      await connection.execute(
        `INSERT INTO post_moderation_queue (
          post_id,
          ai_decision,
          risk_level,
          confidence,
          ai_reasons,
          ai_model,
          ai_checked_at,
          review_status,
          assigned_to,
          reviewed_by,
          reviewed_at,
          review_notes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL)
        ON DUPLICATE KEY UPDATE
          ai_decision = VALUES(ai_decision),
          risk_level = VALUES(risk_level),
          confidence = VALUES(confidence),
          ai_reasons = VALUES(ai_reasons),
          ai_model = VALUES(ai_model),
          ai_checked_at = VALUES(ai_checked_at),
          review_status = VALUES(review_status),
          assigned_to = NULL,
          reviewed_by = NULL,
          reviewed_at = NULL,
          review_notes = NULL`,
        [
          postId,
          moderation.decision,
          moderation.riskLevel,
          moderation.confidence,
          JSON.stringify(moderation.reasons || []),
          moderation.model,
          moderation.checked ? new Date() : null,
          reviewStatus
        ]
      );

      // Get the queue ID for audit history.
      const [queueRows] = await connection.execute(
        `SELECT id
         FROM post_moderation_queue
         WHERE post_id = ?`,
        [postId]
      );

      const queueId = queueRows[0]?.id || null;

      // Record the AI decision or fail-safe fallback.
      await connection.execute(
        `INSERT INTO moderation_audit_logs (
          post_id,
          queue_id,
          actor_type,
          actor_user_id,
          action,
          previous_status,
          new_status,
          details
        )
        VALUES (?, ?, ?, NULL, ?, ?, ?, ?)`,
        [
          postId,
          queueId,
          moderation.checked ? 'AI' : 'SYSTEM',
          moderation.checked
            ? 'AI_REMODERATION_AFTER_EDIT'
            : 'AI_REMODERATION_FALLBACK',
          previousStatus,
          postStatus,
          JSON.stringify({
            decision: moderation.decision,
            riskLevel: moderation.riskLevel,
            confidence: moderation.confidence,
            reasons: moderation.reasons || [],
            model: moderation.model,
            checked: moderation.checked
          })
        ]
      );

      // Record that the owner edited the post.
      await connection.execute(
        `INSERT INTO moderation_audit_logs (
          post_id,
          queue_id,
          actor_type,
          actor_user_id,
          action,
          previous_status,
          new_status,
          details
        )
        VALUES (?, ?, 'USER', ?, 'POST_EDITED', ?, ?, ?)`,
        [
          postId,
          queueId,
          userId,
          previousStatus,
          postStatus,
          JSON.stringify({
            attachmentCount: files.length,
            reModerated: true
          })
        ]
      );

      await connection.commit();

      // SCI: Refresh fingerprints using the updated post and attachments.
      try {
        await syncPostFingerprints({
          postId,
          authorId: userId,
          title,
          content
        });
      } catch (sciError) {
        console.error("[SCI] Edit fingerprint refresh failed:", sciError);
      }

      return res.json({
        message: postStatus === 'PUBLISHED'
          ? 'Post updated and approved by AI moderation.'
          : 'Post updated and sent for moderator review.',
        postId,
        status: postStatus,
        moderation: {
          decision: moderation.decision,
          riskLevel: moderation.riskLevel,
          confidence: moderation.confidence,
          reasons: moderation.reasons,
          model: moderation.model,
          checked: moderation.checked
        },
        attachmentCount: files.length
      });

    } catch (error) {
      if (connection) {
        await connection.rollback().catch(() => {});
      }

      await cleanupFiles();
      throw error;

    } finally {
      if (connection) {
        connection.release();
      }
    }
  })
);

// POST /api/posts/:id/helpful - Toggle Helpful Upvote


// POST /api/posts/:id/helpful - Toggle Helpful Upvote
router.post('/:id/helpful', verifyToken, asyncRoute(async (req, res) => {
  const postId = Number(req.params.id);
  const userId = Number(req.user.id);

  if (!Number.isInteger(postId) || postId <= 0) {
    return res.status(400).json({ error: "Invalid post ID." });
  }

  const post = await query.get(
    "SELECT id, author_id FROM posts WHERE id = ?",
    postId
  );

  if (!post) {
    return res.status(404).json({ error: "Post not found." });
  }

  if (!(await canAccessPost(req.user, postId))) {
    return res.status(403).json({
      error: "Access denied.",
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Lock the post to prevent concurrent Helpful updates.
    const [postRows] = await connection.execute(
      "SELECT id, author_id FROM posts WHERE id = ? FOR UPDATE",
      [postId]
    );

    if (!postRows.length) {
      await connection.rollback();
      return res.status(404).json({ error: "Post not found." });
    }

    const lockedPost = postRows[0];
    const authorId = Number(lockedPost.author_id);

    const [existingRows] = await connection.execute(
      `SELECT user_id
       FROM post_likes
       WHERE user_id = ? AND post_id = ?
       FOR UPDATE`,
      [userId, postId]
    );

    // --------------------------------------------------
    // REMOVE HELPFUL
    // --------------------------------------------------
    if (existingRows.length > 0) {
      await connection.execute(
        "DELETE FROM post_likes WHERE user_id = ? AND post_id = ?",
        [userId, postId]
      );

      await connection.execute(
        `UPDATE posts
         SET helpful_count = GREATEST(0, helpful_count - 1)
         WHERE id = ?`,
        [postId]
      );

      // Find previously awarded Helpful points for this
      // user/post pair, including legacy event keys.
      const legacyKey = `helpful:${postId}:${userId}`;
      const awardPrefix = `${legacyKey}:%`;
      const reversalPrefix = `helpful-reversal:${postId}:${userId}:%`;

      const [ledgerRows] = await connection.execute(
        `SELECT COALESCE(SUM(points), 0) AS net_points
         FROM knowledge_points_ledger
         WHERE event_type IN ('HELPFUL', 'HELPFUL_REVERSAL')
           AND (
             event_key = ?
             OR event_key LIKE ?
             OR event_key LIKE ?
           )`,
        [legacyKey, awardPrefix, reversalPrefix]
      );

      const netPoints = Number(ledgerRows[0].net_points || 0);

      // Reverse only points that were actually awarded.
      // Self-reactions never receive a reward.
      if (authorId !== userId && netPoints > 0) {
        const reversalPoints = -netPoints;

        const reversalKey =
          `helpful-reversal:${postId}:${userId}:${randomUUID()}`;

        const [ledgerResult] = await connection.execute(
          `INSERT IGNORE INTO knowledge_points_ledger
            (user_id, post_id, points, event_type, event_key, description)
           VALUES (?, ?, ?, 'HELPFUL_REVERSAL', ?, ?)`,
          [
            authorId,
            postId,
            reversalPoints,
            reversalKey,
            "Helpful reaction removed; reward reversed",
          ]
        );

        if (ledgerResult.affectedRows === 1) {
          await connection.execute(
            `UPDATE users
             SET knowledge_points = knowledge_points + ?
             WHERE id = ?`,
            [reversalPoints, authorId]
          );
        }
      }

      const [updatedRows] = await connection.execute(
        "SELECT helpful_count FROM posts WHERE id = ?",
        [postId]
      );

      await connection.commit();

      return res.json({
        hasLiked: false,
        helpfulCount: updatedRows[0].helpful_count,
      });
    }

    // --------------------------------------------------
    // ADD HELPFUL
    // --------------------------------------------------
    await connection.execute(
      "INSERT INTO post_likes (user_id, post_id) VALUES (?, ?)",
      [userId, postId]
    );

    await connection.execute(
      `UPDATE posts
       SET helpful_count = helpful_count + 1
       WHERE id = ?`,
      [postId]
    );

    // No reward for reacting to your own post.
    if (authorId !== userId) {
      const eventKey =
        `helpful:${postId}:${userId}:${randomUUID()}`;

      const [ledgerResult] = await connection.execute(
        `INSERT IGNORE INTO knowledge_points_ledger
          (user_id, post_id, points, event_type, event_key, description)
         VALUES (?, ?, 5, 'HELPFUL', ?, ?)`,
        [
          authorId,
          postId,
          eventKey,
          "Post marked as helpful",
        ]
      );

      if (ledgerResult.affectedRows === 1) {
        await connection.execute(
          `UPDATE users
           SET knowledge_points = knowledge_points + 5
           WHERE id = ?`,
          [authorId]
        );
      }

      await connection.execute(
        `INSERT INTO notifications
          (user_id, actor_id, post_id, type, message)
         VALUES (?, ?, ?, 'HELPFUL', ?)`,
        [
          authorId,
          userId,
          postId,
          "marked your post as helpful",
        ]
      );
    }

    const [updatedRows] = await connection.execute(
      "SELECT helpful_count FROM posts WHERE id = ?",
      [postId]
    );

    await connection.commit();

    return res.json({
      hasLiked: true,
      helpfulCount: updatedRows[0].helpful_count,
    });

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));



// POST /api/posts/:id/save - Toggle Save Bookmark
router.post('/:id/save', verifyToken, asyncRoute(async (req, res) => {
  const postId = req.params.id;
  const userId = req.user.id;

  const existing = await query.get(
    'SELECT 1 FROM saved_posts WHERE user_id = ? AND post_id = ?',
    userId,
    postId
  );

  if (existing) {
    await query.run(
      'DELETE FROM saved_posts WHERE user_id = ? AND post_id = ?',
      userId,
      postId
    );

    return res.json({
      isSaved: false,
      message: 'Removed from saved resources.'
    });
  }

  await query.run(
    'INSERT INTO saved_posts (user_id, post_id) VALUES (?, ?)',
    userId,
    postId
  );

  res.json({
    isSaved: true,
    message: 'Saved to your personal resources!'
  });
}));

export default router;




