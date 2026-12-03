import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Cpu, FileText, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

const WORKFLOW_STEPS = [
  {
    title: "1. Upload Resume",
    description: "Upload a PDF or DOCX resume. Text and section structure are extracted safely.",
    Icon: FileText,
  },
  {
    title: "2. Provide Job Description",
    description: "Paste a target role description or reuse a saved job posting.",
    Icon: CheckCircle2,
  },
  {
    title: "3. ML Match & Skill Gap",
    description:
      "SentenceTransformer embeddings and an XGBoost model compute an estimated match score and skill coverage.",
    Icon: Cpu,
  },
  {
    title: "4. Grounded Advice",
    description:
      "Receive evidence-backed suggestions to improve clarity without fabricating experience.",
    Icon: Sparkles,
  },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <section className="rounded-3xl bg-white p-8 sm:p-12 shadow-sm border border-slate-200">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Advisory Resume Comparison Tool
          </span>
          <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-slate-900">
            Understand how your resume aligns with a specific job description
          </h1>
          <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed">
            Compare your resume against real role requirements, inspect matched and unidentified
            skills, trace supporting evidence snippets, and get practical tailoring advice.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Go to Dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Create free account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="workflow-heading">
        <h2 id="workflow-heading" className="text-xl font-bold text-slate-900">
          How the analysis works
        </h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map(({ title, description, Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-2xl border border-slate-200 bg-slate-100 p-6 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">Important scope &amp; limitations</p>
        <p className="mt-1">
          This platform provides an estimated resume–job match score and advisory feedback. It does
          not predict hiring outcomes, guarantee interviews, or replace human review.
        </p>
      </section>
    </div>
  );
}
