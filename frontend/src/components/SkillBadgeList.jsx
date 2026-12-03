export function SkillBadgeList({ items, variant = "neutral", emptyMessage }) {
  const styles = {
    matched: "bg-emerald-50 text-emerald-800 border-emerald-200",
    missing: "bg-amber-50 text-amber-900 border-amber-200",
    neutral: "bg-slate-100 text-slate-800 border-slate-200",
  };

  if (!items || items.length === 0) {
    return <p className="text-sm text-slate-500">{emptyMessage}</p>;
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((skill) => (
        <li
          key={skill}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${styles[variant]}`}
        >
          {skill}
        </li>
      ))}
    </ul>
  );
}
