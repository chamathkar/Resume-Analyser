import { AppError } from "../utils/errors.js";

export function createMlService(config) {
  const baseUrl = config.pythonMlServiceUrl;
  const timeoutMs = config.mlRequestTimeoutMs;
  const apiKey = config.mlServiceApiKey;

  function buildHeaders(extra = {}) {
    const headers = { ...extra };
    if (apiKey) {
      headers["X-Service-API-Key"] = apiKey;
    }
    return headers;
  }

  async function fetchWithTimeout(url, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new AppError("ML analysis service timed out.", 504, "ML_SERVICE_TIMEOUT");
      }
      throw new AppError(
        "ML analysis service is currently unavailable.",
        503,
        "ML_SERVICE_UNAVAILABLE"
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleMlResponse(response) {
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (!response.ok) {
      const detail = body?.detail || "ML service rejected the request.";
      if (response.status >= 400 && response.status < 500) {
        throw new AppError(detail, response.status, "ML_VALIDATION_ERROR");
      }
      throw new AppError(detail, 502, "ML_SERVICE_ERROR");
    }
    return body;
  }

  return {
    async health() {
      const res = await fetchWithTimeout(`${baseUrl}/health`, { method: "GET" });
      return handleMlResponse(res);
    },

    async parseResume(fileBuffer, originalFileName, mimeType) {
      const form = new FormData();
      const blob = new Blob([fileBuffer], {
        type: mimeType || "application/octet-stream",
      });
      form.append("file", blob, originalFileName || "resume");

      const res = await fetchWithTimeout(`${baseUrl}/parse-resume`, {
        method: "POST",
        headers: buildHeaders(),
        body: form,
      });
      return handleMlResponse(res);
    },

    async extractJob(jobText) {
      const res = await fetchWithTimeout(`${baseUrl}/extract-job`, {
        method: "POST",
        headers: buildHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ job_text: jobText }),
      });
      return handleMlResponse(res);
    },

    async predictMatch({ resumeText, jobText, resumeSkills, requiredSkills }) {
      const res = await fetchWithTimeout(`${baseUrl}/predict-match`, {
        method: "POST",
        headers: buildHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          resume_text: resumeText,
          job_text: jobText,
          resume_skills: resumeSkills ?? null,
          required_skills: requiredSkills ?? null,
        }),
      });
      return handleMlResponse(res);
    },
  };
}
