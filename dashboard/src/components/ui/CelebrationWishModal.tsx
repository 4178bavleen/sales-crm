import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  Cake,
  CalendarDays,
  CheckCircle2,
  Loader2,
  MessageSquare,
  PartyPopper,
  Send,
  Sparkles,
  User,
  Wand2,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { useSession } from "../../lib/useSession";
import { hasPermission } from "../auth/ProtectedRoute";
import { roleLabel } from "../../lib/users";
import { startDirectConversation } from "../../lib/messages";
import {
  formatAnniversaryMilestone,
  formatCelebrationDate,
  getCelebrationCountdown,
  getQuickWishTemplates,
} from "../../lib/calendar";
import type { CalendarCelebrationItem } from "../../types/calendar";

interface CelebrationWishModalProps {
  celebration: CalendarCelebrationItem | null;
  onClose: () => void;
  onJumpToDate?: (dateStr: string) => void;
  onWishSent?: (celebration: CalendarCelebrationItem) => void;
  onCreateWishCard?: (celebration: CalendarCelebrationItem) => void;
}

/** Modal showing celebration details and a one-click direct wish composer. */
export default function CelebrationWishModal({
  celebration,
  onClose,
  onJumpToDate,
  onWishSent,
  onCreateWishCard,
}: CelebrationWishModalProps) {
  if (!celebration) return null;

  return (
    <CelebrationWishModalContent
      key={celebration.id}
      celebration={celebration}
      onClose={onClose}
      onJumpToDate={onJumpToDate}
      onWishSent={onWishSent}
      onCreateWishCard={onCreateWishCard}
    />
  );
}

