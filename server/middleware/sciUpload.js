import multer from "multer";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { UPLOAD_DIR } from "./upload.js";

const allowedTypes = {
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ".ppt": ["application/vnd.ms-powerpoint"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ".xls": ["application/vnd.ms-excel"],
  ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ".txt": ["text/plain"],
  ".zip": ["application/zip", "application/x-zip-compressed"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".gif": ["image/gif"],
  ".webp": ["image/webp"],
  ".mp4": ["video/mp4"],
  ".webm": ["video/webm"]
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    cb(
      null,
      `sci-temp-${randomUUID()}${extname(file.originalname).toLowerCase()}`
    );
  }
});

export const sciImageUpload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 10,
    fields: 20
  },
  fileFilter: (_req, file, cb) => {
    const extension = extname(file.originalname).toLowerCase();
    const acceptedMimeTypes = allowedTypes[extension];

    if (!acceptedMimeTypes || !acceptedMimeTypes.includes(file.mimetype)) {
      const error = new Error(
        `Unsupported file type: ${file.originalname}`
      );
      error.status = 400;
      return cb(error);
    }

    cb(null, true);
  }
});
