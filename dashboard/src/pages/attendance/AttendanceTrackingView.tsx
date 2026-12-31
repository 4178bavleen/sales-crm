import { Fragment, useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  RotateCw,
  Search,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import StatCard from "../../components/ui/StatCard";
import {
  ATTENDANCE_PUNCH_UPDATED_EVENT,
  SESSION_STATE_LABELS,
  SESSION_STATE_STYLES,
  WORK_MODE_LABELS,
  fetchAttendanceTracking,
  formatAttendanceTime,
  formatLogTimestamp,
  formatWorkingTime,
  todayInputValue,
} from "../../lib/attendance";
import type {
  AttendanceSessionState,
  AttendanceTrackingResponse,
  AttendanceWorkMode,
} from "../../types/attendance";

function formatDisplayIp(ip?: string | null): string | null {
  if (!ip) return null;
  const trimmed = ip.trim();
  if (!trimmed) return null;
  if (trimmed === "::1" || trimmed === "127.0.0.1") return "127.0.0.1 (Local)";
  return trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
}

function parseCoords(latVal?: string | number | null, lngVal?: string | number | null) {
  const lat = latVal != null ? Number(latVal) : null;
  const lng = lngVal != null ? Number(lngVal) : null;
  if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return null;
}

type AttendanceTrackingViewProps = {
  canViewAll?: boolean;
};

export default function AttendanceTrackingView({
  canViewAll = true,
}: AttendanceTrackingViewProps) {
  const [date, setDate] = useState(todayInputValue());
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [workMode, setWorkMode] = useState<AttendanceWorkMode | "">("");
  const [sessionState, setSessionState] = useState<AttendanceSessionState | "">("");

  const [data, setData] = useState<AttendanceTrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedUserIds, setExpandedUserIds] = useState<Record<number, boolean>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadTracking = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchAttendanceTracking({
          date,
          departmentId,
          search: search.trim() || undefined,
          workMode: workMode || undefined,
          sessionState: sessionState || undefined,
        });
        setData(res);
        setError(null);
        setNowMs(Date.now());
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load live tracking");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [date, departmentId, search, workMode, sessionState],
  );

  useEffect(() => {
    let cancelled = false;
    fetchAttendanceTracking({
      date,
      departmentId,
      search: search.trim() || undefined,
      workMode: workMode || undefined,
      sessionState: sessionState || undefined,
    })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
        setNowMs(Date.now());
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load live tracking");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const handleSync = () => {
      void loadTracking(true);
    };
    window.addEventListener(ATTENDANCE_PUNCH_UPDATED_EVENT, handleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(ATTENDANCE_PUNCH_UPDATED_EVENT, handleSync);
    };
  }, [date, departmentId, search, workMode, sessionState, loadTracking]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const summary = data?.summary;
  const items = data?.items ?? [];
  const departments = data?.departments ?? [];
  const hasFilters = Boolean(search.trim() || departmentId || workMode || sessionState);

  return (
    <div className="space-y-5">
      {/* 3 GLOBAL STAT CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Working Now"
          value={loading && !data ? "…" : summary?.workingNow ?? 0}
          subtext={
            <span>
              Office {summary?.byWorkMode.OFFICE ?? 0} • WFH {summary?.byWorkMode.WFH ?? 0}
            </span>
          }
          color="emerald"
          isActive={sessionState === "WORKING"}
          onClick={() => setSessionState((prev) => (prev === "WORKING" ? "" : "WORKING"))}
        />

        <StatCard
          label="Checked Out"
          value={loading && !data ? "…" : summary?.checkedOut ?? 0}
          subtext={<span>Completed check-out today</span>}
          color="blue"
          isActive={sessionState === "CHECKED_OUT"}
          onClick={() => setSessionState((prev) => (prev === "CHECKED_OUT" ? "" : "CHECKED_OUT"))}
        />

        <StatCard
          label="Not Checked In"
          value={loading && !data ? "…" : summary?.notCheckedIn ?? 0}
          subtext={<span>{summary?.totalEmployees ?? 0} active employees</span>}
          color="rose"
          isActive={sessionState === "NOT_CHECKED_IN"}
          onClick={() =>
            setSessionState((prev) => (prev === "NOT_CHECKED_IN" ? "" : "NOT_CHECKED_IN"))
          }
        />
      </div>

      {/* CLEAN TRACKING TABLE */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-[#1d61e7]"
              aria-label="Tracking date"
            />

            {canViewAll && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee..."
                  className="h-9 w-52 rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-[#1d61e7] focus:bg-white"
                />
              </div>
            )}

            {canViewAll && departments.length > 0 && (
              <select
                value={departmentId ?? ""}
                onChange={(e) =>
                  setDepartmentId(e.target.value ? Number(e.target.value) : undefined)
                }
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
                aria-label="Filter by department"
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as AttendanceWorkMode | "")}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
              aria-label="Filter by work mode"
            >
              <option value="">All Modes</option>
              <option value="OFFICE">Office</option>
              <option value="WFH">Work From Home</option>
              <option value="FIELD_VISIT">Field Visit</option>
            </select>

            <select
              value={sessionState}
              onChange={(e) => setSessionState(e.target.value as AttendanceSessionState | "")}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
              aria-label="Filter by session state"
            >
              <option value="">All States</option>
              <option value="WORKING">Working</option>
              <option value="ON_BREAK">On Break</option>
              <option value="CHECKED_OUT">Checked Out</option>
              <option value="NOT_CHECKED_IN">Not Checked In</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDepartmentId(undefined);
                  setWorkMode("");
                  setSessionState("");
                }}
                className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadTracking(true)}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RotateCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {error && (
          <div className="border-b border-rose-100 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#1d61e7]" />
            <span className="ml-2 text-xs">Loading live tracking...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-400">
            No employees match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Status &amp; Mode</th>
                  <th className="px-4 py-3">In / Out</th>
                  <th className="px-4 py-3">Worked</th>
                  <th className="px-4 py-3 text-right">Location &amp; Logs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const rec = item.attendance;
                  const logs = rec?.logs ?? [];
                  const isExpanded = Boolean(expandedUserIds[item.user.id]);

                  const liveWorkMins =
                    (rec?.workingMinutes ?? 0) +
                    (item.sessionState === "WORKING" && rec?.activeSessionAt
                      ? Math.max(
                          0,
                          Math.round(
                            (nowMs - new Date(rec.activeSessionAt).getTime()) / 60_000,
                          ),
                        )
                      : 0);

                  const inCoords = parseCoords(rec?.checkInLat, rec?.checkInLng);
                  const outCoords = parseCoords(rec?.checkOutLat, rec?.checkOutLng);
                  const inIp = formatDisplayIp(rec?.checkInIp);
                  const outIp = formatDisplayIp(rec?.checkOutIp);

                  return (
                    <Fragment key={item.user.id}>
                      <tr className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={item.user.name}
                              seed={item.user.id}
                              src={item.user.employeeProfile?.avatarPath ?? null}
                              size={32}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {item.user.name}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {item.user.employeeProfile?.department?.name ?? "Staff"}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          {item.isLeaveOrAbsent ? (
                            <span className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                              {rec?.status}
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${SESSION_STATE_STYLES[item.sessionState]}`}
                              >
                                {item.sessionState === "WORKING" && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                )}
                                {SESSION_STATE_LABELS[item.sessionState]}
                              </span>
                              {rec?.checkIn && rec.workMode && (
                                <span className="text-[11px] text-slate-500">
                                  • {WORK_MODE_LABELS[rec.workMode]}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          {rec?.checkIn ? (
                            <span className="font-mono text-slate-700">
                              {formatAttendanceTime(rec.checkIn)}
                              {rec.checkOut ? ` – ${formatAttendanceTime(rec.checkOut)}` : " – Now"}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {rec?.checkIn ? formatWorkingTime(liveWorkMins) : "—"}
                        </td>

                        <td className="px-4 py-3 text-right text-xs">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {inCoords && (
                              <a
                                href={`https://www.google.com/maps?q=${inCoords.lat},${inCoords.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                title={rec?.checkInAddress || "View check-in location on map"}
                                className="inline-flex items-center gap-1 font-medium text-[#1d61e7] hover:underline"
                              >
                                <MapPin className="h-3 w-3" />
                                <span>{outCoords ? "In Map" : "Map"}</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}

                            {outCoords && (
                              <a
                                href={`https://www.google.com/maps?q=${outCoords.lat},${outCoords.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                title={rec?.checkOutAddress || "View check-out location on map"}
                                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                              >
                                <MapPin className="h-3 w-3" />
                                <span>Out Map</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}

                            {inIp && (
                              <span
                                title={outIp && outIp !== inIp ? `In: ${inIp} • Out: ${outIp}` : `IP: ${inIp}`}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
                              >
                                <Globe className="h-3 w-3 text-slate-400" />
                                {outIp && outIp !== inIp ? `${inIp} → ${outIp}` : inIp}
                              </span>
                            )}

                            {!inIp && outIp && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                <Globe className="h-3 w-3 text-slate-400" />
                                Out: {outIp}
                              </span>
                            )}

                            {(rec?.checkInAddress || rec?.checkOutAddress) && (
                              <span
                                title={
                                  rec?.checkOutAddress && rec.checkOutAddress !== rec.checkInAddress
                                    ? `In: ${rec.checkInAddress || "—"} • Out: ${rec.checkOutAddress}`
                                    : (rec?.checkInAddress ?? rec?.checkOutAddress ?? undefined)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-600 max-w-[190px] truncate"
                              >
                                <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">
                                  {rec?.checkInAddress || rec?.checkOutAddress}
                                </span>
                              </span>
                            )}

                            {logs.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedUserIds((prev) => ({
                                    ...prev,
                                    [item.user.id]: !prev[item.user.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3 w-3" />
                                ) : (
                                  <ChevronRight className="h-3 w-3" />
                                )}
                                <span>
                                  {logs.length} punch{logs.length !== 1 ? "es" : ""}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && logs.length > 0 && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={5} className="px-5 py-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              {logs.map((log) => {
                                const logIp = formatDisplayIp(log.ipAddress);
                                const logCoords = parseCoords(log.latitude, log.longitude);
                                return (
                                  <span
                                    key={log.id}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-700"
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        log.eventType === "CHECK_IN" || log.eventType === "BREAK_END"
                                          ? "bg-emerald-500"
                                          : "bg-slate-600"
                                      }`}
                                    />
                                    <span className="font-semibold">
                                      {log.eventType === "CHECK_IN" || log.eventType === "BREAK_END"
                                        ? "In"
                                        : "Out"}
                                    </span>
                                    <span className="font-mono text-slate-500">
                                      {formatLogTimestamp(log.eventAt)}
                                    </span>
                                    {logIp && (
                                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                                        <Globe className="h-2.5 w-2.5 text-slate-400" />
                                        {logIp}
                                      </span>
                                    )}
                                    {logCoords && (
                                      <a
                                        href={`https://www.google.com/maps?q=${logCoords.lat},${logCoords.lng}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        title={log.address || "View punch location on map"}
                                        className="inline-flex items-center gap-0.5 font-medium text-[#1d61e7] hover:underline"
                                      >
                                        <MapPin className="h-2.5 w-2.5" />
                                        <span>Map</span>
                                      </a>
                                    )}
                                    {log.address && (
                                      <span className="text-[10px] text-slate-500">
                                        • {log.address}
                                      </span>
                                    )}
                                    {log.notes && (
                                      <span className="text-slate-400">({log.notes})</span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
