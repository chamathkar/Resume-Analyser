import { useEffect, useState } from "react";
import { FileText, RefreshCw, Trash2, Upload } from "lucide-react";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { api } from "../services/api.js";

function formatBytes(bytes) {
  if (!bytes) return "0 KB";
  const kb = bytes / 1024;
  return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.round(kb)} KB`;
}

export function ResumesPage() {
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function fetchResumes() {
    try {
      const res = await api.listResumes();
      setResumes(res.resumes || []);
    } catch (err) {
      setError(err.message || "Failed to load resumes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchResumes();
  }, []);

  async function handleUploadNew(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    setUploading(true);
    try {
      const res = await api.uploadResume(file);
      setResumes((prev) => [res.resume, ...prev]);
      setNotice(`Uploaded "${res.resume.originalFileName}".`);
    } catch (err) {
      setError(err.message || "Resume upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleReplace(id, e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    setBusyId(id);
    try {
      const res = await api.replaceResume(id, file);
      setResumes((prev) => prev.map((item) => (item.id === id ? res.resume : item)));
      setNotice(`Replaced resume with "${res.resume.originalFileName}".`);
    } catch (err) {
      setError(err.message || "Failed to replace resume.");
    } finally {
      setBusyId("");
    }
  }

  async function handleDelete(id, fileName) {
    setError("");
    setNotice("");
    setBusyId(id);
    try {
      await api.deleteResume(id);
      setResumes((prev) => prev.filter((item) => item.id !== id));
      setNotice(`Deleted "${fileName}".`);
    } catch (err) {
      setError(err.message || "Failed to delete resume.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Resume Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload, replace, or remove your saved PDF and DOCX resumes.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>{uploading ? "Uploading..." : "Upload Resume"}</span>
          <input
            type="file"
            disabled={uploading}
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            onChange={handleUploadNew}
          />
        </label>
      </div>

      {error && <AlertBanner type="error" message={error} />}
      {notice && <AlertBanner type="success" message={notice} />}

      {loading ? (
        <p className="text-sm text-slate-600">Loading resumes...</p>
      ) : resumes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          You have not uploaded any resumes yet.
        </div>
      ) : (
        <ul className="space-y-4">
          {resumes.map((resume) => {
            const isBusy = busyId === resume.id;
            return (
              <li
                key={resume.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 rounded-xl bg-indigo-50 p-2.5 text-indigo-600 shrink-0">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-slate-900">
                      {resume.originalFileName}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {resume.fileType.toUpperCase()} · {formatBytes(resume.fileSizeBytes)} ·{" "}
                      {resume.extractedSkills?.length || 0} extracted skills · Uploaded{" "}
                      {new Date(resume.createdAt).toLocaleDateString()}
                    </p>
                    {resume.extractedSkills?.length > 0 && (
                      <p className="mt-2 truncate text-xs text-slate-600">
                        Skills: {resume.extractedSkills.slice(0, 8).join(", ")}
                        {resume.extractedSkills.length > 8 ? "…" : ""}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isBusy ? "Working..." : "Replace"}</span>
                    <input
                      type="file"
                      disabled={isBusy}
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="sr-only"
                      onChange={(e) => handleReplace(resume.id, e)}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(resume.id, resume.originalFileName)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
