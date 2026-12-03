import cors from "cors";
import express from "express";
import helmet from "helmet";

import { loadConfig } from "./config/env.js";
import { createAnalysisController } from "./controllers/analysisController.js";
import { createAuthController } from "./controllers/authController.js";
import { createJobController } from "./controllers/jobController.js";
import { createResumeController } from "./controllers/resumeController.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { createErrorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createRateLimiters } from "./middleware/rateLimiter.js";
import { createUploadMiddleware } from "./middleware/upload.js";
import { Analysis } from "./models/Analysis.js";
import { Job } from "./models/Job.js";
import { Resume } from "./models/Resume.js";
import { User } from "./models/User.js";
import { createAnalysisRoutes } from "./routes/analysisRoutes.js";
import { createAuthRoutes } from "./routes/authRoutes.js";
import { createJobRoutes } from "./routes/jobRoutes.js";
import { createResumeRoutes } from "./routes/resumeRoutes.js";
import { createLlmService } from "./services/llmService.js";
import { createMlService } from "./services/mlService.js";
import { createLocalStorageService } from "./services/storageService.js";

export function createApp(deps = {}) {
  const config = deps.config ?? loadConfig();
  const models = {
    UserModel: deps.models?.UserModel ?? User,
    ResumeModel: deps.models?.ResumeModel ?? Resume,
    JobModel: deps.models?.JobModel ?? Job,
    AnalysisModel: deps.models?.AnalysisModel ?? Analysis,
  };

  const mlService = deps.mlService ?? createMlService(config);
  const llmService = deps.llmService ?? createLlmService(config);
  const storageService =
    deps.storageService ?? createLocalStorageService(config.privateStorageDir);

  const requireAuth = createAuthMiddleware(config);
  const handleResumeUpload = createUploadMiddleware(config);
  const { authLimiter, apiLimiter } = createRateLimiters(config);

  const authController = createAuthController({
    UserModel: models.UserModel,
    config,
  });
  const resumeController = createResumeController({
    ResumeModel: models.ResumeModel,
    mlService,
    storageService,
  });
  const jobController = createJobController({
    JobModel: models.JobModel,
    mlService,
  });
  const analysisController = createAnalysisController({
    AnalysisModel: models.AnalysisModel,
    ResumeModel: models.ResumeModel,
    JobModel: models.JobModel,
    mlService,
    llmService,
  });

  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", service: "resume-intelligence-backend" });
  });

  app.use("/api", apiLimiter);
  app.use("/api/auth", createAuthRoutes({ authController, requireAuth, authLimiter }));
  app.use(
    "/api/resumes",
    createResumeRoutes({ resumeController, requireAuth, handleResumeUpload })
  );
  app.use("/api/jobs", createJobRoutes({ jobController, requireAuth }));
  app.use("/api/analyses", createAnalysisRoutes({ analysisController, requireAuth }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
