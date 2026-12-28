import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Cake,
  Check,
  Copy,
  Download,
  Loader2,
  MessageSquare,
  Move,
  PartyPopper,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import CelebrationWishModal from "../../components/ui/CelebrationWishModal";
import WishCardCanvas, {
  type WishCardCanvasHandle,
  type WishCardLayoutConfig,
} from "../../components/ui/WishCardCanvas";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import { useSession } from "../../lib/useSession";
import { resolveUploadUrl } from "../../lib/endpoints";
import {
  createWishTemplateApi,
  deleteWishTemplateApi,
  fetchCalendarOverview,
  fetchWishTemplates,
  formatAnniversaryMilestone,
  formatCelebrationDate,
  formatOrdinal,
  generateStarterTemplateFile,
  getCelebrationCountdown,
  pickBestWishTemplate,
  resolveWishTemplateText,
  updateWishTemplateApi,
  uploadWishEmployeePhotoApi,
} from "../../lib/calendar";
import type {
  CalendarCelebrationItem,
  CelebrationTemplate,
  CelebrationTemplateType,
  PhotoShape,
  SaveWishTemplatePayload,
} from "../../types/calendar";

type FilterType = "ALL" | "BIRTHDAY" | "WORK_ANNIVERSARY";
type LayerKey = "photo" | "name" | "message";

const DEFAULT_LAYOUT: WishCardLayoutConfig = {
  photoX: 50,
  photoY: 42,
  photoSize: 30,
  photoShape: "CIRCLE",
  photoBorderColor: "#ffffff",
  photoBorderWidth: 6,
  nameX: 50,
  nameY: 67,
  nameColor: "#0f172a",
  nameFontSize: 5,
  messageX: 50,
  messageY: 77,
  messageColor: "#475569",
  messageFontSize: 2.7,
};

function templateToLayout(tpl: CelebrationTemplate): WishCardLayoutConfig {
  return {
    photoX: tpl.photoX,
    photoY: tpl.photoY,
    photoSize: tpl.photoSize,
    photoShape: tpl.photoShape,
    photoBorderColor: tpl.photoBorderColor,
    photoBorderWidth: tpl.photoBorderWidth,
    nameX: tpl.nameX,
    nameY: tpl.nameY,
    nameColor: tpl.nameColor,
    nameFontSize: tpl.nameFontSize,
    messageX: tpl.messageX,
    messageY: tpl.messageY,
    messageColor: tpl.messageColor,
    messageFontSize: tpl.messageFontSize,
  };
}

