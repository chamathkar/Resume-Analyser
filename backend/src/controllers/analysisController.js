import { AppError } from "../utils/errors.js";
import { assertValidObjectId, createAnalysisSchema, parseWithSchema } from "../utils/validation.js";

function buildSafeResumeSummary(resumeDoc) {
  const sectionsObj =
    resumeDoc.sections instanceof Map
      ? Object.fromEntries(resumeDoc.sections.entries())
      : resumeDoc.sections || {};

  if (sectionsObj.summary) {
    return String(sectionsObj.summary).slice(0, 450);
  }
  const skills = (resumeDoc.extractedSkills || []).slice(0, 12);
  if (skills.length) {
    return `Resume identifies skills including ${skills.join(", ")}.`;
  }
  return "Resume text was extracted and evaluated against the target job description.";
}

function serializeAnalysis(doc) {
  return {
    id: String(doc._id),
    resumeId: String(doc.resumeId),
    jobId: String(doc.jobId),
    resumeFileName: doc.resumeFileName,
    jobTitle: doc.jobTitle,
    company: doc.company || "",
    matchScore: doc.matchScore,
    matchBand: doc.matchBand,
    scoreType: doc.scoreType,
    matchedSkills: doc.matchedSkills || [],
    skillsNotIdentified: doc.skillsNotIdentified || [],
    relatedSkills: doc.relatedSkills || [],
    evidence: doc.evidence || [],
    cosineSimilarity: doc.cosineSimilarity,
    skillCoverage: doc.skillCoverage,
    recommendations: doc.recommendations || {},
    llmStatus: doc.llmStatus,
    modelVersion: doc.modelVersion,
    limitationsNotice: doc.limitationsNotice,
    createdAt: doc.createdAt,
  };
}

export function createAnalysisController({
  AnalysisModel,
  ResumeModel,
  JobModel,
  mlService,
  llmService,
}) {
  return {
    async create(req, res, next) {
      try {
        const input = parseWithSchema(createAnalysisSchema, req.body);
        assertValidObjectId(input.resumeId, "resumeId");

        const resume = await ResumeModel.findOne({
          _id: input.resumeId,
          userId: req.user.id,
        }).select("+extractedText");

        if (!resume) {
          throw new AppError("Resume not found.", 404, "RESUME_NOT_FOUND");
        }

        let job = null;
        if (input.jobId) {
          assertValidObjectId(input.jobId, "jobId");
          job = await JobModel.findOne({ _id: input.jobId, userId: req.user.id });
          if (!job) {
            throw new AppError("Job description not found.", 404, "JOB_NOT_FOUND");
          }
        } else {
          let extractedJob = { job_title: null, required_skills: [], preferred_skills: [] };
          try {
            extractedJob = await mlService.extractJob(input.jobDescription);
          } catch {
            // Fall back to user-supplied title if extract-job fails; predict-match will check ML health.
          }
          job = await JobModel.create({
            userId: req.user.id,
            title: input.jobTitle || extractedJob.job_title || "Target Role",
            company: input.company || "",
            description: input.jobDescription,
            requiredSkills: extractedJob.required_skills || [],
            preferredSkills: extractedJob.preferred_skills || [],
          });
        }

        const mlResult = await mlService.predictMatch({
          resumeText: resume.extractedText,
          jobText: job.description,
          resumeSkills: resume.extractedSkills?.length ? resume.extractedSkills : null,
          requiredSkills: job.requiredSkills?.length ? job.requiredSkills : null,
        });

        const llmInput = {
          resume_summary: buildSafeResumeSummary(resume),
          job_title: job.title,
          required_skills:
            job.requiredSkills?.length
              ? job.requiredSkills
              : [...(mlResult.matched_skills || []), ...(mlResult.skills_not_identified || [])],
          matched_skills: mlResult.matched_skills || [],
          skills_not_identified: mlResult.skills_not_identified || [],
          related_skills: mlResult.related_skills || [],
          match_score: mlResult.match_score,
          match_band: mlResult.match_band,
          evidence: (mlResult.evidence || []).map((e) => e.resume_evidence),
        };

        const { recommendations, llmStatus } = await llmService.generateRecommendations(llmInput);

        const created = await AnalysisModel.create({
          userId: req.user.id,
          resumeId: resume._id,
          jobId: job._id,
          resumeFileName: resume.originalFileName,
          jobTitle: job.title,
          company: job.company || "",
          matchScore: mlResult.match_score,
          matchBand: mlResult.match_band,
          scoreType: mlResult.score_type || "estimated_resume_job_match",
          matchedSkills: mlResult.matched_skills || [],
          skillsNotIdentified: mlResult.skills_not_identified || [],
          relatedSkills: mlResult.related_skills || [],
          evidence: mlResult.evidence || [],
          cosineSimilarity: mlResult.cosine_similarity ?? 0,
          skillCoverage: mlResult.skill_coverage ?? 0,
          recommendations,
          llmStatus,
          modelVersion: mlResult.model_version,
          limitationsNotice: mlResult.limitations_notice || "",
        });

        res.status(201).json({ analysis: serializeAnalysis(created) });
      } catch (err) {
        next(err);
      }
    },

    async list(req, res, next) {
      try {
        const analyses = await AnalysisModel.find({ userId: req.user.id }).sort({ createdAt: -1 });
        res.status(200).json({ analyses: analyses.map(serializeAnalysis) });
      } catch (err) {
        next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertValidObjectId(req.params.id, "analysis ID");
        const analysis = await AnalysisModel.findOne({
          _id: req.params.id,
          userId: req.user.id,
        });
        if (!analysis) {
          throw new AppError("Analysis not found.", 404, "ANALYSIS_NOT_FOUND");
        }
        res.status(200).json({ analysis: serializeAnalysis(analysis) });
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        assertValidObjectId(req.params.id, "analysis ID");
        const analysis = await AnalysisModel.findOneAndDelete({
          _id: req.params.id,
          userId: req.user.id,
        });
        if (!analysis) {
          throw new AppError("Analysis not found.", 404, "ANALYSIS_NOT_FOUND");
        }
        res.status(200).json({ message: "Analysis deleted." });
      } catch (err) {
        next(err);
      }
    },
  };
}
