import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, LogIn, LogOut } from "lucide-react";
import {
  ATTENDANCE_PUNCH_UPDATED_EVENT,
  captureOptionalLocation,
  currentTimeInputValue,
  fetchSelfTodayAttendance,
  formatElapsedHms,
  formatWorkingTime,
  selfCheckIn,
  selfCheckOut,
  todayInputValue,
} from "../../lib/attendance";
import type {
  AttendanceSessionState,
  AttendanceWorkMode,
  SelfTodayResponse,
} from "../../types/attendance";

export default function TopbarPunchWidget() {
  const [todayData, setTodayData] = useState<SelfTodayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [workMode, setWorkMode] = useState<AttendanceWorkMode>("OFFICE");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadToday = useCallback(async () => {
    try {
      const res = await fetchSelfTodayAttendance(todayInputValue());
      setTodayData(res);
      if (res.record?.workMode === "OFFICE" || res.record?.workMode === "WFH") {
        setWorkMode(res.record.workMode);
      }
      setErrorMsg(null);
    } catch {
      // Ignore transient errors in topbar
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSelfTodayAttendance(todayInputValue())
      .then((res) => {
        if (cancelled) return;
        setTodayData(res);
        if (res.record?.workMode === "OFFICE" || res.record?.workMode === "WFH") {
          setWorkMode(res.record.workMode);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const handleSync = () => {
      void loadToday();
    };
    window.addEventListener(ATTENDANCE_PUNCH_UPDATED_EVENT, handleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(ATTENDANCE_PUNCH_UPDATED_EVENT, handleSync);
    };
  }, [loadToday]);

  const record = todayData?.record ?? null;
  const sessionState: AttendanceSessionState = useMemo(() => {
    if (!record) return "NOT_CHECKED_IN";
    if (record.sessionState && record.sessionState !== "ON_BREAK") return record.sessionState;
    if (record.checkIn && !record.checkOut) return "WORKING";
    if (record.checkIn && record.checkOut) return "CHECKED_OUT";
    return "NOT_CHECKED_IN";
  }, [record]);

  useEffect(() => {
    if (sessionState !== "WORKING") return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [sessionState]);

  const liveWorkSeconds = useMemo(() => {
    const base = (record?.workingMinutes ?? 0) * 60;
    if (sessionState !== "WORKING" || !record?.activeSessionAt) return base;
    const activeMs = nowMs - new Date(record.activeSessionAt).getTime();
    return base + Math.max(0, Math.floor(activeMs / 1000));
  }, [record, sessionState, nowMs]);

  const handleAction = async (action: "CHECK_IN" | "CHECK_OUT") => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const geo = await captureOptionalLocation();
      const payload = {
        date: todayInputValue(),
        time: currentTimeInputValue(),
        workMode,
        latitude: geo?.latitude ?? null,
        longitude: geo?.longitude ?? null,
      };

      if (action === "CHECK_IN") {
        await selfCheckIn(payload);
      } else {
        await selfCheckOut(payload);
      }

      setNowMs(Date.now());
      await loadToday();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update attendance";
      setErrorMsg(msg);
      window.setTimeout(() => setErrorMsg(null), 3500);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="inline-flex h-8 items-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </div>
    );
  }

  const blockedDayStatus =
    Boolean(record) &&
    !record?.checkIn &&
    ["ABSENT", "LEAVE", "HOLIDAY", "WEEKEND"].includes(record!.status);

  if (blockedDayStatus) {
    return (
      <span className="hidden sm:inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">
        {record?.status}
      </span>
    );
  }

  return (
    <div className="relative flex items-center gap-1.5">
      {sessionState === "WORKING" ? (
        <div className="inline-flex items-center rounded-xl border border-emerald-200 bg-emerald-50/70 p-0.5">
          <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
            <span className="font-mono tracking-tight">{formatElapsedHms(liveWorkSeconds)}</span>
            {record?.workMode === "WFH" && (
              <span className="hidden md:inline rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                WFH
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleAction("CHECK_OUT")}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs hover:bg-rose-700 disabled:opacity-60 transition cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            <span>Check Out</span>
          </button>
        </div>
      ) : (
        <div className="inline-flex items-center gap-1.5">
          {sessionState === "CHECKED_OUT" && (
            <span className="hidden md:inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>{formatWorkingTime(record?.workingMinutes ?? 0)}</span>
            </span>
          )}

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setWorkMode((prev) => (prev === "OFFICE" ? "WFH" : "OFFICE"))}
              title="Switch Office / Work From Home"
              className="hidden sm:inline-flex items-center rounded-[10px] px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              {workMode === "WFH" ? "WFH" : "Office"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleAction("CHECK_IN")}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogIn className="h-3.5 w-3.5" />
              )}
              <span>Check In</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="absolute right-0 top-full mt-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 shadow-md z-50">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