function UpcomingGreetingCard({
  item,
  template,
  canManage,
  canSendMessage,
  isSelf,
  onDownload,
  onCopy,
  onUploadPhoto,
  onSendWish,
  onOpenTemplateUpload,
}: {
  item: CalendarCelebrationItem;
  template: CelebrationTemplate | null;
  canManage: boolean;
  canSendMessage: boolean;
  isSelf: boolean;
  onDownload: (item: CalendarCelebrationItem, handle: WishCardCanvasHandle | null) => void;
  onCopy: (item: CalendarCelebrationItem, handle: WishCardCanvasHandle | null) => void;
  onUploadPhoto: (item: CalendarCelebrationItem, file: File) => Promise<void>;
  onSendWish: (item: CalendarCelebrationItem) => void;
  onOpenTemplateUpload: (type: CelebrationTemplateType, milestoneYear?: number | null) => void;
}) {
  const canvasRef = useRef<WishCardCanvasHandle | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [copied, setCopied] = useState(false);

  const isBirthday = item.type === "BIRTHDAY";
  const countdown = getCelebrationCountdown(item.daysUntil);
  const subtitle = [item.designation, item.department].filter(Boolean).join(" • ");

  const resolvedMessage = resolveWishTemplateText(template?.defaultMessage, {
    name: item.name,
    type: item.type,
    years: item.yearsCompleted,
    department: item.department,
    designation: item.designation,
  });

  const handlePhotoChange = async (file?: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      await onUploadPhoto(item, file);
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const handleCopyClick = async () => {
    await onCopy(item, canvasRef.current);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Card Top Info */}
      <div className="flex items-center justify-between gap-2.5 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar
            name={item.name}
            seed={item.userId}
            src={item.avatarPath}
            size={36}
            className={`ring-2 ${isBirthday ? "ring-rose-200" : "ring-amber-200"}`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-slate-900 truncate">{item.name}</h3>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${countdown.badgeClass}`}
              >
                {countdown.label}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              <span className={isBirthday ? "font-semibold text-rose-600" : "font-semibold text-amber-700"}>
                {isBirthday ? "Birthday" : formatAnniversaryMilestone(item.yearsCompleted)}
              </span>
              {" • "}
              <span>{formatCelebrationDate(item.date)}</span>
              {subtitle ? ` • ${subtitle}` : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Auto-Generated Greeting Preview */}
      <div className="flex-1 bg-slate-50/70 p-3">
        {template ? (
          <WishCardCanvas
            ref={canvasRef}
            templateSrc={resolveUploadUrl(template.imagePath)}
            photoSrc={item.avatarPath ? resolveUploadUrl(item.avatarPath) : null}
            employeeName={item.name}
            wishMessage={resolvedMessage}
            layout={templateToLayout(template)}
          />
        ) : (
          <div className="flex aspect-square flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center">
            {isBirthday ? (
              <Cake size={28} className="text-rose-400" />
            ) : (
              <Award size={28} className="text-amber-500" />
            )}
            <p className="mt-2.5 text-xs font-bold text-slate-700">
              No {isBirthday ? "Birthday" : "Work Anniversary"} template uploaded yet
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Upload a template and this card will auto-fill {item.name}&apos;s name &amp; photo.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() =>
                  onOpenTemplateUpload(
                    item.type,
                    item.type === "WORK_ANNIVERSARY" ? item.yearsCompleted : null,
                  )
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Upload size={13} />
                <span>Upload Template</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3.5 py-2.5 bg-white">
        <div className="flex items-center gap-1.5">
          {template && (
            <>
              <button
                type="button"
                onClick={() => onDownload(item, canvasRef.current)}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition cursor-pointer"
              >
                <Download size={12} />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyClick()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                {copied ? (
                  <Check size={12} className="text-emerald-600" />
                ) : (
                  <Copy size={12} className="text-slate-500" />
                )}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {canManage && (
            <>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handlePhotoChange(e.target.files?.[0])}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                title={item.avatarPath ? "Change employee photo" : "Upload employee photo"}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition cursor-pointer"
              >
                {uploadingPhoto ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Upload size={12} className="text-slate-500" />
                )}
                <span>{item.avatarPath ? "Photo" : "Add Photo"}</span>
              </button>
            </>
          )}

          {!isSelf && canSendMessage && (
            <button
              type="button"
              onClick={() => onSendWish(item)}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <MessageSquare size={12} />
              <span>Wish</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ManageGreetings() {
  const session = useSession();
  const currentUserId = session?.user?.id;
  const canManage = hasPermission("calendar.manage");
  const canSendMessage = hasPermission("messages.send");

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<CelebrationTemplate[]>([]);
  const [upcoming, setUpcoming] = useState<CalendarCelebrationItem[]>([]);
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [wishTarget, setWishTarget] = useState<CalendarCelebrationItem | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Template Upload / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<CelebrationTemplate | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplType, setTplType] = useState<CelebrationTemplateType>("BIRTHDAY");
  const [tplMilestoneYear, setTplMilestoneYear] = useState("");
  const [tplDefaultMsg, setTplDefaultMsg] = useState("");
  const [tplIsDefault, setTplIsDefault] = useState(true);
  const [tplLayout, setTplLayout] = useState<WishCardLayoutConfig>(DEFAULT_LAYOUT);
  const [tplFile, setTplFile] = useState<File | null>(null);
  const [tplPreviewUrl, setTplPreviewUrl] = useState<string | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<LayerKey>("photo");
  const [savingTpl, setSavingTpl] = useState(false);
  const [creatingStarter, setCreatingStarter] = useState(false);
  const tplFileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const now = new Date();
      const [tplRes, calRes] = await Promise.all([
        fetchWishTemplates(),
        fetchCalendarOverview({
          year: now.getFullYear(),
          month: now.getMonth() + 1,
        }),
      ]);
      setTemplates(tplRes.templates || []);
      setUpcoming(calRes.upcomingCelebrations || []);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to load greetings data.");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (tplPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(tplPreviewUrl);
      }
    };
  }, [tplPreviewUrl]);

  const openUploadModal = (
    type: CelebrationTemplateType = "BIRTHDAY",
    milestoneYear?: number | null,
  ) => {
    setEditingTpl(null);
    setTplName("");
    setTplType(type);
    setTplMilestoneYear(milestoneYear ? String(milestoneYear) : "");
    setTplDefaultMsg(
      type === "BIRTHDAY"
        ? "Wishing you a very Happy Birthday, {{name}}!"
        : "Congratulations on your {{ordinalYears}} Work Anniversary!",
    );
    setTplIsDefault(true);
    setTplLayout(DEFAULT_LAYOUT);
    setTplFile(null);
    setTplPreviewUrl(null);
    setSelectedLayer("photo");
    setModalOpen(true);
  };

  const openEditModal = (tpl: CelebrationTemplate) => {
    setEditingTpl(tpl);
    setTplName(tpl.name);
    setTplType(tpl.type);
    setTplMilestoneYear(tpl.milestoneYear ? String(tpl.milestoneYear) : "");
    setTplDefaultMsg(tpl.defaultMessage || "");
    setTplIsDefault(tpl.isDefault);
    setTplLayout(templateToLayout(tpl));
    setTplFile(null);
    setTplPreviewUrl(resolveUploadUrl(tpl.imagePath));
    setSelectedLayer("photo");
    setModalOpen(true);
  };

  const handlePickTplFile = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("error", "Please choose a PNG, JPG, or WEBP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast("error", "Template image must be 10 MB or smaller.");
      return;
    }
    setTplFile(file);
    setTplPreviewUrl(URL.createObjectURL(file));
    if (!tplName.trim()) {
      setTplName(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 80));
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) {
      showToast("error", "Template name is required.");
      return;
    }
    if (!editingTpl && !tplFile) {
      showToast("error", "Please upload a template image.");
      return;
    }

    const parsedYear =
      tplType === "BIRTHDAY" || !tplMilestoneYear.trim()
        ? null
        : Math.max(1, Math.min(60, Number(tplMilestoneYear)));

    const payload: SaveWishTemplatePayload = {
      name: tplName.trim(),
      type: tplType,
      milestoneYear: Number.isNaN(parsedYear as number) ? null : parsedYear,
      ...tplLayout,
      defaultMessage: tplDefaultMsg.trim() || null,
      isDefault: tplIsDefault,
      isActive: true,
    };

    setSavingTpl(true);
    try {
      if (editingTpl) {
        await updateWishTemplateApi(editingTpl.id, payload, tplFile);
        showToast("success", "Template updated.");
      } else {
        await createWishTemplateApi(payload, tplFile!);
        showToast("success", "Template uploaded.");
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      showToast("error", err?.message || "Could not save template.");
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (tpl: CelebrationTemplate) => {
    if (!window.confirm(`Delete template "${tpl.name}"?`)) return;
    try {
      await deleteWishTemplateApi(tpl.id);
      showToast("success", `Deleted "${tpl.name}".`);
      await loadData();
    } catch (err: any) {
      showToast("error", err?.message || "Could not delete template.");
    }
  };

  const handleCreateStarter = async (
    type: CelebrationTemplateType,
    milestoneYear?: number | null,
  ) => {
    setCreatingStarter(true);
    try {
      const file = await generateStarterTemplateFile(type, milestoneYear);
      const isBday = type === "BIRTHDAY";
      await createWishTemplateApi(
        {
          name: isBday
            ? "Birthday Template"
            : milestoneYear
              ? `${formatOrdinal(milestoneYear)} Anniversary Template`
              : "Work Anniversary Template",
          type,
          milestoneYear: isBday ? null : (milestoneYear ?? null),
          ...DEFAULT_LAYOUT,
          nameColor: isBday ? "#881337" : "#ffffff",
          messageColor: isBday ? "#9f1239" : "#e2e8f0",
          defaultMessage: isBday
            ? "Wishing you a very Happy Birthday, {{name}}!"
            : "Congratulations on completing {{ordinalYears}} with the team!",
          isDefault: true,
          isActive: true,
        },
        file,
      );
      showToast("success", "Starter template added.");
      await loadData();
    } catch (err: any) {
      showToast("error", err?.message || "Could not create starter template.");
    } finally {
      setCreatingStarter(false);
    }
  };

  const handleDownloadCard = async (
    item: CalendarCelebrationItem,
    handle: WishCardCanvasHandle | null,
  ) => {
    if (!handle) return;
    try {
      const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const suffix =
        item.type === "BIRTHDAY"
          ? "birthday"
          : `${formatOrdinal(item.yearsCompleted || 1)}-anniversary`;
      await handle.downloadPng(`${slug}-${suffix}.png`);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to download card.");
    }
  };

  const handleCopyCard = async (
    _item: CalendarCelebrationItem,
    handle: WishCardCanvasHandle | null,
  ) => {
    if (!handle) return;
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      showToast("error", "Clipboard image copy is not supported here. Use Download instead.");
      return;
    }
    try {
      const blob = await handle.toPngBlob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("success", "Greeting card copied to clipboard!");
    } catch (err: any) {
      showToast("error", err?.message || "Could not copy image.");
    }
  };

  const handleUploadEmployeePhoto = async (
    item: CalendarCelebrationItem,
    file: File,
  ) => {
    try {
      const res = await uploadWishEmployeePhotoApi(item.userId, file);
      setUpcoming((prev) =>
        prev.map((c) =>
          c.userId === item.userId ? { ...c, avatarPath: res.avatarPath } : c,
        ),
      );
      showToast("success", `Updated photo for ${item.name}.`);
    } catch (err: any) {
      showToast("error", err?.message || "Could not upload photo.");
    }
  };

  const birthdayCount = useMemo(
    () => upcoming.filter((c) => c.type === "BIRTHDAY").length,
    [upcoming],
  );
  const anniversaryCount = useMemo(
    () => upcoming.filter((c) => c.type === "WORK_ANNIVERSARY").length,
    [upcoming],
  );

  const filteredUpcoming = useMemo(() => {
    if (filter === "ALL") return upcoming;
    return upcoming.filter((c) => c.type === filter);
  }, [upcoming, filter]);

  const sampleCelebration = filteredUpcoming[0] || upcoming[0] || null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-xs">
            <PartyPopper size={21} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Manage Greetings
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload Birthday &amp; Work Anniversary templates — upcoming cards automatically pull each employee&apos;s name &amp; photo.
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => openUploadModal("BIRTHDAY")}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition cursor-pointer sm:self-center"
          >
            <Plus size={15} />
            <span>Upload Template</span>
          </button>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xs ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Templates Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Greeting Templates</h2>
            <p className="text-[11px] text-slate-500">
              Uploaded posters used automatically for upcoming birthdays &amp; anniversaries.
            </p>
          </div>

          {canManage && templates.length === 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={creatingStarter}
                onClick={() => void handleCreateStarter("BIRTHDAY", null)}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <Sparkles size={12} />
                <span>Add Starter Birthday</span>
              </button>
              <button
                type="button"
                disabled={creatingStarter}
                onClick={() => void handleCreateStarter("WORK_ANNIVERSARY", 1)}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
              >
                <Sparkles size={12} />
                <span>Add Starter Anniversary</span>
              </button>
            </div>
          )}
        </div>

        {templates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-center text-xs text-slate-500">
            No templates uploaded yet. Click <strong>Upload Template</strong> to add a Birthday or Work Anniversary poster.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {templates.map((tpl) => {
              const isBday = tpl.type === "BIRTHDAY";
              return (
                <div
                  key={tpl.id}
                  onClick={() => canManage && openEditModal(tpl)}
                  className={`group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-2 pr-3 transition ${
                    canManage ? "hover:border-blue-300 hover:bg-white cursor-pointer" : ""
                  }`}
                >
                  <img
                    src={resolveUploadUrl(tpl.imagePath)}
                    alt={tpl.name}
                    className="h-11 w-11 rounded-lg object-cover border border-slate-200 bg-white"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate max-w-[150px]">
                      {tpl.name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1">
                      <span
                        className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${
                          isBday
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {isBday
                          ? "Birthday"
                          : tpl.milestoneYear
                            ? `${formatOrdinal(tpl.milestoneYear)} Yr Anniv`
                            : "Work Anniversary"}
                      </span>
                      {tpl.isDefault && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.2 text-[10px] font-bold text-blue-700">
                          Default
                        </span>
                      )}
                    </div>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteTemplate(tpl);
                      }}
                      title="Delete template"
                      className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming Events Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">
          Upcoming Birthdays &amp; Anniversaries ({filteredUpcoming.length})
        </h2>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
          {(
            [
              { key: "ALL", label: `All (${upcoming.length})` },
              { key: "BIRTHDAY", label: `Birthdays (${birthdayCount})` },
              { key: "WORK_ANNIVERSARY", label: `Anniversaries (${anniversaryCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filter === tab.key
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Upcoming Auto-Generated Greeting Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-14 text-slate-500 shadow-xs">
          <Loader2 size={20} className="animate-spin text-blue-600" />
          <span className="text-sm font-semibold text-slate-700">Loading upcoming greetings...</span>
        </div>
      ) : filteredUpcoming.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs">
          <Cake size={30} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-700">
            No upcoming birthdays or work anniversaries in the next 60 days
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add employees&apos; Date of Birth and Joining Date in Employee Management to see auto-generated greeting cards here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredUpcoming.map((item) => (
            <UpcomingGreetingCard
              key={item.id}
              item={item}
              template={pickBestWishTemplate(templates, item.type, item.yearsCompleted)}
              canManage={canManage}
              canSendMessage={canSendMessage}
              isSelf={item.userId === currentUserId}
              onDownload={(c, h) => void handleDownloadCard(c, h)}
              onCopy={(c, h) => handleCopyCard(c, h)}
              onUploadPhoto={handleUploadEmployeePhoto}
              onSendWish={setWishTarget}
              onOpenTemplateUpload={openUploadModal}
            />
          ))}
        </div>
      )}

      {/* Direct Wish Modal */}
      <CelebrationWishModal
        celebration={wishTarget}
        onClose={() => setWishTarget(null)}
        onWishSent={(c) => showToast("success", `Wish sent to ${c.name}!`)}
      />

      {/* Upload / Edit Template Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingTpl ? "Edit Greeting Template" : "Upload Greeting Template"}
                </h3>
                <p className="text-xs text-slate-500">
                  Upload your poster image and drag the Photo, Name, and Wish Text into position.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveTemplate(e)}
              className="grid grid-cols-1 gap-5 p-6 lg:grid-cols-12"
            >
              {/* Left Settings */}
              <div className="lg:col-span-6 space-y-3.5 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Template Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="e.g. Birthday Gold Frame"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Type</label>
                    <select
                      value={tplType}
                      onChange={(e) => {
                        const next = e.target.value as CelebrationTemplateType;
                        setTplType(next);
                        if (next === "BIRTHDAY") {
                          setTplMilestoneYear("");
                          setTplDefaultMsg("Wishing you a very Happy Birthday, {{name}}!");
                        } else {
                          setTplDefaultMsg("Congratulations on your {{ordinalYears}} Work Anniversary!");
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-blue-500"
                    >
                      <option value="BIRTHDAY">Happy Birthday</option>
                      <option value="WORK_ANNIVERSARY">Work Anniversary</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {tplType === "WORK_ANNIVERSARY" && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Milestone Year (optional)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={tplMilestoneYear}
                        onChange={(e) => setTplMilestoneYear(e.target.value)}
                        placeholder="Blank = All years (or 1, 2, 5)"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tplIsDefault}
                        onChange={(e) => setTplIsDefault(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Use as Default Template</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Template Image {!editingTpl && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    ref={tplFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handlePickTplFile(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => tplFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Upload size={14} className="text-blue-600" />
                    <span>
                      {tplFile
                        ? tplFile.name
                        : editingTpl
                          ? "Replace Image"
                          : "Choose Image (PNG, JPG, WEBP)"}
                    </span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Greeting Line</label>
                    <div className="flex gap-1">
                      {["{{name}}", "{{ordinalYears}}"].map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() =>
                            setTplDefaultMsg((prev) => (prev ? `${prev.trim()} ${tok}` : tok))
                          }
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                        >
                          {tok}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={tplDefaultMsg}
                    onChange={(e) => setTplDefaultMsg(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>

                {/* Compact Layout Controls */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                      {(
                        [
                          { key: "photo", label: "Photo" },
                          { key: "name", label: "Name" },
                          { key: "message", label: "Greeting" },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setSelectedLayer(t.key)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                            selectedLayer === t.key
                              ? "bg-blue-600 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTplLayout(DEFAULT_LAYOUT)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <RotateCcw size={11} />
                      <span>Reset</span>
                    </button>
                  </div>

                  {selectedLayer === "photo" && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Size ({tplLayout.photoSize}%)
                        </span>
                        <input
                          type="range"
                          min={12}
                          max={75}
                          value={tplLayout.photoSize}
                          onChange={(e) =>
                            setTplLayout((l) => ({ ...l, photoSize: Number(e.target.value) }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>
                      <div>
                        <span className="block font-semibold text-slate-600 mb-1">Shape</span>
                        <select
                          value={tplLayout.photoShape}
                          onChange={(e) =>
                            setTplLayout((l) => ({
                              ...l,
                              photoShape: e.target.value as PhotoShape,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none"
                        >
                          <option value="CIRCLE">Circle</option>
                          <option value="ROUNDED">Rounded</option>
                          <option value="SQUARE">Square</option>
                        </select>
                      </div>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Border ({tplLayout.photoBorderWidth}px)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          value={tplLayout.photoBorderWidth}
                          onChange={(e) =>
                            setTplLayout((l) => ({
                              ...l,
                              photoBorderWidth: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>
                      <div>
                        <span className="block font-semibold text-slate-600 mb-1">Border Color</span>
                        <input
                          type="color"
                          value={tplLayout.photoBorderColor}
                          onChange={(e) =>
                            setTplLayout((l) => ({ ...l, photoBorderColor: e.target.value }))
                          }
                          className="h-7 w-12 rounded border border-slate-200 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {selectedLayer === "name" && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Font Size ({tplLayout.nameFontSize}%)
                        </span>
                        <input
                          type="range"
                          min={2}
                          max={12}
                          step={0.2}
                          value={tplLayout.nameFontSize}
                          onChange={(e) =>
                            setTplLayout((l) => ({ ...l, nameFontSize: Number(e.target.value) }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>
                      <div>
                        <span className="block font-semibold text-slate-600 mb-1">Color</span>
                        <input
                          type="color"
                          value={tplLayout.nameColor}
                          onChange={(e) =>
                            setTplLayout((l) => ({ ...l, nameColor: e.target.value }))
                          }
                          className="h-7 w-12 rounded border border-slate-200 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {selectedLayer === "message" && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Font Size ({tplLayout.messageFontSize}%)
                        </span>
                        <input
                          type="range"
                          min={1.5}
                          max={8}
                          step={0.1}
                          value={tplLayout.messageFontSize}
                          onChange={(e) =>
                            setTplLayout((l) => ({
                              ...l,
                              messageFontSize: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>
                      <div>
                        <span className="block font-semibold text-slate-600 mb-1">Color</span>
                        <input
                          type="color"
                          value={tplLayout.messageColor}
                          onChange={(e) =>
                            setTplLayout((l) => ({ ...l, messageColor: e.target.value }))
                          }
                          className="h-7 w-12 rounded border border-slate-200 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingTpl}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    {savingTpl ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{editingTpl ? "Save Changes" : "Save Template"}</span>
                  </button>
                </div>
              </div>

              {/* Right Interactive Drag Preview */}
              <div className="lg:col-span-6 space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Move size={13} className="text-blue-600" />
                  <span>Drag Photo, Name, or Greeting directly on the poster:</span>
                </p>
                <WishCardCanvas
                  templateSrc={tplPreviewUrl}
                  photoSrc={
                    sampleCelebration?.avatarPath
                      ? resolveUploadUrl(sampleCelebration.avatarPath)
                      : null
                  }
                  employeeName={sampleCelebration?.name || "Priya Sharma"}
                  wishMessage={resolveWishTemplateText(tplDefaultMsg, {
                    name: sampleCelebration?.name || "Priya Sharma",
                    type: tplType,
                    years: Number(tplMilestoneYear) || sampleCelebration?.yearsCompleted || 2,
                  })}
                  layout={tplLayout}
                  interactive
                  selectedLayer={selectedLayer}
                  onSelectLayer={setSelectedLayer}
                  onMoveLayer={(layer, xPct, yPct) => {
                    setTplLayout((prev) => {
                      if (layer === "photo") return { ...prev, photoX: xPct, photoY: yPct };
                      if (layer === "name") return { ...prev, nameX: xPct, nameY: yPct };
                      return { ...prev, messageX: xPct, messageY: yPct };
                    });
                  }}
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
