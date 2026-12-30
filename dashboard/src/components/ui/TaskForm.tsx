import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckSquare,
  Handshake,
  Link2,
  Plus,
  Save,
  X,
} from "lucide-react";
import type { Priority, TaskStatus } from "../../types/task";
import type { TaskFormProps } from "../../types/taskForm";
import { request } from "../../lib/api";
import { getSession } from "../../lib/auth";
import { ENDPOINTS } from "../../lib/endpoints";

type ApiUser = {
  id: number;
  name: string;
  email: string;
  isActive?: boolean;
};

type ApiLeadOption = {
  id: number;
  contactName: string;
  companyName: string | null;
};

type ApiDealOption = {
  id: number;
  name: string;
};

type ApiCancelReason = {
  id: number;
  name: string;
};

type TaskOptionsResponse = {
  users: ApiUser[];
  leads: ApiLeadOption[];
  deals: ApiDealOption[];
  cancelReasons?: ApiCancelReason[];
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function TaskForm({
  mode,
  values,
  onClose,
  onSubmit,
}: TaskFormProps) {
  const isEdit = mode === "edit";
  const session = getSession();
  const currentUserId = session?.user?.id;
  const currentUserName = session?.user?.name;

  const [users, setUsers] = useState<ApiUser[]>([]);
  const [leads, setLeads] = useState<ApiLeadOption[]>([]);
  const [deals, setDeals] = useState<ApiDealOption[]>([]);
  const [cancelReasons, setCancelReasons] = useState<ApiCancelReason[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);

  // Form fields with instant smart defaults on create
  const [title, setTitle] = useState(values?.title ?? "");
  const [description, setDescription] = useState(values?.description ?? "");
  const [dueAt, setDueAt] = useState(values?.dueAt || todayIso());
  const [priority, setPriority] = useState<Priority>(values?.priority ?? "MEDIUM");
  const [status, setStatus] = useState<TaskStatus>(values?.status ?? "OPEN");
  const [assignedTo, setAssignedTo] = useState(values?.assignedTo ?? "");
  const [assignedToId, setAssignedToId] = useState<number | undefined>(
    values?.assignedToId
  );

  const initialLinkType =
    values?.dealId || values?.deal
      ? "deal"
      : values?.leadId || values?.lead
      ? "lead"
      : "none";
  const [showLinkPicker, setShowLinkPicker] = useState(initialLinkType !== "none");
  const [linkType, setLinkType] = useState<"none" | "lead" | "deal">(initialLinkType);
  const [leadId, setLeadId] = useState<number | null>(values?.leadId ?? null);
  const [leadName, setLeadName] = useState(values?.lead ?? "");
  const [dealId, setDealId] = useState<number | null>(values?.dealId ?? null);
  const [dealName, setDealName] = useState(values?.deal ?? "");

  const [completionNote, setCompletionNote] = useState(values?.completionNote ?? "");
  const [cancelReason, setCancelReason] = useState(values?.cancelReason ?? "");

  const [showErrors, setShowErrors] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingOptions(true);

    async function loadOptions() {
      try {
        const token = getSession()?.token;
        if (!token) return;

        const res = await request<TaskOptionsResponse>(ENDPOINTS.tasks.options, {
          token,
        });
        if (cancelled || !res) return;

        const activeUsers = (res.users ?? []).filter(
          (u) => u.isActive !== false && u.name
        );
        setUsers(activeUsers);

        if (!isEdit && !assignedTo) {
          const defaultUser =
            activeUsers.find(
              (u) => u.id === currentUserId || u.name === currentUserName
            ) || activeUsers[0];
          if (defaultUser) {
            setAssignedTo(defaultUser.name);
            setAssignedToId(defaultUser.id);
          }
        }

        if (res.leads) setLeads(res.leads);
        if (res.deals) setDeals(res.deals);
        if (res.cancelReasons && res.cancelReasons.length > 0) {
          setCancelReasons(res.cancelReasons);
          if (!cancelReason) setCancelReason(res.cancelReasons[0].name);
        }
      } catch (err) {
        if (!cancelled) {
          setBackendError(
            err instanceof Error ? err.message : "Could not load task options."
          );
        }
      } finally {
        if (!cancelled) setIsLoadingOptions(false);
      }
    }

    void loadOptions();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isSubmitting) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, isSubmitting]);

  function setQuickDue(days: number) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setDueAt(d.toISOString().slice(0, 10));
  }

  const trimmedTitle = title.trim();
  const titleInvalid = trimmedTitle.length === 0;
  const dueInvalid = !dueAt;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setBackendError(null);

    if (titleInvalid || dueInvalid) return;

    setIsSubmitting(true);
    try {
      const selectedUser = users.find((u) => u.id === assignedToId || u.name === assignedTo);
      const finalAssignedToId = assignedToId ?? selectedUser?.id;

      await onSubmit({
        title: trimmedTitle,
        description: description.trim(),
        assignedTo: selectedUser?.name ?? assignedTo,
        assignedToId: finalAssignedToId,
        dueAt,
        priority,
        status,
        completedAt: status === "COMPLETED" ? values?.completedAt || todayIso() : "",
        completedBy:
          status === "COMPLETED"
            ? values?.completedBy || selectedUser?.name || assignedTo
            : "",
        completionNote: status === "COMPLETED" ? completionNote.trim() : "",
        cancelReason: status === "CANCELLED" ? cancelReason : "",
        lead: linkType === "lead" ? leadName : "",
        leadId: linkType === "lead" ? leadId : null,
        deal: linkType === "deal" ? dealName : "",
        dealId: linkType === "deal" ? dealId : null,
        customer: "",
        customerId: null,
        company: "",
        companyId: null,
        meeting: "",
        meetingId: null,
      });
    } catch (err) {
      setBackendError(
        err instanceof Error ? err.message : "Failed to save task. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Task" : "Create Task"}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1d61e7]">
              <CheckSquare size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isEdit ? "Edit Task" : "New Task"}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isEdit ? "Update task details" : "Add a task card to your board"}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {backendError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600" />
              <span>{backendError}</span>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Task Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              autoFocus
              className={`w-full rounded-xl border bg-white px-3.5 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-500/10 ${
                showErrors && titleInvalid ? "border-rose-300 bg-rose-50/30" : "border-slate-200"
              }`}
            />
            {showErrors && titleInvalid && (
              <p className="mt-1 text-[11px] font-medium text-rose-600">
                Please enter a task title.
              </p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notes / Description <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add extra context or instructions..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#1d61e7] focus:bg-white"
            />
          </div>

          {/* Assignee + Due Date + Priority + Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assign To
              </label>
              <select
                value={assignedToId ?? ""}
                disabled={isLoadingOptions}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const found = users.find((u) => u.id === id);
                  setAssignedToId(id || undefined);
                  setAssignedTo(found?.name ?? "");
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#1d61e7]"
              >
                {users.length === 0 ? (
                  <option value="">Loading users...</option>
                ) : (
                  users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Due Date <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <CalendarClock
                  size={13}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="date"
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                  className={`w-full rounded-xl border bg-white pl-8 pr-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#1d61e7] ${
                    showErrors && dueInvalid ? "border-rose-300" : "border-slate-200"
                  }`}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {[
                  { label: "Today", days: 0 },
                  { label: "Tomorrow", days: 1 },
                  { label: "+3d", days: 3 },
                  { label: "+1w", days: 7 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setQuickDue(preset.days)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#1d61e7]"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                List / Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#1d61e7]"
              >
                <option value="OPEN">To Do (Open)</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>

          {/* Conditional Status Notes */}
          {status === "COMPLETED" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Completion Note <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={completionNote}
                onChange={(e) => setCompletionNote(e.target.value)}
                placeholder="Outcome or note..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#1d61e7]"
              />
            </div>
          )}

          {status === "CANCELLED" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cancellation Reason
              </label>
              {cancelReasons.length > 0 ? (
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#1d61e7]"
                >
                  {cancelReasons.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for cancellation..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#1d61e7]"
                />
              )}
            </div>
          )}

          {/* Optional CRM Link Toggle */}
          {!showLinkPicker ? (
            <button
              type="button"
              onClick={() => setShowLinkPicker(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer"
            >
              <Link2 size={13} />
              Link to a Lead or Deal (optional)
            </button>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Handshake size={13} className="text-slate-500" />
                  Related CRM Record
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLinkType("none");
                    setLeadId(null);
                    setLeadName("");
                    setDealId(null);
                    setDealName("");
                    setShowLinkPicker(false);
                  }}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  Remove link
                </button>
              </div>

              <div className="flex gap-2">
                {(["none", "lead", "deal"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      setLinkType(kind);
                      if (kind !== "lead") {
                        setLeadId(null);
                        setLeadName("");
                      }
                      if (kind !== "deal") {
                        setDealId(null);
                        setDealName("");
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition cursor-pointer ${
                      linkType === kind
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {kind === "none" ? "None" : kind === "lead" ? "Lead" : "Deal"}
                  </button>
                ))}
              </div>

              {linkType === "lead" && (
                <select
                  value={leadId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value) || null;
                    const found = leads.find((l) => l.id === id);
                    setLeadId(id);
                    setLeadName(found?.contactName ?? "");
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#1d61e7]"
                >
                  <option value="">Select a Lead...</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.contactName}
                      {l.companyName ? ` (${l.companyName})` : ""}
                    </option>
                  ))}
                </select>
              )}

              {linkType === "deal" && (
                <select
                  value={dealId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value) || null;
                    const found = deals.find((d) => d.id === id);
                    setDealId(id);
                    setDealName(found?.name ?? "");
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#1d61e7]"
                >
                  <option value="">Select a Deal...</option>
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isLoadingOptions}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer shadow-xs"
            >
              {isEdit ? <Save size={14} /> : <Plus size={14} />}
              <span>
                {isSubmitting
                  ? isEdit
                    ? "Saving..."
                    : "Creating..."
                  : isEdit
                  ? "Save Changes"
                  : "Create Task"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