function CelebrationWishModalContent({
  celebration,
  onClose,
  onJumpToDate,
  onWishSent,
  onCreateWishCard,
}: {
  celebration: CalendarCelebrationItem;
  onClose: () => void;
  onJumpToDate?: (dateStr: string) => void;
  onWishSent?: (celebration: CalendarCelebrationItem) => void;
  onCreateWishCard?: (celebration: CalendarCelebrationItem) => void;
}) {
  const session = useSession();
  const currentUserId = session?.user?.id;
  const canSendMessage = hasPermission("messages.send");
  const canViewMessages = hasPermission("messages.view");
  const canViewEmployees = hasPermission("users.view");

  const templates = getQuickWishTemplates(celebration);
  const [wishText, setWishText] = useState(() => templates[0] || "");
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const isBirthday = celebration.type === "BIRTHDAY";
  const isSelf = currentUserId === celebration.userId;
  const countdown = getCelebrationCountdown(celebration.daysUntil);
  const subtitle = [
    celebration.designation,
    celebration.department,
    !celebration.designation && !celebration.department && celebration.roleName
      ? roleLabel(celebration.roleName)
      : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const handleSendWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = wishText.trim();
    if (!trimmed || sending || isSelf) return;

    setSending(true);
    setSendError(null);
    try {
      await startDirectConversation({
        recipientId: celebration.userId,
        body: trimmed,
      });
      setSentSuccess(true);
      onWishSent?.(celebration);
    } catch (err: any) {
      setSendError(err?.message || "Could not send your wish right now.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Festive Gradient Banner */}
        <div
          className={`relative px-6 pt-5 pb-6 border-b ${
            isBirthday
              ? "bg-gradient-to-br from-rose-50 via-pink-50/70 to-amber-50/40 border-rose-100"
              : "bg-gradient-to-br from-amber-50 via-yellow-50/70 to-orange-50/40 border-amber-100"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold shadow-2xs ${
                isBirthday
                  ? "bg-white/90 text-rose-700 border border-rose-200/80"
                  : "bg-white/90 text-amber-800 border border-amber-200/80"
              }`}
            >
              {isBirthday ? <Cake size={13} /> : <Award size={13} />}
              {isBirthday
                ? "Birthday Celebration"
                : formatAnniversaryMilestone(celebration.yearsCompleted)}
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close celebration modal"
              className="rounded-xl bg-white/80 p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 transition cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <div className="relative shrink-0">
              <Avatar
                name={celebration.name}
                seed={celebration.userId}
                src={celebration.avatarPath}
                size={64}
                className={`ring-4 ring-white shadow-md ${
                  isBirthday ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                }`}
              />
              <span
                className={`absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-white shadow-xs ${
                  isBirthday ? "bg-rose-500" : "bg-amber-500"
                }`}
              >
                {isBirthday ? <Cake size={13} /> : <PartyPopper size={13} />}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold tracking-tight text-slate-900 truncate">
                  {celebration.name}
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${countdown.badgeClass}`}
                >
                  {countdown.label}
                </span>
              </div>

              <p className="mt-0.5 text-xs font-medium text-slate-600 truncate">
                {subtitle || "Team Member"}
              </p>

              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200/70">
                <CalendarDays size={12} className="text-slate-400" />
                <span>{formatCelebrationDate(celebration.date, true)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Body: Quick Wish Composer */}
        <div className="p-6 space-y-4">
          {isSelf ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
              <Sparkles size={20} className="mx-auto text-emerald-600" />
              <p className="mt-1.5 text-sm font-bold text-emerald-900">
                {countdown.isToday
                  ? "Wishing you a wonderful celebration today!"
                  : "Your upcoming celebration!"}
              </p>
              <p className="mt-0.5 text-xs text-emerald-700">
                Your teammates can see this milestone on the Company Calendar.
              </p>
            </div>
          ) : canSendMessage ? (
            sentSuccess ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-center space-y-2">
                <CheckCircle2 size={24} className="mx-auto text-emerald-600" />
                <p className="text-sm font-bold text-emerald-900">
                  Wish sent to {celebration.name}!
                </p>
                <p className="text-xs text-emerald-700">
                  Your message has been delivered via Direct Messages.
                </p>
                {canViewMessages && (
                  <div className="pt-1">
                    <Link
                      to="/messages"
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                    >
                      <MessageSquare size={13} />
                      Open Messages
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => void handleSendWish(e)} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Sparkles
                      size={13}
                      className={isBirthday ? "text-rose-500" : "text-amber-500"}
                    />
                    Send a Quick Wish
                  </span>
                  <span className="text-[11px] text-slate-400">Sent via Direct Message</span>
                </div>

                {/* One-click quick templates */}
                <div className="flex flex-wrap gap-1.5">
                  {templates.map((tpl, idx) => {
                    const isSelected = wishText === tpl;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setWishText(tpl)}
                        className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          isSelected
                            ? isBirthday
                              ? "border-rose-300 bg-rose-50 text-rose-800"
                              : "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Template {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={3}
                  value={wishText}
                  onChange={(e) => setWishText(e.target.value)}
                  placeholder={`Write a celebration message for ${celebration.name}...`}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition"
                />

                {sendError && (
                  <p className="text-xs font-semibold text-rose-600">{sendError}</p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={sending || !wishText.trim()}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50 ${
                      isBirthday
                        ? "bg-rose-600 hover:bg-rose-700"
                        : "bg-amber-600 hover:bg-amber-700"
                    }`}
                  >
                    {sending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Send size={13} />
                    )}
                    <span>{sending ? "Sending..." : "Send Wish"}</span>
                  </button>
                </div>
              </form>
            )
          ) : canViewMessages ? (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs text-slate-600">
                Open Messages to greet {celebration.name}.
              </span>
              <Link
                to="/messages"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                <MessageSquare size={13} />
                Messages
              </Link>
            </div>
          ) : null}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {onCreateWishCard && (
                <button
                  type="button"
                  onClick={() => {
                    onCreateWishCard(celebration);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <Wand2 size={13} />
                  <span>Generate Wish Card</span>
                </button>
              )}

              {onJumpToDate && (
                <button
                  type="button"
                  onClick={() => {
                    onJumpToDate(celebration.date);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <CalendarDays size={13} className="text-blue-600" />
                  <span>View on Calendar</span>
                </button>
              )}

              {canViewEmployees && (
                <Link
                  to={`/employees/${celebration.userId}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  <User size={13} className="text-slate-500" />
                  <span>Profile</span>
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
