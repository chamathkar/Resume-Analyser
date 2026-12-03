import mongoose from "mongoose";

const relatedSkillSchema = new mongoose.Schema(
  {
    required_skill: { type: String, required: true },
    related_resume_skill: { type: String, required: true },
    similarity: { type: Number, required: true },
  },
  { _id: false }
);

const evidenceSchema = new mongoose.Schema(
  {
    requirement: { type: String, required: true },
    resume_evidence: { type: String, required: true },
  },
  { _id: false }
);

const recommendationsSchema = new mongoose.Schema(
  {
    strongestMatchesSummary: { type: String, default: "" },
    keyGapsSummary: { type: String, default: "" },
    resumeImprovements: { type: [String], default: [] },
    learningSuggestions: { type: [String], default: [] },
    evidenceWarnings: { type: [String], default: [] },
  },
  { _id: false }
);

const analysisSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    resumeId: { type: mongoose.Schema.Types.ObjectId, ref: "Resume", required: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true },
    resumeFileName: { type: String, required: true },
    jobTitle: { type: String, required: true },
    company: { type: String, default: "" },
    matchScore: { type: Number, required: true, min: 0, max: 100 },
    matchBand: { type: String, enum: ["Low", "Medium", "High"], required: true },
    scoreType: { type: String, default: "estimated_resume_job_match" },
    matchedSkills: { type: [String], default: [] },
    skillsNotIdentified: { type: [String], default: [] },
    relatedSkills: { type: [relatedSkillSchema], default: [] },
    evidence: { type: [evidenceSchema], default: [] },
    cosineSimilarity: { type: Number, default: 0 },
    skillCoverage: { type: Number, default: 0 },
    recommendations: { type: recommendationsSchema, default: () => ({}) },
    llmStatus: { type: String, enum: ["ok", "fallback"], default: "fallback" },
    modelVersion: { type: String, required: true },
    limitationsNotice: { type: String, default: "" },
  },
  { timestamps: true }
);

analysisSchema.index({ userId: 1, createdAt: -1 });

export const Analysis = mongoose.models.Analysis || mongoose.model("Analysis", analysisSchema);
