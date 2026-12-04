import { Router } from "express";
import { query, asyncRoute } from "../db/index.js";
import { verifyToken } from "../middleware/auth.js";
import { profileUpload } from "../middleware/profileUpload.js";

const router = Router();

// Only show public posts, or course posts the viewer is allowed to access.
const visiblePostCondition = `
  (
    p.course_id IS NULL
    OR ? IN ('ADMIN', 'SUPER_ADMIN')
    OR EXISTS (
      SELECT 1
      FROM course_enrollments ce
      WHERE ce.course_id = p.course_id
        AND ce.user_id = ?
    )
  )
`;

const editableFields = {
  name: { max: 255 },
  bio: { max: 500 },
  phone: { max: 30 },
  location: { max: 255 },
  website: { max: 500, url: true },
  linkedin_url: { max: 500, url: true },
  github_url: { max: 500, url: true },
};

function normalizeBoolean(value) {
  if (value === true || value === 1 || value === "1" || value === "true") {
    return 1;
  }

  if (value === false || value === 0 || value === "0" || value === "false") {
    return 0;
  }

  return null;
}

function validateOptionalUrl(value, fieldName) {
  if (!value) return null;

  try {
    const parsed = new URL(value);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error();
    }

    return value;
  } catch {
    const error = new Error(`${fieldName} must be a valid HTTP or HTTPS URL.`);
    error.status = 400;
    throw error;
  }
}

async function getAttachments(postIds) {
  if (!postIds.length) return new Map();

  const placeholders = postIds.map(() => "?").join(",");

  const rows = await query.all(
    `SELECT id, post_id, file_name, file_size, file_type
     FROM attachments
     WHERE post_id IN (${placeholders})
     ORDER BY id ASC`,
    ...postIds,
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
      url: `/api/posts/attachments/${row.id}/download`,
    });
  }

  return attachmentMap;
}

// --------------------------------------------------
// UPDATE CURRENT USER PROFILE
// PUT /api/users/me/profile
// --------------------------------------------------

router.put(
  "/me/profile",
  verifyToken,
  asyncRoute(async (req, res) => {
    const updates = [];
    const values = [];

    for (const [field, config] of Object.entries(editableFields)) {
      if (req.body[field] === undefined) continue;

      let value = String(req.body[field] ?? "").trim();

      if (value.length > config.max) {
        return res.status(400).json({
          error: `${field} cannot exceed ${config.max} characters.`,
        });
      }

      if (config.url) {
        value = validateOptionalUrl(value, field);
      }

      updates.push(`${field} = ?`);
      values.push(value || null);
    }

    if (req.body.profile_visibility !== undefined) {
      const visibility = String(req.body.profile_visibility).toUpperCase();

      if (!["PUBLIC", "PRIVATE"].includes(visibility)) {
        return res.status(400).json({
          error: "Profile visibility must be PUBLIC or PRIVATE.",
        });
      }

      updates.push("profile_visibility = ?");
      values.push(visibility);
    }

    for (const field of ["show_email", "show_student_id"]) {
      if (req.body[field] === undefined) continue;

      const value = normalizeBoolean(req.body[field]);

      if (value === null) {
        return res.status(400).json({
          error: `${field} must be true or false.`,
        });
      }

      updates.push(`${field} = ?`);
      values.push(value);
    }

    if (!updates.length) {
      return res.status(400).json({
        error: "No valid profile fields were provided.",
      });
    }

    values.push(req.user.id);

    await query.run(
      `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
      ...values,
    );

    const updatedUser = await query.get(
      `SELECT id, name, email, student_id, role, department, batch,
              avatar_url, cover_url, bio, phone, location,
              website, linkedin_url, github_url,
              profile_visibility, show_email, show_student_id,
              knowledge_points, created_at
       FROM users
       WHERE id = ?`,
      req.user.id,
    );

    res.json({
      message: "Profile updated successfully.",
      user: updatedUser,
    });
  }),
);

// --------------------------------------------------
// UPLOAD AVATAR AND COVER PHOTO
// POST /api/users/me/images
// --------------------------------------------------

router.post(
  "/me/images",
  verifyToken,
  profileUpload,
  asyncRoute(async (req, res) => {
    const updates = [];
    const values = [];

    const avatar = req.files?.avatar?.[0];
    const cover = req.files?.cover?.[0];

    if (!avatar && !cover) {
      return res.status(400).json({
        error: "Please select an avatar or cover image.",
      });
    }

    if (avatar) {
      updates.push("avatar_url = ?");
      values.push(`/uploads/profiles/avatars/${avatar.filename}`);
    }

    if (cover) {
      updates.push("cover_url = ?");
      values.push(`/uploads/profiles/covers/${cover.filename}`);
    }

    values.push(req.user.id);

    await query.run(
      `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
      ...values,
    );

    const updatedUser = await query.get(
      `SELECT id, avatar_url, cover_url
       FROM users
       WHERE id = ?`,
      req.user.id,
    );

    res.json({
      message: "Profile images uploaded successfully.",
      user: updatedUser,
    });
  }),
);




