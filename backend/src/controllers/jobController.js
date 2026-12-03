import { AppError } from "../utils/errors.js";
import { assertValidObjectId, createJobSchema, parseWithSchema } from "../utils/validation.js";

function serializeJob(jobDoc) {
  return {
    id: String(jobDoc._id),
    title: jobDoc.title,
    company: jobDoc.company || "",
    description: jobDoc.description,
    requiredSkills: jobDoc.requiredSkills || [],
    preferredSkills: jobDoc.preferredSkills || [],
    createdAt: jobDoc.createdAt,
    updatedAt: jobDoc.updatedAt,
  };
}

export function createJobController({ JobModel, mlService }) {
  return {
    async create(req, res, next) {
      try {
        const { title, company, description } = parseWithSchema(createJobSchema, req.body);

        let requiredSkills = [];
        let preferredSkills = [];
        try {
          const extracted = await mlService.extractJob(description);
          requiredSkills = extracted.required_skills || [];
          preferredSkills = extracted.preferred_skills || [];
        } catch {
          // Allow saving the job description even if ML extraction is temporarily unavailable.
        }

        const job = await JobModel.create({
          userId: req.user.id,
          title,
          company,
          description,
          requiredSkills,
          preferredSkills,
        });

        res.status(201).json({ job: serializeJob(job) });
      } catch (err) {
        next(err);
      }
    },

    async list(req, res, next) {
      try {
        const jobs = await JobModel.find({ userId: req.user.id }).sort({ createdAt: -1 });
        res.status(200).json({ jobs: jobs.map(serializeJob) });
      } catch (err) {
        next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertValidObjectId(req.params.id, "job ID");
        const job = await JobModel.findOne({ _id: req.params.id, userId: req.user.id });
        if (!job) {
          throw new AppError("Job description not found.", 404, "JOB_NOT_FOUND");
        }
        res.status(200).json({ job: serializeJob(job) });
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        assertValidObjectId(req.params.id, "job ID");
        const job = await JobModel.findOneAndDelete({
          _id: req.params.id,
          userId: req.user.id,
        });
        if (!job) {
          throw new AppError("Job description not found.", 404, "JOB_NOT_FOUND");
        }
        res.status(200).json({ message: "Job description deleted." });
      } catch (err) {
        next(err);
      }
    },
  };
}
