import mongoose from "mongoose";
import { z } from "zod";
import { AppError } from "./errors.js";

export function assertValidObjectId(id, label = "ID") {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}.`, 400, "INVALID_ID");
  }
}

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(100),
  email: z.string().trim().email("Valid email is required.").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required.").toLowerCase(),
  password: z.string().min(1, "Password is required."),
});

export const createJobSchema = z.object({
  title: z.string().trim().min(2, "Job title is required.").max(160),
  company: z.string().trim().max(160).optional().default(""),
  description: z
    .string()
    .trim()
    .min(30, "Job description must contain at least 30 characters.")
    .max(50000),
});

export const createAnalysisSchema = z
  .object({
    resumeId: z.string().trim().min(1, "resumeId is required."),
    jobId: z.string().trim().optional(),
    jobTitle: z.string().trim().max(160).optional(),
    company: z.string().trim().max(160).optional(),
    jobDescription: z.string().trim().max(50000).optional(),
  })
  .refine((data) => Boolean(data.jobId) || (data.jobDescription && data.jobDescription.length >= 30), {
    message: "Provide either a saved jobId or a jobDescription of at least 30 characters.",
  });

export function parseWithSchema(schema, payload) {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new AppError(
      firstIssue?.message || "Invalid request payload.",
      400,
      "VALIDATION_ERROR",
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    );
  }
  return result.data;
}
