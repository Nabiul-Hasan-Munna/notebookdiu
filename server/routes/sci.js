
import { Router } from "express";
import { unlink } from "node:fs/promises";
import { findDuplicateFingerprints } from "../services/sci.service.js";
import {
  createFileFingerprint,
  createTextSimHash,
  createImagePerceptualHash,
} from "../services/fingerprint.service.js";
import { canAccessPost } from "../middleware/postAccess.js";
import { sciImageUpload } from "../middleware/sciUpload.js";

const router = Router();

router.post(
  "/check-duplicates",
  sciImageUpload.array("images", 10),
  async (req, res, next) => {
    const temporaryFiles = (req.files || []).map(file => file.path);

    try {
      const {
        fingerprints: rawFingerprints,
        excludePostId,
        title = "",
        content = ""
      } = req.body || {};

      let fingerprints;

      try {
        fingerprints = JSON.parse(rawFingerprints || "[]");
      } catch {
        return res.status(400).json({
          error: "Invalid fingerprints JSON."
        });
      }

      if (!Array.isArray(fingerprints) || fingerprints.length > 20) {
        return res.status(400).json({
          error: "Invalid fingerprints. Maximum 20 allowed."
        });
      }

      const valid = fingerprints.every((item) => {
        if (
          !item ||
          !["TEXT", "FILE"].includes(item.type) ||
          typeof item.hash !== "string" ||
          !/^[a-f0-9]{64}$/i.test(item.hash)
        ) {
          return false;
        }

        if (item.type === "FILE") {
          return (
            typeof item.originalName === "string" &&
            Number.isInteger(item.fileIndex) &&
            item.fileIndex >= 0
          );
        }

        return true;
      });

      if (!valid) {
        return res.status(400).json({
          error: "Invalid fingerprint format."
        });
      }

      if (
        typeof title !== "string" ||
        typeof content !== "string" ||
        title.length > 500 ||
        content.length > 50000
      ) {
        return res.status(400).json({
          error: "Invalid title or content."
        });
      }

      const excludedId =
        excludePostId == null || excludePostId === ""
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

      const fileFingerprints = fingerprints.filter(
        item => item.type === "FILE"
      );

      if (fileFingerprints.length !== temporaryFiles.length) {
        return res.status(400).json({
          error: "Attachment upload and fingerprint count mismatch.",
        });
      }

      const fingerprintsWithSimilarity = await Promise.all(
        fingerprints.map(async (item) => {
          if (item.type === "TEXT") {
            return {
              ...item,
              similarityHash: createTextSimHash(title, content),
            };
          }

          const file = req.files[item.fileIndex];

          if (!file || file.originalname !== item.originalName) {
            throw new Error("Uploaded attachment fingerprint mapping failed.");
          }

          // Verify that the browser fingerprint matches the uploaded file.
          const actualHash = await createFileFingerprint(file.path);

          if (actualHash.toLowerCase() !== item.hash.toLowerCase()) {
            throw new Error("Attachment fingerprint verification failed.");
          }

          const isImage = String(file.mimetype || "").startsWith("image/");

          return {
            ...item,
            similarityHash: isImage
              ? await createImagePerceptualHash(file.path)
              : null,
          };
        }),
      );

      const matches = await findDuplicateFingerprints(
        fingerprintsWithSimilarity,
        excludedId
      );

      const accessResults = await Promise.all(
        matches.map(async post => ({
          post,
          allowed: await canAccessPost(req.user, post.post_id)
        }))
      );

      const accessiblePosts = accessResults
        .filter(item => item.allowed)
        .map(({ post }) => {
          const matchedTypes = Array.isArray(post.matched_types)
            ? post.matched_types
            : post.matched_types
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
            similarity: post.similarity ?? 100,
            matchType: post.matchType ?? "EXACT",
            createdAt: post.post_created_at,
            url: `/post/${post.post_id}`
          };
        });

      const allMatchedTypes = [
        ...new Set(accessiblePosts.flatMap(post => post.matchedTypes))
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
    } finally {
      await Promise.all(
        temporaryFiles.map(file =>
          unlink(file).catch(error =>
            console.error("[SCI] Temporary file cleanup failed:", error.message)
          )
        )
      );
    }
  }
);

export default router;

