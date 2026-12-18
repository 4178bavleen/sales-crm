import { type ReactNode, type ElementType } from "react";

export type StatCardColor =
  | "blue"
  | "sky"
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "purple";

export interface StatCardProps {
  label: string;
  value: number | string;
  subtext?: ReactNode;
  icon?: ElementType | ReactNode;
  color?: StatCardColor;
  sparklineData?: number[];
  sparklineId?: string;
  isActive?: boolean;
  onClick?: () => void;
  className?: string;
  iconBgShape?: "circle" | "rounded";
}

const COLOR_CONFIG: Record<
  StatCardColor,
  {
    border: string;
    activeBorder: string;
    activeRing: string;
    activeBg: string;
    subtextColor: string;
  }
> = {
  blue: {
    border: "border-blue-500",
    activeBorder: "border-blue-600",
    activeRing: "ring-2 ring-blue-500/20",
    activeBg: "bg-blue-50/20",
    subtextColor: "text-[#1d61e7]",
  },
  sky: {
    border: "border-sky-500",
    activeBorder: "border-sky-600",
    activeRing: "ring-2 ring-sky-500/20",
    activeBg: "bg-sky-50/20",
    subtextColor: "text-sky-600",
  },
  amber: {
    border: "border-amber-500",
    activeBorder: "border-amber-600",
    activeRing: "ring-2 ring-amber-500/20",
    activeBg: "bg-amber-50/20",
    subtextColor: "text-amber-600",
  },
  rose: {
    border: "border-rose-500",
    activeBorder: "border-rose-600",
    activeRing: "ring-2 ring-rose-500/20",
    activeBg: "bg-rose-50/20",
    subtextColor: "text-rose-600",
  },
  emerald: {
    border: "border-emerald-500",
    activeBorder: "border-emerald-600",
    activeRing: "ring-2 ring-emerald-500/20",
    activeBg: "bg-emerald-50/20",
    subtextColor: "text-emerald-600",
  },
  indigo: {
    border: "border-indigo-500",
    activeBorder: "border-indigo-600",
    activeRing: "ring-2 ring-indigo-500/20",
    activeBg: "bg-indigo-50/20",
    subtextColor: "text-indigo-600",
  },
  purple: {
    border: "border-purple-500",
    activeBorder: "border-purple-600",
    activeRing: "ring-2 ring-purple-500/20",
    activeBg: "bg-purple-50/20",
    subtextColor: "text-purple-600",
  },
};

export default function StatCard({
  label,
  value,
  subtext,
  color = "blue",
  isActive,
  onClick,
  className = "",
}: StatCardProps) {
  const cfg = COLOR_CONFIG[color] || COLOR_CONFIG.blue;
  const isInteractive = Boolean(onClick);

  const borderClass = isInteractive
    ? isActive
      ? `${cfg.activeBorder} ${cfg.activeRing} ${cfg.activeBg}`
      : `${cfg.border} hover:border-slate-400 hover:shadow-xs`
    : `${cfg.border} hover:shadow-xs`;

  return (
    <div
      role={isInteractive ? "button" : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`group relative flex flex-col justify-center overflow-hidden rounded-xl border bg-white p-3.5 sm:p-4 shadow-2xs min-w-0 transition ${
        isInteractive ? "cursor-pointer" : ""
      } ${borderClass} ${className}`}
    >
      <div className="min-w-0 w-full">
        <p className="text-xs font-medium text-slate-700 truncate">{label}</p>
        <p className="text-2xl font-bold text-slate-900 leading-tight truncate">
          {value}
        </p>
        {subtext && (
          <div className={`mt-0.5 text-[11px] font-semibold ${cfg.subtextColor} truncate`}>
            {subtext}
          </div>
        )}
      </div>
    </div>
  );
}
