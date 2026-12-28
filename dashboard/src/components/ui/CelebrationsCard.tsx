import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Cake,
  MessageSquare,
  PartyPopper,
  Send,
  Sparkles,
  Wand2,
} from "lucide-react";
import Avatar from "./Avatar";
import CelebrationWishModal from "./CelebrationWishModal";
import { useSession } from "../../lib/useSession";
import { roleLabel } from "../../lib/users";
import { hasPermission } from "../auth/ProtectedRoute";
import {
  formatAnniversaryMilestone,
  formatCelebrationDate,
  getCelebrationCountdown,
} from "../../lib/calendar";
import type { CalendarCelebrationItem } from "../../types/calendar";

type CelebrationFilter = "ALL" | "BIRTHDAY" | "WORK_ANNIVERSARY";

interface CelebrationsCardProps {
  celebrations: CalendarCelebrationItem[];
  variant?: "dashboard" | "calendar";
  layout?: "vertical" | "horizontal";
  maxItems?: number;
  viewAllTo?: string;
  onSelectCelebration?: (item: CalendarCelebrationItem) => void;
  onGenerateCard?: (item?: CalendarCelebrationItem) => void;
  onBrowseAll?: () => void;
  totalYearCount?: number;
  className?: string;
}

export default function CelebrationsCard({
  celebrations,
  variant = "calendar",
  layout = "vertical",
  maxItems = 8,
  viewAllTo,
  onSelectCelebration,
  onGenerateCard,
  onBrowseAll,
  totalYearCount,
  className = "",
}: CelebrationsCardProps) {
  const session = useSession();
  const currentUserId = session?.user?.id;
  const canSendMessage = hasPermission("messages.send");
  const canViewMessages = hasPermission("messages.view");
  const canViewEmployees = hasPermission("users.view");

  const [filter, setFilter] = useState<CelebrationFilter>("ALL");
  const [internalSelected, setInternalSelected] =
    useState<CalendarCelebrationItem | null>(null);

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

  const todayItems = useMemo(
    () => filtered.filter((c) => c.daysUntil === 0),
    [filtered]
  );
  const upcomingItems = useMemo(
    () => filtered.filter((c) => c.daysUntil !== 0),
    [filtered]
  );

  const handleOpenItem = (item: CalendarCelebrationItem) => {
    if (onSelectCelebration) {
      onSelectCelebration(item);
    } else {
      setInternalSelected(item);
    }
  };

  const cardRadius = variant === "calendar" ? "rounded-2xl" : "rounded-xl";
  const bodyPad = variant === "calendar" ? "p-4 sm:p-5" : "p-4";
  const isHorizontal = layout === "horizontal";

  const filterTabs = (
    <div className="flex flex-wrap items-center gap-1.5">
      {(
        [
          {
            key: "ALL",
            label: "All",
            count: celebrations.length,
            icon: null,
          },
          {
            key: "BIRTHDAY",
            label: "Birthdays",
            count: birthdayCount,
            icon: <Cake size={11} />,
          },
          {
            key: "WORK_ANNIVERSARY",
            label: "Anniversaries",
            count: anniversaryCount,
            icon: <Award size={11} />,
          },
        ] as const
      ).map((tab) => {
        const active = filter === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              active
                ? "bg-slate-900 text-white shadow-2xs"
                : "bg-white/90 text-slate-600 border border-slate-200/80 hover:bg-slate-100"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );

  const browseAction = onBrowseAll ? (
    <button
      type="button"
      onClick={onBrowseAll}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-600 border border-blue-100 hover:bg-blue-50 transition cursor-pointer"
    >
      <span>
        {typeof totalYearCount === "number" && totalYearCount > 0
          ? `View All (${totalYearCount})`
          : "Browse All"}
      </span>
      <ArrowRight size={11} />
    </button>
  ) : viewAllTo ? (
    <Link
      to={viewAllTo}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1d61e7] border border-blue-100 hover:bg-blue-50 transition"
    >
      <span>View Calendar</span>
      <ArrowRight size={11} />
    </Link>
  ) : null;

  const horizontalGridCols =
    filtered.length <= 1
      ? "grid-cols-1"
      : filtered.length === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";

  return (
    <>
      <div
        className={`overflow-hidden border ${
          isHorizontal
            ? "border-rose-200 ring-1 ring-rose-100/70 bg-gradient-to-br from-rose-50/45 via-white to-amber-50/45 shadow-sm"
            : "border-slate-200/90 bg-white shadow-xs"
        } ${cardRadius} ${className}`}
      >
        {/* Header */}
        <div
          className={
            isHorizontal
              ? "flex flex-col gap-2.5 border-b border-rose-100/80 bg-gradient-to-r from-rose-50/90 via-white to-amber-50/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              : "border-b border-slate-100 bg-gradient-to-r from-rose-50/80 via-white to-amber-50/80 px-4 py-3.5 sm:px-5"
          }
        >
          {isHorizontal ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-xs">
                  <PartyPopper size={15} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Upcoming Celebrations &amp; Wishes
                  </h3>
                  <p className="text-[11px] text-slate-600 truncate">
                    Birthdays &amp; anniversaries (next 60 days)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {filterTabs}
                {browseAction}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-xs">
                    <PartyPopper size={17} />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-600">
                      <Sparkles size={10} />
                      Team Celebrations
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      Birthdays &amp; Anniversaries
                    </h3>
                  </div>
                </div>
                {browseAction}
              </div>
              <div className="mt-3">{filterTabs}</div>
            </>
          )}
        </div>

        {/* Body */}
        <div className={isHorizontal ? "p-3.5 sm:px-5 sm:py-3.5" : bodyPad}>
          {filtered.length === 0 ? (
            <div
              className={
                isHorizontal
                  ? "flex flex-col sm:flex-row items-center justify-between gap-2 rounded-xl bg-slate-50/70 px-4 py-2.5 text-center sm:text-left"
                  : "rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center"
              }
            >
              <div
                className={
                  isHorizontal ? "flex items-center gap-2.5" : "space-y-1.5"
                }
              >
                {!isHorizontal && (
                  <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-400">
                    <Cake size={18} />
                  </div>
                )}
                <p className="text-xs font-medium text-slate-500">
                  No upcoming{" "}
                  {filter === "BIRTHDAY"
                    ? "birthdays"
                    : filter === "WORK_ANNIVERSARY"
                    ? "work anniversaries"
                    : "birthdays or work anniversaries"}{" "}
                  in the next 60 days.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {onBrowseAll &&
                  typeof totalYearCount === "number" &&
                  totalYearCount > 0 && (
                    <button
                      type="button"
                      onClick={onBrowseAll}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      View all {totalYearCount} this year
                      <ArrowRight size={12} />
                    </button>
                  )}
                {canViewEmployees && (
                  <Link
                    to="/employees"
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    Manage employee dates
                  </Link>
                )}
              </div>
            </div>
          ) : isHorizontal ? (
            <div className={`grid gap-3 ${horizontalGridCols}`}>
              {filtered.map((item) => {
                const isBirthday = item.type === "BIRTHDAY";
                const countdown = getCelebrationCountdown(item.daysUntil);
                const isSelf = item.userId === currentUserId;
                const subtitle =
                  item.designation ||
                  item.department ||
                  (item.roleName ? roleLabel(item.roleName) : "Team Member");

                return (
                  <div
                    key={item.id}
                    onClick={() => handleOpenItem(item)}
                    className={`group flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition cursor-pointer ${
                      countdown.isToday
                        ? isBirthday
                          ? "border-rose-400 ring-2 ring-rose-200/80 bg-gradient-to-br from-rose-50 via-pink-50/70 to-white shadow-sm hover:border-rose-500"
                          : "border-amber-400 ring-2 ring-amber-200/80 bg-gradient-to-br from-amber-50 via-yellow-50/70 to-white shadow-sm hover:border-amber-500"
                        : isBirthday
                          ? "border-rose-200/90 bg-gradient-to-br from-rose-50/85 via-white to-pink-50/45 shadow-2xs hover:border-rose-300 hover:shadow-sm"
                          : "border-amber-200/90 bg-gradient-to-br from-amber-50/85 via-white to-yellow-50/45 shadow-2xs hover:border-amber-300 hover:shadow-sm"
                    }`}
                  >
                    {/* Top: Avatar + Name + Role */}
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={item.name}
                        seed={item.userId}
                        src={item.avatarPath}
                        size={42}
                        className={`shrink-0 ring-2 ring-white shadow-2xs ${
                          isBirthday ? "bg-rose-50" : "bg-amber-50"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-slate-900 truncate group-hover:text-blue-700 transition">
                            {item.name}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${countdown.badgeClass}`}
                          >
                            {countdown.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-slate-500">
                          {subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Bottom: Milestone + Date | Wish Action */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100/90 pt-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          isBirthday
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {isBirthday ? <Cake size={12} /> : <Award size={12} />}
                        <span>
                          {isBirthday
                            ? "Birthday"
                            : formatAnniversaryMilestone(item.yearsCompleted)}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span>{formatCelebrationDate(item.date)}</span>
                      </span>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {onGenerateCard && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onGenerateCard(item);
                            }}
                            title={`Generate wish card for ${item.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition cursor-pointer"
                          >
                            <Wand2 size={10} />
                            <span>Card</span>
                          </button>
                        )}

                        {!isSelf && (canSendMessage || canViewMessages) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenItem(item);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition cursor-pointer ${
                              isBirthday
                                ? "bg-rose-600 hover:bg-rose-700"
                                : "bg-amber-600 hover:bg-amber-700"
                            }`}
                          >
                            <Send size={10} />
                            <span>Wish</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Today Spotlight Section */}
              {todayItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-600">
                    <Sparkles size={11} />
                    <span>Celebrating Today</span>
                  </div>
                  {todayItems.map((item) => {
                    const isBirthday = item.type === "BIRTHDAY";
                    const isSelf = item.userId === currentUserId;
                    const subtitle =
                      item.designation ||
                      item.department ||
                      (item.roleName ? roleLabel(item.roleName) : "Team Member");

                    return (
                      <div
                        key={item.id}
                        onClick={() => handleOpenItem(item)}
                        className={`group flex items-center justify-between gap-2.5 rounded-2xl border p-3 transition cursor-pointer ${
                          isBirthday
                            ? "border-rose-200 bg-gradient-to-r from-rose-50 via-pink-50/60 to-white hover:border-rose-300 hover:shadow-xs"
                            : "border-amber-200 bg-gradient-to-r from-amber-50 via-yellow-50/60 to-white hover:border-amber-300 hover:shadow-xs"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <Avatar
                              name={item.name}
                              seed={item.userId}
                              src={item.avatarPath}
                              size={40}
                              className={`ring-2 ring-white shadow-xs ${
                                isBirthday ? "bg-rose-100" : "bg-amber-100"
                              }`}
                            />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-white text-white ${
                                isBirthday ? "bg-rose-500" : "bg-amber-500"
                              }`}
                            >
                              {isBirthday ? <Cake size={9} /> : <Award size={9} />}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {item.name}
                              </p>
                              <span className="rounded-full bg-gradient-to-r from-rose-500 to-amber-500 px-2 py-0.5 text-[9.5px] font-bold text-white shadow-2xs">
                                Today 🎉
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-600">
                              <span
                                className={`font-semibold ${
                                  isBirthday ? "text-rose-700" : "text-amber-800"
                                }`}
                              >
                                {isBirthday
                                  ? "Birthday"
                                  : formatAnniversaryMilestone(item.yearsCompleted)}
                              </span>
                              {" • "}
                              <span>{subtitle}</span>
                            </p>
                          </div>
                        </div>

                        {!isSelf && (canSendMessage || canViewMessages) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenItem(item);
                            }}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-2xs transition cursor-pointer ${
                              isBirthday
                                ? "bg-rose-600 hover:bg-rose-700"
                                : "bg-amber-600 hover:bg-amber-700"
                            }`}
                          >
                            <Send size={11} />
                            <span>Wish</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Upcoming List */}
              {upcomingItems.length > 0 && (
                <div className="space-y-2">
                  {todayItems.length > 0 && (
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 pt-0.5">
                      Coming Up Next
                    </div>
                  )}

                  {upcomingItems.map((item) => {
                    const isBirthday = item.type === "BIRTHDAY";
                    const countdown = getCelebrationCountdown(item.daysUntil);
                    const isSelf = item.userId === currentUserId;
                    const subtitle =
                      item.designation ||
                      item.department ||
                      (item.roleName ? roleLabel(item.roleName) : "Team Member");

                    return (
                      <div
                        key={item.id}
                        onClick={() => handleOpenItem(item)}
                        className="group flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 transition hover:border-slate-200 hover:bg-white hover:shadow-2xs cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <Avatar
                              name={item.name}
                              seed={item.userId}
                              src={item.avatarPath}
                              size={36}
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
                              <p className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-700 transition">
                                {item.name}
                              </p>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold leading-none ${countdown.badgeClass}`}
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
                                  : formatAnniversaryMilestone(item.yearsCompleted)}
                              </span>
                              {" • "}
                              <span>{subtitle}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-lg border border-slate-200/80 bg-white px-2 py-1 font-mono text-[10px] font-bold text-slate-700">
                            {formatCelebrationDate(item.date)}
                          </span>

                          {!isSelf && (canSendMessage || canViewMessages) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenItem(item);
                              }}
                              title={`Send a wish to ${item.name}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 transition cursor-pointer"
                            >
                              <MessageSquare size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {!onSelectCelebration && (
        <CelebrationWishModal
          celebration={internalSelected}
          onClose={() => setInternalSelected(null)}
        />
      )}
    </>
  );
}
