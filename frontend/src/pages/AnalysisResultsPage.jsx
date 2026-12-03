import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Info, Lightbulb, Quote, ShieldAlert } from "lucide-react";
import { AlertBanner } from "../components/AlertBanner.jsx";
import { ScoreRing } from "../components/ScoreRing.jsx";
import { SkillBadgeList } from "../components/SkillBadgeList.jsx";
import { api } from "../services/api.js";

export function AnalysisResultsPage() {
  const { id } = useParams();
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .getAnalysis(id)
      .then((res) => {
        if (active) setAnalysis(res.analysis);
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load analysis results.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-600" role="status">
        Loading analysis report...
      </div>
    );
  }

  if (error || !analysis) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 space-y-4">
        <AlertBanner type="error" message={error || "Analysis not found."} />
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const recs = analysis.recommendations || {};

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            New Analysis
          </Link>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">
            {analysis.jobTitle}
            {analysis.company ? ` — ${analysis.company}` : ""}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Resume: <span className="font-medium text-slate-800">{analysis.resumeFileName}</span>
            {" · "}
            Analyzed {new Date(analysis.createdAt).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Top Score & Signal Breakdown */}
      <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm md:grid-cols-3 md:items-center">
        <div className="flex justify-center">
          <ScoreRing score={analysis.matchScore} band={analysis.matchBand} />
        </div>
        <div className="md:col-span-2 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Score summary</h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              {recs.strongestMatchesSummary}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
              <p className="text-xs text-slate-500">Matched Skills</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900">
                {analysis.matchedSkills?.length || 0}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
              <p className="text-xs text-slate-500">Skill Coverage</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900">
                {Math.round((analysis.skillCoverage || 0) * 100)}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
              <p className="text-xs text-slate-500">Semantic Similarity</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900">
                {(analysis.cosineSimilarity || 0).toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Skill Comparison */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Matched skills ({analysis.matchedSkills?.length || 0})
          </h2>
          <p className="mt-1 mb-4 text-xs text-slate-500">
            Skills identified in both your resume and the job description.
          </p>
          <SkillBadgeList
            items={analysis.matchedSkills}
            variant="matched"
            emptyMessage="No exact keyword skill overlaps were identified."
          />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Skills not identified in the resume ({analysis.skillsNotIdentified?.length || 0})
          </h2>
          <p className="mt-1 mb-4 text-xs text-slate-500">
            An absent keyword does not prove you lack the skill—only that it was not detected verbatim.
          </p>
          <SkillBadgeList
            items={analysis.skillsNotIdentified}
            variant="missing"
            emptyMessage="All extracted target skills were identified in your resume."
          />
        </div>
      </section>

      {/* Related Skills */}
      {analysis.relatedSkills?.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Semantically related skills</h2>
          <p className="mt-1 text-xs text-slate-500">
            Resume skills that appear closely related to requirements not matched verbatim.
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {analysis.relatedSkills.map((rel, idx) => (
              <li
                key={`${rel.required_skill}-${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
              >
                <span className="font-medium text-slate-900">{rel.required_skill}</span>
                <span className="text-slate-500"> ↔ </span>
                <span className="font-medium text-indigo-700">{rel.related_resume_skill}</span>
                <span className="ml-2 text-xs text-slate-500">
                  ({Math.round(rel.similarity * 100)}% similarity)
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Evidence Snippets */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Quote className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Supporting resume evidence</h2>
        </div>
        {analysis.evidence?.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {analysis.evidence.map((item, idx) => (
              <li key={`${item.requirement}-${idx}`} className="rounded-xl bg-slate-50 p-4 border border-slate-200">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                  Requirement: {item.requirement}
                </p>
                <p className="mt-1 text-sm text-slate-700">“{item.resume_evidence}”</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            No specific skill-matching sentence snippets were extracted from the resume text.
          </p>
        )}
      </section>

      {/* Recommendations */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Actionable recommendations</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            {analysis.llmStatus === "ok" ? "AI Explanation" : "Deterministic Evidence Summary"}
          </span>
        </div>

        {recs.keyGapsSummary && (
          <p className="text-sm text-slate-700 leading-relaxed">{recs.keyGapsSummary}</p>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Resume improvements</h3>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-700">
              {(recs.resumeImprovements || []).map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <BookOpen className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Learning suggestions
            </h3>
            {recs.learningSuggestions?.length ? (
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-700">
                {recs.learningSuggestions.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No missing-skill learning gaps flagged.</p>
            )}
          </div>
        </div>

        {recs.evidenceWarnings?.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Evidence warnings
            </p>
            <ul className="mt-1 list-disc pl-5 space-y-1">
              {recs.evidenceWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Model Disclosure */}
      <section className="rounded-2xl border border-slate-200 bg-slate-100 p-5 text-xs text-slate-700">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">
              Score explanation &amp; model limitations ({analysis.modelVersion})
            </p>
            <p className="mt-1 leading-relaxed">
              {analysis.limitationsNotice ||
                "This score is an estimated resume-job match produced from semantic similarity and skill overlap. It is advisory only and does not predict employer hiring decisions."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
