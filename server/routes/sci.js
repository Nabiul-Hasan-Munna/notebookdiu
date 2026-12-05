import { Router } from "express";
import { findDuplicateFingerprints } from "../services/sci.service.js";
import { canAccessPost } from "../middleware/postAccess.js";

const router = Router();

router.post("/check-duplicates", async (req, res, next) => {
  try {
    const { fingerprints, excludePostId } = req.body || {};

    if (!Array.isArray(fingerprints) || fingerprints.length > 20) {
      return res.status(400).json({
        error: "Invalid fingerprints. Maximum 20 allowed."
      });
    }

    const valid = fingerprints.every(item =>
      item &&
      ["TEXT", "FILE"].includes(item.type) &&
      typeof item.hash === "string" &&
      /^[a-f0-9]{64}$/i.test(item.hash)
    );

    if (!valid) {
      return res.status(400).json({
        error: "Invalid fingerprint format."
      });
    }

    const excludedId = excludePostId == null
      ? null
      : Number(excludePostId);

    if (
      excludedId !== null &&
      (!Number.isSafeInteger(excludedId) || excludedId <= 0)
    ) {
      return res.status(400).json({
        error: "Invalid excluded post ID."
      });
    }

    if (fingerprints.length === 0) {
      return res.json({
        success: true,
        isDuplicate: false,
        duplicateCount: 0,
        matchedTypes: [],
        duplicatePosts: []
      });
    }

    const matches = await findDuplicateFingerprints(
      fingerprints,
      excludedId
    );

    // Verify access before exposing any matching post information.
    const accessResults = await Promise.all(
      matches.map(async post => ({
        post,
        allowed: await canAccessPost(req.user, post.post_id)
      }))
    );

    const accessiblePosts = accessResults
      .filter(item => item.allowed)
      .map(({ post }) => {
        const matchedTypes = post.matched_types
          ? post.matched_types.split(",")
          : [];

        return {
          id: Number(post.post_id),
          title: post.post_title,
          author: {
            id: Number(post.author_id),
            name: post.author_name,
            avatar: post.author_avatar,
            department: post.author_department,
            batch: post.author_batch
          },
          matchedTypes,
          createdAt: post.post_created_at,
          url: `/post/${post.post_id}`
        };
      });

    const allMatchedTypes = [
      ...new Set(
        accessiblePosts.flatMap(post => post.matchedTypes)
      )
    ];

    return res.json({
      success: true,
      isDuplicate: accessiblePosts.length > 0,
      duplicateCount: accessiblePosts.length,
      matchedTypes: allMatchedTypes,
      duplicatePosts: accessiblePosts
    });
  } catch (error) {
    next(error);
  }
});

export default router;
