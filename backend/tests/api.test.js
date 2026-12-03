import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import request from "supertest";

import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { AppError } from "../src/utils/errors.js";
import { createInMemoryModel } from "./helpers/inMemoryModels.js";

describe("Express backend API integration", () => {
  let tempStorageDir;
  let app;
  let mlBehavior;
  let models;

  before(async () => {
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), "resume-intel-test-"));
    models = {
      UserModel: createInMemoryModel(),
      ResumeModel: createInMemoryModel(),
      JobModel: createInMemoryModel(),
      AnalysisModel: createInMemoryModel(),
    };

    mlBehavior = { failPredict: false };

    const mlService = {
      async parseResume(_buf, originalFileName) {
        return {
          filename: originalFileName,
          file_type: originalFileName.endsWith(".docx") ? "docx" : "pdf",
          extracted_text: "Backend engineer experienced with Python, Node.js, Express, and SQL.",
          char_count: 68,
          page_count: 1,
          skills: ["python", "node.js", "express", "sql"],
          sections: {
            summary: "Backend engineer with 3 years of API experience.",
            skills: "Python, Node.js, Express, SQL",
          },
          warnings: [],
        };
      },
      async extractJob() {
        return {
          job_title: "Backend Developer",
          required_skills: ["python", "node.js", "docker"],
          preferred_skills: ["kubernetes"],
          experience_requirements: ["2+ years"],
          education_requirements: [],
          responsibilities: ["Build REST APIs"],
        };
      },
      async predictMatch() {
        if (mlBehavior.failPredict) {
          throw new AppError("ML analysis service timed out.", 504, "ML_SERVICE_TIMEOUT");
        }
        return {
          match_score: 74.5,
          match_band: "High",
          score_type: "estimated_resume_job_match",
          matched_skills: ["python", "node.js"],
          skills_not_identified: ["docker"],
          related_skills: [],
          evidence: [
            {
              requirement: "node.js",
              resume_evidence: "Backend engineer experienced with Python, Node.js, Express, and SQL.",
            },
          ],
          cosine_similarity: 0.78,
          skill_coverage: 0.67,
          model_version: "resume-match-v1",
          limitations_notice: "Estimated advisory match score.",
        };
      },
    };

    const config = loadConfig({
      nodeEnv: "test",
      jwtSecret: "test-jwt-secret-key-12345",
      privateStorageDir: tempStorageDir,
      llmApiKey: "",
    });

    app = createApp({ config, models, mlService });
  });

  after(async () => {
    await fs.rm(tempStorageDir, { recursive: true, force: true });
  });

  it("registers, logs in, isolates user data, handles uploads, and cleans up deletions", async () => {
    // 1. Register user A and user B
    const regA = await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@example.com",
      password: "Password123!",
    });
    assert.equal(regA.status, 201);
    assert.ok(regA.body.token);
    assert.equal(regA.body.user.passwordHash, undefined);

    const dupA = await request(app).post("/api/auth/register").send({
      name: "Alice Dup",
      email: "alice@example.com",
      password: "Password123!",
    });
    assert.equal(dupA.status, 409);

    const loginA = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
      password: "Password123!",
    });
    assert.equal(loginA.status, 200);
    const tokenA = loginA.body.token;

    const regB = await request(app).post("/api/auth/register").send({
      name: "Bob",
      email: "bob@example.com",
      password: "Password123!",
    });
    assert.equal(regB.status, 201);
    const tokenB = regB.body.token;

    // 2. Reject invalid uploads
    const spoofRes = await request(app)
      .post("/api/resumes")
      .set("Authorization", `Bearer ${tokenA}`)
      .attach("resume", Buffer.from("not a pdf"), "fake.pdf");
    assert.equal(spoofRes.status, 400);

    const txtRes = await request(app)
      .post("/api/resumes")
      .set("Authorization", `Bearer ${tokenA}`)
      .attach("resume", Buffer.from("plain text"), "notes.txt");
    assert.equal(txtRes.status, 415);

    // 3. Valid PDF upload for User A
    const uploadA = await request(app)
      .post("/api/resumes")
      .set("Authorization", `Bearer ${tokenA}`)
      .attach("resume", Buffer.from("%PDF-1.4\nSample PDF content"), "alice_resume.pdf");
    assert.equal(uploadA.status, 201);
    const resumeIdA = uploadA.body.resume.id;

    // Verify private file was written
    const storedResumeDoc = await models.ResumeModel.findById(resumeIdA);
    const storedFilePath = path.join(tempStorageDir, storedResumeDoc.storageKey);
    await fs.access(storedFilePath);

    // 4. User B cannot access or delete User A's resume
    const getB = await request(app)
      .get(`/api/resumes/${resumeIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(getB.status, 404);

    const delB = await request(app)
      .delete(`/api/resumes/${resumeIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(delB.status, 404);

    // 5. Create analysis for User A with pasted job description
    const analysisRes = await request(app)
      .post("/api/analyses")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        resumeId: resumeIdA,
        jobTitle: "Backend Developer",
        jobDescription: "Seeking a Backend Developer with Python, Node.js, and Docker skills.",
      });
    assert.equal(analysisRes.status, 201);
    assert.equal(analysisRes.body.analysis.matchScore, 74.5);
    assert.equal(analysisRes.body.analysis.llmStatus, "fallback");
    const analysisIdA = analysisRes.body.analysis.id;

    // User B cannot see User A's analysis
    const listB = await request(app)
      .get("/api/analyses")
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.analyses.length, 0);

    const getAnalysisB = await request(app)
      .get(`/api/analyses/${analysisIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(getAnalysisB.status, 404);

    // 6. ML timeout handling propagates clean 504
    mlBehavior.failPredict = true;
    const timeoutRes = await request(app)
      .post("/api/analyses")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        resumeId: resumeIdA,
        jobDescription: "Another Backend Developer role requiring Python and Docker.",
      });
    assert.equal(timeoutRes.status, 504);
    assert.equal(timeoutRes.body.error.code, "ML_SERVICE_TIMEOUT");
    mlBehavior.failPredict = false;

    // 7. Replace and delete resume cleans up private file
    const replaceA = await request(app)
      .put(`/api/resumes/${resumeIdA}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .attach("resume", Buffer.from("%PDF-1.4\nUpdated PDF content"), "alice_v2.pdf");
    assert.equal(replaceA.status, 200);
    assert.equal(replaceA.body.resume.originalFileName, "alice_v2.pdf");

    const updatedDoc = await models.ResumeModel.findById(resumeIdA);
    const updatedFilePath = path.join(tempStorageDir, updatedDoc.storageKey);
    await fs.access(updatedFilePath);
    await assert.rejects(() => fs.access(storedFilePath));

    const deleteA = await request(app)
      .delete(`/api/resumes/${resumeIdA}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(deleteA.status, 200);
    await assert.rejects(() => fs.access(updatedFilePath));
  });
});