// --------------------------------------------------
// GLOBAL PEOPLE SEARCH
// GET /api/users/search?q=keyword
// --------------------------------------------------

router.get(
  "/search",
  verifyToken,
  asyncRoute(async (req, res) => {
    const search = String(req.query.q || "").trim();

    if (search.length < 2) {
      return res.json({ users: [] });
    }

    if (search.length > 50) {
      return res.status(400).json({
        error: "Search query is too long.",
      });
    }

    const pattern = `%${search}%`;
    const viewer = req.user;

    const users = await query.all(
      `SELECT
         id,
         name,
         department,
         batch,
         avatar_url
       FROM users
       WHERE (
         name LIKE ?
         OR department LIKE ?
         OR batch LIKE ?
       )
       AND (
         profile_visibility = 'PUBLIC'
         OR id = ?
         OR ? IN ('ADMIN', 'SUPER_ADMIN')
       )
       ORDER BY name ASC
       LIMIT 8`,
      pattern,
      pattern,
      pattern,
      viewer.id,
      viewer.role
    );

    res.json({ users });
  })
);

// --------------------------------------------------
// VIEW USER PROFILE
// GET /api/users/:identifier
// --------------------------------------------------

router.get(
  "/:identifier",
  verifyToken,
  asyncRoute(async (req, res) => {
    const param = req.params.identifier;
    const viewer = req.user;

    const user = await query.get(
      `SELECT id, name, email, student_id, role, department, batch,
              avatar_url, cover_url, bio, phone, location,
              website, linkedin_url, github_url,
              profile_visibility, show_email, show_student_id,
              knowledge_points, created_at
       FROM users
       WHERE id = ? OR student_id = ? OR email = ?`,
      param,
      param,
      param,
    );

    if (!user) {
      return res.status(404).json({
        error: "Student profile not found.",
      });
    }

    const isOwner = Number(viewer.id) === Number(user.id);
    const isAdmin = ["ADMIN", "SUPER_ADMIN"].includes(viewer.role);

    // Private profiles are only visible to their owner and administrators.
    if (user.profile_visibility === "PRIVATE" && !isOwner && !isAdmin) {
      return res.status(403).json({
        error: "This profile is private.",
      });
    }

    // Remove sensitive fields according to profile visibility settings.
    const visibleUser = { ...user };

    if (!isOwner && !isAdmin) {
      if (!Number(user.show_email)) {
        delete visibleUser.email;
      }

      if (!Number(user.show_student_id)) {
        delete visibleUser.student_id;
      }

      // Phone number is only visible to the owner and administrators.
      delete visibleUser.phone;
    }

    const visibilityParams = [viewer.role, viewer.id];

    const postsCount = await query.get(
      `SELECT COUNT(*) AS count
       FROM posts p
       WHERE p.author_id = ?
         AND p.type <> 'Resource'
         AND ${visiblePostCondition}`,
      user.id,
      ...visibilityParams,
    );

    const resourcesCount = await query.get(
      `SELECT COUNT(*) AS count
       FROM posts p
       WHERE p.author_id = ?
         AND p.type = 'Resource'
         AND ${visiblePostCondition}`,
      user.id,
      ...visibilityParams,
    );

    const answersCount = await query.get(
      `SELECT COUNT(*) AS count
       FROM comments c
       JOIN posts p ON p.id = c.post_id
       WHERE c.author_id = ?
         AND ${visiblePostCondition}`,
      user.id,
      ...visibilityParams,
    );

    const helpfulCount = await query.get(
      `SELECT COALESCE(SUM(p.helpful_count), 0) AS total
       FROM posts p
       WHERE p.author_id = ?
         AND ${visiblePostCondition}`,
      user.id,
      ...visibilityParams,
    );

    const userPosts = await query.all(
      `SELECT
     p.id,
     p.type,
     p.title,
     p.content,
     p.tags,
     p.helpful_count,
     p.comments_count,
     p.created_at,
     p.author_id,
     p.author_id AS authorId,
     p.author_id AS author_id,
     p.status,
     u.name AS author_name,
     u.avatar_url AS author_avatar,
     u.department AS author_department,
     u.batch AS author_batch
   FROM posts p
   JOIN users u ON u.id = p.author_id
   
   
   WHERE p.author_id = ?
AND (
  p.status = 'PUBLISHED'
  OR (
    ? = 1
    AND p.status IN ('PENDING', 'REJECTED')
  )
)
AND ${visiblePostCondition}



   ORDER BY p.created_at DESC
   LIMIT 50`,
      user.id,
      isOwner ? 1 : 0,
      ...visibilityParams,
    );

    const attachmentMap = await getAttachments(
      userPosts.map((post) => post.id),
    );

    const answers = await query.all(
      `SELECT
         c.id, c.content, c.parent_comment_id, c.helpful_count,
         c.created_at, p.id AS post_id, p.title AS post_title
       FROM comments c
       JOIN posts p ON p.id = c.post_id
       WHERE c.author_id = ?
         AND ${visiblePostCondition}
       ORDER BY c.created_at DESC
       LIMIT 50`,
      user.id,
      ...visibilityParams,
    );

    res.json({
      user: {
        ...visibleUser,
        stats: {
          posts: Number(postsCount?.count || 0),
          resources: Number(resourcesCount?.count || 0),
          answers: Number(answersCount?.count || 0),
          helpful: Number(helpfulCount?.total || 0),
        },
      },

      posts: userPosts.map((p) => {
        const attachments = attachmentMap.get(p.id) || [];

        return {
          ...p,
          tags: JSON.parse(p.tags || "[]"),
          helpfulCount: Number(p.helpful_count || 0),
          commentsCount: Number(p.comments_count || 0),
          createdAt: p.created_at,
          hasLiked: false,
          isSaved: false,
          attachments,
          attachment: attachments[0] || null,

          author: {
            id: Number(p.author_id),
            name: p.author_name,
            meta: `${p.author_department || ""} • ${p.author_batch || ""}`,
            avatar: p.author_avatar || "",
          },
        };
      }),

      answers,
    });
  }),
);



