const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

const TOKEN_KEY = "resume_intel_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError("Unable to reach the backend server. Please check your connection.", 0, "NETWORK_ERROR");
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.error?.message || `Request failed with status ${response.status}.`;
    const code = data?.error?.code || "REQUEST_FAILED";
    if (response.status === 401 && token) {
      setStoredToken(null);
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    }
    throw new ApiError(message, response.status, code);
  }

  return data;
}

export const api = {
  register(payload) {
    return request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  login(payload) {
    return request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  me() {
    return request("/api/auth/me");
  },

  logout() {
    return request("/api/auth/logout", { method: "POST" });
  },

  listResumes() {
    return request("/api/resumes");
  },

  uploadResume(file) {
    const formData = new FormData();
    formData.append("resume", file);
    return request("/api/resumes", {
      method: "POST",
      body: formData,
    });
  },

  replaceResume(id, file) {
    const formData = new FormData();
    formData.append("resume", file);
    return request(`/api/resumes/${id}`, {
      method: "PUT",
      body: formData,
    });
  },

  deleteResume(id) {
    return request(`/api/resumes/${id}`, { method: "DELETE" });
  },

  listJobs() {
    return request("/api/jobs");
  },

  createJob(payload) {
    return request("/api/jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteJob(id) {
    return request(`/api/jobs/${id}`, { method: "DELETE" });
  },

  listAnalyses() {
    return request("/api/analyses");
  },

  getAnalysis(id) {
    return request(`/api/analyses/${id}`);
  },

  createAnalysis(payload) {
    return request("/api/analyses", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteAnalysis(id) {
    return request(`/api/analyses/${id}`, { method: "DELETE" });
  },
};
