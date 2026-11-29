
import { Router } from "express";
import { query, asyncRoute } from "../db/index.js";
import { verifyToken } from "../middleware/auth.js";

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



router.get(
  "/:identifier",
  verifyToken,
  asyncRoute(async (req, res) => {
    const param = req.params.identifier;
    const viewer = req.user;

    const user = await query.get(
      `SELECT id, name, email, student_id, role, department, batch,
              avatar_url, knowledge_points, created_at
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
     u.name AS author_name,
     u.avatar_url AS author_avatar,
     u.department AS author_department,
     u.batch AS author_batch
   FROM posts p
   JOIN users u ON u.id = p.author_id
   WHERE p.author_id = ?
     AND ${visiblePostCondition}
   ORDER BY p.created_at DESC
   LIMIT 50`,
      user.id,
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
        ...user,
        stats: {
          posts: Number(postsCount.count || 0),
          resources: Number(resourcesCount.count || 0),
          answers: Number(answersCount.count || 0),
          helpful: Number(helpfulCount.total || 0),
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

          // Original post attachments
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

export default router;
