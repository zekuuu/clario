interface StatusBadgeProps {
  children: string;
  tone?: "neutral" | "success" | "warning" | "danger";
}

const toneClass = {
  neutral: "bg-slate-100 text-slate-700",
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-700",
};

export function StatusBadge({ children, tone = "neutral" }: StatusBadgeProps) {
  return (
    <span className={`inline-flex shrink-0 whitespace-nowrap align-middle items-center rounded-full px-2 py-0.5 text-xs font-semibold leading-5 ${toneClass[tone]}`}>
      {children}
    </span>
  );
}
