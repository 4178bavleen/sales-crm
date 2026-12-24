import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Award, Cake, MessageSquare, PartyPopper, Sparkles } from "lucide-react";
import Avatar from "./Avatar";
import { useSession } from "../../lib/useSession";
import { roleLabel } from "../../lib/users";
import { hasPermission } from "../auth/ProtectedRoute";
import type { CalendarCelebrationItem } from "../../types/calendar";

type CelebrationFilter = "ALL" | "BIRTHDAY" | "WORK_ANNIVERSARY";

interface CelebrationsCardProps {
  celebrations: CalendarCelebrationItem[];
  variant?: "dashboard" | "calendar";
  maxItems?: number;
  viewAllTo?: string;
  className?: string;
}

function formatDayMonth(dateStr: string): string {
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
  }).format(dt);
}

function formatCountdown(daysUntil: number): { label: string; className: string } {
  if (daysUntil === 0) {
    return {
      label: "Today 🎉",
      className: "bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-xs",
    };
  }
  if (daysUntil === 1) {
    return {
      label: "Tomorrow",
      className: "bg-amber-100 text-amber-800 border border-amber-200",
    };
  }
  return {
    label: `In ${daysUntil}d`,
    className: "bg-slate-100 text-slate-600 border border-slate-200/80",
  };
}

function formatAnniversaryLabel(years: number | null): string {
  if (!years || years < 1) return "Work Anniversary";
  return years === 1 ? "1st Work Anniversary" : `${years} Years Anniversary`;
}

export default function CelebrationsCard({
  celebrations,
  variant = "calendar",
  maxItems = 8,
  viewAllTo,
  className = "",
}: CelebrationsCardProps) {
  const session = useSession();
  const currentUserId = session?.user?.id;
  const canMessage = hasPermission("messages.view");
  const canViewEmployees = hasPermission("users.view");

  const [filter, setFilter] = useState<CelebrationFilter>("ALL");

  const birthdayCount = useMemo(
    () => celebrations.filter((c) => c.type === "BIRTHDAY").length,
    [celebrations]
  );
  const anniversaryCount = useMemo(
    () => celebrations.filter((c) => c.type === "WORK_ANNIVERSARY").length,
    [celebrations]
  );

  const filtered = useMemo(() => {
    const base =
      filter === "ALL"
        ? celebrations
        : celebrations.filter((c) => c.type === filter);
    return base.slice(0, maxItems);
  }, [celebrations, filter, maxItems]);

  const cardRadius = variant === "calendar" ? "rounded-2xl p-5" : "rounded-xl p-4";

  return (
    <div className={`border border-slate-200 bg-white shadow-xs ${cardRadius} ${className}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500/15 via-pink-500/10 to-amber-500/15 text-rose-600 ring-1 ring-rose-200/70">
            <PartyPopper size={16} />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-rose-600">
              <Sparkles size={11} />
              Team Celebrations
            </span>
            <h3 className="text-sm font-bold text-slate-900 truncate">
              Birthdays &amp; Work Anniversaries
            </h3>
          </div>
        </div>

        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="shrink-0 text-[11px] font-semibold text-[#1d61e7] hover:underline"
          >
            View Calendar
          </Link>
        )}
      </div>

      {/* Filter Pills */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: "ALL", label: "All", count: celebrations.length },
            { key: "BIRTHDAY", label: "Birthdays", count: birthdayCount },
            { key: "WORK_ANNIVERSARY", label: "Anniversaries", count: anniversaryCount },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  active ? "bg-white/20 text-white" : "bg-white text-slate-500"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Celebrations List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center">
          <p className="text-xs font-medium text-slate-500">
            No upcoming{" "}
            {filter === "BIRTHDAY"
              ? "birthdays"
              : filter === "WORK_ANNIVERSARY"
              ? "work anniversaries"
              : "birthdays or work anniversaries"}{" "}
            in the next 60 days.
          </p>
          {canViewEmployees && (
            <p className="mt-1 text-[11px] text-slate-400">
              Add employees&apos; Date of Birth or Joining Date in{" "}
              <Link to="/employees" className="font-semibold text-[#1d61e7] hover:underline">
                Employee Management
              </Link>
              .
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const isBirthday = item.type === "BIRTHDAY";
            const countdown = formatCountdown(item.daysUntil);
            const subtitle =
              item.designation ||
              item.department ||
              (item.roleName ? roleLabel(item.roleName) : "Team Member");

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 transition ${
                  item.daysUntil === 0
                    ? isBirthday
                      ? "border-rose-200 bg-gradient-to-r from-rose-50/80 to-pink-50/40"
                      : "border-amber-200 bg-gradient-to-r from-amber-50/80 to-yellow-50/40"
                    : "border-slate-100 bg-slate-50/60 hover:border-slate-200 hover:bg-white"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar
                      name={item.name}
                      seed={item.userId}
                      src={item.avatarPath}
                      size={34}
                      className={`ring-2 ${
                        isBirthday ? "ring-rose-200" : "ring-amber-200"
                      }`}
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white text-white ${
                        isBirthday ? "bg-rose-500" : "bg-amber-500"
                      }`}
                    >
                      {isBirthday ? <Cake size={9} /> : <Award size={9} />}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold leading-none ${countdown.className}`}
                      >
                        {countdown.label}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      <span
                        className={`font-semibold ${
                          isBirthday ? "text-rose-600" : "text-amber-700"
                        }`}
                      >
                        {isBirthday
                          ? "Birthday"
                          : formatAnniversaryLabel(item.yearsCompleted)}
                      </span>
                      {" • "}
                      <span>{subtitle}</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-lg border border-slate-200/80 bg-white px-2 py-1 font-mono text-[10px] font-bold text-slate-700">
                    {formatDayMonth(item.date)}
                  </span>

                  {canMessage && item.userId !== currentUserId && (
                    <Link
                      to="/messages"
                      title={`Send a wish to ${item.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-[#1d61e7] transition"
                    >
                      <MessageSquare size={12} />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
