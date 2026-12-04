import { query } from "../db/index.js";

const MODERATOR_ROLES = ["ADMIN", "SUPER_ADMIN", "MODERATOR"];

export async function canAccessPost(user, postId) {
  const post = await query.get(
    `SELECT id, author_id, course_id, status
     FROM posts
     WHERE id = ?`,
    postId,
  );

  if (!post) return false;

  const isModerator = MODERATOR_ROLES.includes(user?.role);
  const isAuthor = Number(user?.id) === Number(post.author_id);

  // Non-published posts are private:
  // only the author and authorized moderators can access them.
  if (post.status !== "PUBLISHED") {
    return isAuthor || isModerator;
  }

  // Admins and moderators can access all published posts.
  if (isModerator) return true;

  // Public published posts are accessible to everyone.
  if (!post.course_id) return true;

  // Course posts require authentication.
  if (!user) return false;

  // Other users must be enrolled in the course.
  const enrollment = await query.get(
    `SELECT id
     FROM course_enrollments
     WHERE user_id = ? AND course_id = ?`,
    user.id,
    post.course_id,
  );

  return !!enrollment;
}
