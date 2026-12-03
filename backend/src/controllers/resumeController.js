import { AppError } from "../utils/errors.js";
import { assertValidObjectId } from "../utils/validation.js";

function serializeResume(resumeDoc) {
  const sectionsObj =
    resumeDoc.sections instanceof Map
      ? Object.fromEntries(resumeDoc.sections.entries())
      : resumeDoc.sections || {};

  return {
    id: String(resumeDoc._id),
    originalFileName: resumeDoc.originalFileName,
    fileType: resumeDoc.fileType,
    fileSizeBytes: resumeDoc.fileSizeBytes,
    charCount: resumeDoc.charCount,
    extractedSkills: resumeDoc.extractedSkills || [],
    sections: sectionsObj,
    warnings: resumeDoc.warnings || [],
    createdAt: resumeDoc.createdAt,
    updatedAt: resumeDoc.updatedAt,
  };
}

export function createResumeController({ ResumeModel, mlService, storageService }) {
  return {
    async upload(req, res, next) {
      let savedKey = null;
      try {
        const parsed = await mlService.parseResume(
          req.file.buffer,
          req.file.originalname,
          req.file.mimetype
        );

        savedKey = await storageService.saveResume(
          req.user.id,
          parsed.file_type,
          req.file.buffer
        );

        const created = await ResumeModel.create({
          userId: req.user.id,
          originalFileName: req.file.originalname,
          fileType: parsed.file_type,
          fileSizeBytes: req.file.size,
          storageKey: savedKey,
          extractedText: parsed.extracted_text,
          charCount: parsed.char_count,
          extractedSkills: parsed.skills || [],
          sections: parsed.sections || {},
          warnings: parsed.warnings || [],
        });

        res.status(201).json({ resume: serializeResume(created) });
      } catch (err) {
        if (savedKey) {
          await storageService.deleteResume(savedKey).catch(() => {});
        }
        next(err);
      }
    },

    async replace(req, res, next) {
      let newKey = null;
      try {
        assertValidObjectId(req.params.id, "resume ID");
        const existing = await ResumeModel.findOne({ _id: req.params.id, userId: req.user.id });
        if (!existing) {
          throw new AppError("Resume not found.", 404, "RESUME_NOT_FOUND");
        }

        const parsed = await mlService.parseResume(
          req.file.buffer,
          req.file.originalname,
          req.file.mimetype
        );

        newKey = await storageService.saveResume(
          req.user.id,
          parsed.file_type,
          req.file.buffer
        );
        const oldKey = existing.storageKey;

        existing.originalFileName = req.file.originalname;
        existing.fileType = parsed.file_type;
        existing.fileSizeBytes = req.file.size;
        existing.storageKey = newKey;
        existing.extractedText = parsed.extracted_text;
        existing.charCount = parsed.char_count;
        existing.extractedSkills = parsed.skills || [];
        existing.sections = parsed.sections || {};
        existing.warnings = parsed.warnings || [];
        await existing.save();

        await storageService.deleteResume(oldKey).catch(() => {});

        res.status(200).json({ resume: serializeResume(existing) });
      } catch (err) {
        if (newKey) {
          await storageService.deleteResume(newKey).catch(() => {});
        }
        next(err);
      }
    },

    async list(req, res, next) {
      try {
        const resumes = await ResumeModel.find({ userId: req.user.id }).sort({ createdAt: -1 });
        res.status(200).json({ resumes: resumes.map(serializeResume) });
      } catch (err) {
        next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertValidObjectId(req.params.id, "resume ID");
        const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.user.id });
        if (!resume) {
          throw new AppError("Resume not found.", 404, "RESUME_NOT_FOUND");
        }
        res.status(200).json({ resume: serializeResume(resume) });
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        assertValidObjectId(req.params.id, "resume ID");
        const resume = await ResumeModel.findOneAndDelete({
          _id: req.params.id,
          userId: req.user.id,
        });
        if (!resume) {
          throw new AppError("Resume not found.", 404, "RESUME_NOT_FOUND");
        }
        await storageService.deleteResume(resume.storageKey);
        res.status(200).json({ message: "Resume deleted." });
      } catch (err) {
        next(err);
      }
    },
  };
}
