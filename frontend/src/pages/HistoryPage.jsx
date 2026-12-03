import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Search, Trash2 } from "lucide-react";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { api } from "../services/api.js";

export function HistoryPage() {
  const [analyses, setAnalyses] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .listAnalyses()
      .then((res) => {
        if (active) setAnalyses(res.analyses || []);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load analysis history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return analyses;
    return analyses.filter(
      (a) =>
        a.jobTitle.toLowerCase().includes(q) ||
        (a.company || "").toLowerCase().includes(q) ||
        a.resumeFileName.toLowerCase().includes(q)
    );
  }, [analyses, query]);

  async function handleDelete(id) {
    setError("");
    setBusyId(id);
    try {
      await api.deleteAnalysis(id);
      setAnalyses((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message || "Failed to delete analysis.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Analysis History</h1>
          <p className="mt-1 text-sm text-slate-600">
            Reopen and compare previous resume–job match evaluations.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="history-search" className="sr-only">
            Filter analyses by role, company, or resume
          </label>
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by role, company, resume..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <p className="text-sm text-slate-600">Loading history...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          {analyses.length === 0
            ? "No saved analyses yet. Run an analysis from the Dashboard."
            : "No analyses match your filter."}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-slate-900">
                    {item.jobTitle}
                    {item.company ? ` — ${item.company}` : ""}
                  </h2>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    {Number(item.matchScore).toFixed(1)} / 100 ({item.matchBand})
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Resume: {item.resumeFileName} · Matched {item.matchedSkills?.length || 0} skills ·{" "}
                  {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={`/analyses/${item.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Open
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
