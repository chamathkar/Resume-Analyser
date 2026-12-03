import multer from "multer";
import { AppError } from "../utils/errors.js";

const ALLOWED_EXTENSIONS = new Set(["pdf", "docx"]);

export function hasValidDocumentMagic(buffer) {
  if (!buffer || buffer.length < 4) return false;
  const isPdf = buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const isZip =
    buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  return isPdf || isZip;
}

export function createUploadMiddleware(config) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.maxUploadBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const ext = file.originalname?.split(".").pop()?.toLowerCase() || "";
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return cb(
          new AppError(
            "Unsupported file format. Please upload a PDF or DOCX resume.",
            415,
            "UNSUPPORTED_FILE_TYPE"
          )
        );
      }
      return cb(null, true);
    },
  });

  return function handleResumeUpload(req, res, next) {
    upload.single("resume")(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          const maxMb = Math.round(config.maxUploadBytes / (1024 * 1024));
          return next(
            new AppError(`Resume exceeds maximum file size of ${maxMb} MB.`, 413, "FILE_TOO_LARGE")
          );
        }
        return next(err);
      }

      if (!req.file) {
        return next(new AppError("A PDF or DOCX resume file is required.", 400, "MISSING_FILE"));
      }
      if (!req.file.buffer || req.file.buffer.length === 0) {
        return next(new AppError("Uploaded file is empty.", 400, "EMPTY_FILE"));
      }
      if (!hasValidDocumentMagic(req.file.buffer)) {
        return next(
          new AppError(
            "File content does not match a valid PDF or DOCX header.",
            400,
            "INVALID_FILE_HEADER"
          )
        );
      }
      return next();
    });
  };
}
