import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    company: { type: String, default: "", trim: true, maxlength: 160 },
    description: { type: String, required: true },
    requiredSkills: { type: [String], default: [] },
    preferredSkills: { type: [String], default: [] },
  },
  { timestamps: true }
);

jobSchema.index({ userId: 1, createdAt: -1 });

export const Job = mongoose.models.Job || mongoose.model("Job", jobSchema);