// ============================================
// STUDENT VIOLATION APPEALS
// ============================================

// ============================================
// STUDENT VIOLATION APPEALS
// ============================================

// GET /api/users/me/violations
router.get(
  "/me/violations",
  verifyToken,
  asyncRoute(async (req, res) => {
    const violations = await query.all(
      `SELECT
         v.id, v.post_id, v.violation_type, v.severity,
         v.reason, v.status, v.created_at,
         p.title AS post_title,
         a.id AS appeal_id,
         a.status AS appeal_status,
         a.appeal_reason,
         a.reviewer_note,
         a.created_at AS appeal_created_at
       FROM user_violations v
       LEFT JOIN posts p ON p.id = v.post_id
       LEFT JOIN violation_appeals a ON a.violation_id = v.id
       WHERE v.user_id = ?
       ORDER BY v.created_at DESC`,
      req.user.id
    );

    res.json(violations);
  })
);

// POST /api/users/me/violations/:id/appeal
router.post(
  "/me/violations/:id/appeal",
  verifyToken,
  asyncRoute(async (req, res) => {
    const violationId = Number(req.params.id);
    const appealReason = String(req.body.appeal_reason || "").trim();
    const evidence = req.body.evidence
      ? String(req.body.evidence).trim()
      : null;

    if (!Number.isInteger(violationId) || violationId <= 0) {
      return res.status(400).json({
        error: "Invalid violation ID."
      });
    }

    if (appealReason.length < 10 || appealReason.length > 3000) {
      return res.status(400).json({
        error: "Appeal reason must be between 10 and 3000 characters."
      });
    }

    const violation = await query.get(
      `SELECT id, status
       FROM user_violations
       WHERE id = ? AND user_id = ?`,
      violationId,
      req.user.id
    );

    if (!violation) {
      return res.status(404).json({
        error: "Violation not found."
      });
    }

    if (violation.status !== "ACTIVE") {
      return res.status(400).json({
        error: "Only active violations can be appealed."
      });
    }

    const existing = await query.get(
      `SELECT id
       FROM violation_appeals
       WHERE violation_id = ?`,
      violationId
    );

    if (existing) {
      return res.status(409).json({
        error: "An appeal has already been submitted."
      });
    }

    await query.run(
      `INSERT INTO violation_appeals
       (violation_id, user_id, appeal_reason, evidence)
       VALUES (?, ?, ?, ?)`,
      violationId,
      req.user.id,
      appealReason,
      evidence
    );

    res.status(201).json({
      success: true,
      message: "Your appeal has been submitted."
    });
  })
);


export default router;
