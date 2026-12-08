
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "../../..");

dotenv.config({
  path: path.join(BACKEND_ROOT, ".env"),
});

export function loadConfig(overrides = {}) {
  console.log("ENV CHECK:", {
    envFile: path.join(BACKEND_ROOT, ".env"),
    mongodbUriLoaded: Boolean(process.env.MONGODB_URI),
  });

  const maxUploadMb = Number(
    overrides.maxUploadMb ?? process.env.MAX_UPLOAD_MB ?? 5
  );

  return {
    port: Number(overrides.port ?? process.env.PORT ?? 5000),
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? "development",
    mongodbUri: overrides.mongodbUri ?? process.env.MONGODB_URI ?? "",
    jwtSecret: overrides.jwtSecret ?? process.env.JWT_SECRET ?? "dev-insecure-jwt-secret-change-me",
    jwtExpiresIn: overrides.jwtExpiresIn ?? process.env.JWT_EXPIRES_IN ?? "7d",
    frontendUrl: overrides.frontendUrl ?? process.env.FRONTEND_URL ?? "http://localhost:5173",
    pythonMlServiceUrl: (
      overrides.pythonMlServiceUrl ??
      process.env.PYTHON_ML_SERVICE_URL ??
      "http://localhost:8000"
    ).replace(/\/+$/, ""),
    mlServiceApiKey: overrides.mlServiceApiKey ?? process.env.ML_SERVICE_API_KEY ?? "",
    mlRequestTimeoutMs: Number(overrides.mlRequestTimeoutMs ?? process.env.ML_REQUEST_TIMEOUT_MS ?? 25000),
    llmProvider: (overrides.llmProvider ?? process.env.LLM_PROVIDER ?? "gemini").toLowerCase(),
    llmModel: overrides.llmModel ?? process.env.LLM_MODEL ?? "gemini-3.5-flash-lite",
    llmApiKey: overrides.llmApiKey ?? process.env.LLM_API_KEY ?? "",
    llmTimeoutMs: Number(overrides.llmTimeoutMs ?? process.env.LLM_TIMEOUT_MS ?? 20000),
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    privateStorageDir: path.resolve(
      BACKEND_ROOT,
      overrides.privateStorageDir ?? process.env.PRIVATE_STORAGE_DIR ?? "./private_uploads"
    ),
  };
}
