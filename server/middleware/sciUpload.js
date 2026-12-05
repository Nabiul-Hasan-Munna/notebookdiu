import multer from "multer";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { UPLOAD_DIR } from "./upload.js";

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, `sci-temp-${randomUUID()}${extname(file.originalname).toLowerCase()}`);
  }
});

export const sciImageUpload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 10
  },
  fileFilter: (_req, file, cb) => {
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mimetype)) {
      const error = new Error("Unsupported image format.");
      error.status = 400;
      return cb(error);
    }
    cb(null, true);
  }
});
