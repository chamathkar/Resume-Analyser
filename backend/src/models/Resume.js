import mongoose from "mongoose";

const resumeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    originalFileName: { type: String, required: true, trim: true },
    fileType: { type: String, enum: ["pdf", "docx"], required: true },
    fileSizeBytes: { type: Number, required: true },
    storageKey: { type: String, required: true },
    extractedText: { type: String, required: true, select: false },
    charCount: { type: Number, required: true },
    extractedSkills: { type: [String], default: [] },
    sections: { type: Map, of: String, default: {} },
    warnings: { type: [String], default: [] },
  },
  { timestamps: true }
);

resumeSchema.index({ userId: 1, createdAt: -1 });

export const Resume = mongoose.models.Resume || mongoose.model("Resume", resumeSchema);
