import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, FileUp, Loader2, Sparkles } from "lucide-react";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { api } from "../services/api.js";

export function DashboardPage() {
  const navigate = useNavigate();

  const [resumes, setResumes] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [recentAnalyses, setRecentAnalyses] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  const [resumeMode, setResumeMode] = useState("upload");
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  const [jobMode, setJobMode] = useState("paste");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");

  const [progressStage, setProgressStage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.listResumes(), api.listJobs(), api.listAnalyses()])
      .then(([resData, jobData, analysisData]) => {
        if (!active) return;
        const rList = resData.resumes || [];
        const jList = jobData.jobs || [];
        setResumes(rList);
        setJobs(jList);
        setRecentAnalyses((analysisData.analyses || []).slice(0, 5));
        if (rList.length > 0) {
          setResumeMode("existing");
          setSelectedResumeId(rList[0].id);
        }
        if (jList.length > 0) {
          setSelectedJobId(jList[0].id);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load dashboard data.");
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRunAnalysis(e) {
    e.preventDefault();
    setError("");

    try {
      let resumeId = selectedResumeId;
      if (resumeMode === "upload") {
        if (!selectedFile) {
          setError("Please select a PDF or DOCX resume file to upload.");
          return;
        }
        setProgressStage("Uploading and extracting text from your resume...");
        const uploaded = await api.uploadResume(selectedFile);
        resumeId = uploaded.resume.id;
        setResumes((prev) => [uploaded.resume, ...prev]);
        setSelectedResumeId(resumeId);
        setResumeMode("existing");
      } else if (!resumeId) {
        setError("Please select an uploaded resume.");
        return;
      }

      if (jobMode === "paste") {
        if (jobDescription.trim().length < 30) {
          setError("Please paste a job description of at least 30 characters.");
          setProgressStage("");
          return;
        }
        setProgressStage("Running ML match scoring and generating recommendations...");
        const result = await api.createAnalysis({
          resumeId,
          jobTitle: jobTitle.trim() || undefined,
          company: company.trim() || undefined,
          jobDescription: jobDescription.trim(),
        });
        navigate(`/analyses/${result.analysis.id}`);
      } else {
        if (!selectedJobId) {
          setError("Please select a saved job description.");
          setProgressStage("");
          return;
        }
        setProgressStage("Running ML match scoring and generating recommendations...");
        const result = await api.createAnalysis({
          resumeId,
          jobId: selectedJobId,
        });
        navigate(`/analyses/${result.analysis.id}`);
      }
    } catch (err) {
      setError(err.message || "Analysis failed. Please try again.");
      setProgressStage("");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Analysis Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Pair a resume with a target job description to estimate alignment and inspect skill gaps.
        </p>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {progressStage && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm font-medium text-indigo-900"
        >
          <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
          <span>{progressStage}</span>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <form
          onSubmit={handleRunAnalysis}
          className="lg:col-span-2 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          {/* Step 1: Resume selection */}
          <fieldset className="space-y-3">
            <legend className="text-base font-semibold text-slate-900">
              1. Choose or upload a resume
            </legend>

            {resumes.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setResumeMode("existing")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    resumeMode === "existing"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Use saved resume ({resumes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setResumeMode("upload")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    resumeMode === "upload"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Upload new file
                </button>
              </div>
            )}

            {resumeMode === "existing" && resumes.length > 0 ? (
              <div>
                <label htmlFor="saved-resume-select" className="sr-only">
                  Select saved resume
                </label>
                <select
                  id="saved-resume-select"
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.originalFileName} ({r.fileType.toUpperCase()}, {r.extractedSkills?.length || 0} skills)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <label
                htmlFor="dashboard-resume-file"
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-indigo-400 hover:bg-indigo-50/40"
              >
                <FileUp className="h-7 w-7 text-indigo-600" aria-hidden="true" />
                <span className="mt-2 text-sm font-medium text-slate-900">
                  {selectedFile ? selectedFile.name : "Select PDF or DOCX resume (max 5 MB)"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Selectable-text PDF or Word DOCX
                </span>
                <input
                  id="dashboard-resume-file"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>
            )}
          </fieldset>

          {/* Step 2: Job description */}
          <fieldset className="space-y-3 border-t border-slate-200 pt-5">
            <legend className="text-base font-semibold text-slate-900">
              2. Provide target job description
            </legend>

            {jobs.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setJobMode("paste")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    jobMode === "paste"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Paste new job description
                </button>
                <button
                  type="button"
                  onClick={() => setJobMode("saved")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    jobMode === "saved"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Use saved job ({jobs.length})
                </button>
              </div>
            )}

            {jobMode === "saved" && jobs.length > 0 ? (
              <div>
                <label htmlFor="saved-job-select" className="sr-only">
                  Select saved job description
                </label>
                <select
                  id="saved-job-select"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                >
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title}
                      {j.company ? ` — ${j.company}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="job-title" className="block text-xs font-medium text-slate-700">
                      Role title (optional)
                    </label>
                    <input
                      id="job-title"
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="e.g. Junior Full Stack Developer"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="job-company" className="block text-xs font-medium text-slate-700">
                      Company (optional)
                    </label>
                    <input
                      id="job-company"
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="e.g. Acme Corp"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="job-description" className="block text-xs font-medium text-slate-700">
                    Job description text
                  </label>
                  <textarea
                    id="job-description"
                    rows={8}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste responsibilities, required skills, and preferred qualifications..."
                    className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900"
                  />
                </div>
              </div>
            )}
          </fieldset>

          <button
            type="submit"
            disabled={Boolean(progressStage)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {progressStage ? "Analyzing..." : "Analyze Resume Match"}
          </button>
        </form>

        {/* Recent analyses sidebar */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent analyses</h2>
            <Link to="/history" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              View all
            </Link>
          </div>

          {loadingData ? (
            <p className="mt-4 text-sm text-slate-500">Loading recent analyses...</p>
          ) : recentAnalyses.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No analyses yet. Upload a resume and paste a job description to start.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentAnalyses.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/analyses/${item.id}`}
                    className="group flex items-center justify-between gap-3 rounded-lg p-1 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 group-hover:text-indigo-700">
                        {item.jobTitle}
                      </p>
                      <p className="truncate text-xs text-slate-500">{item.resumeFileName}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                        {Number(item.matchScore).toFixed(1)}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
