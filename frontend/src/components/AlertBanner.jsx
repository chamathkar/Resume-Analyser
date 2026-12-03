import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export function AlertBanner({ type = "info", title, message }) {
  const variants = {
    error: {
      container: "border-rose-200 bg-rose-50 text-rose-900",
      Icon: AlertCircle,
    },
    success: {
      container: "border-emerald-200 bg-emerald-50 text-emerald-900",
      Icon: CheckCircle2,
    },
    warning: {
      container: "border-amber-200 bg-amber-50 text-amber-900",
      Icon: AlertCircle,
    },
    info: {
      container: "border-indigo-200 bg-indigo-50 text-indigo-900",
      Icon: Info,
    },
  };

  const { container, Icon } = variants[type] || variants.info;

  return (
    <div role={type === "error" ? "alert" : "status"} className={`rounded-xl border p-4 ${container}`}>
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="text-sm">
          {title && <p className="font-semibold">{title}</p>}
          <p className={title ? "mt-0.5" : ""}>{message}</p>
        </div>
      </div>
    </div>
  );
}
