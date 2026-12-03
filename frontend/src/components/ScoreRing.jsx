export function ScoreRing({ score, band }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const bandColors = {
    High: { stroke: "stroke-emerald-600", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
    Medium: { stroke: "stroke-amber-500", badge: "bg-amber-50 text-amber-800 border-amber-200" },
    Low: { stroke: "stroke-rose-600", badge: "bg-rose-50 text-rose-800 border-rose-200" },
  };
  const palette = bandColors[band] || bandColors.Medium;

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-36 w-36">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            strokeWidth="12"
            className="stroke-slate-200"
          />
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${palette.stroke} transition-all duration-500`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold text-slate-900">{clamped.toFixed(1)}</span>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            / 100
          </span>
        </div>
      </div>
      <span className={`mt-2 rounded-full border px-3 py-0.5 text-xs font-semibold ${palette.badge}`}>
        {band} estimated match
      </span>
    </div>
  );
}
