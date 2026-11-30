import multer from "multer";
import { mkdirSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROFILE_UPLOAD_DIR = join(__dirname, "../uploads/profiles");

const allowedTypes = {
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = file.fieldname === "avatar" ? "avatars" : "covers";
    const uploadPath = join(PROFILE_UPLOAD_DIR, folder);

    mkdirSync(uploadPath, { recursive: true });

    cb(null, uploadPath);
  },

  filename: (req, file, cb) => {
    const extension = extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${extension}`);
  },
});

function fileFilter(req, file, cb) {
  const extension = extname(file.originalname).toLowerCase();
  const acceptedMimeTypes = allowedTypes[extension];

  if (
    !["avatar", "cover"].includes(file.fieldname) ||
    !acceptedMimeTypes ||
    !acceptedMimeTypes.includes(file.mimetype)
  ) {
    const error = new Error("Only JPG, JPEG, PNG and WebP images are allowed.");
    error.status = 400;
    return cb(error);
  }

  cb(null, true);
}

export const profileUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 2,
    fields: 10,
  },
}).fields([
  { name: "avatar", maxCount: 1 },
  { name: "cover", maxCount: 1 },
]);
