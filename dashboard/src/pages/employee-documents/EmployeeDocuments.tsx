import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  FolderCheck,
  Loader2,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import StatCard from "../../components/ui/StatCard";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import { useSession } from "../../lib/useSession";
import { removeMyAvatar, uploadMyAvatar, validateProfilePhotoFile } from "../../lib/profile";
import { roleLabel } from "../../lib/users";
import {
  EMPLOYEE_DOC_STATUS_CONFIG,
  deleteDocumentRequirementApi,
  deleteEmployeeDocumentApi,
  documentTypeLabel,
  downloadEmployeeDocumentFile,
  fetchEmployeeDocumentChecklist,
  fetchEmployeeDocumentOptions,
  fetchEmployeeDocumentSummary,
  fetchEmployeeDocuments,
  formatDocumentDate,
  formatDocumentSize,
  updateDocumentRequirementApi,
} from "../../lib/employeeDocuments";
import {
  DocumentRequirementFormModal,
  EmployeeDocumentFormModal,
  EmployeeDocumentPreviewModal,
  EmployeeDocumentVerifyModal,
} from "./EmployeeDocumentModals";
import type {
  EmployeeChecklistRow,
  EmployeeDocumentItem,
  EmployeeDocumentOptionsResponse,
  EmployeeDocumentRequirementItem,
  EmployeeDocumentSummary,
  EmployeeDocumentVerificationStatus,
} from "../../types/employeeDocument";

function EmployeeDrawer({
  row,
  requirements,
  documents,
  canVerify,
  canEdit,
  canDelete,
  busyId,
  onClose,
  onUpload,
  onEdit,
  onPreview,
  onDownload,
  onVerify,
  onDelete,
}: {
  row: EmployeeChecklistRow | null;
  requirements: EmployeeDocumentRequirementItem[];
  documents: EmployeeDocumentItem[];
  canVerify: boolean;
  canEdit: boolean;
  canDelete: boolean;
  busyId: number | null;
  onClose: () => void;
  onUpload: (employeeId: number, initialType?: string) => void;
  onEdit: (doc: EmployeeDocumentItem) => void;
  onPreview: (doc: EmployeeDocumentItem) => void;
  onDownload: (doc: EmployeeDocumentItem) => void;
  onVerify: (doc: EmployeeDocumentItem) => void;
  onDelete: (doc: EmployeeDocumentItem) => void;
}) {
  if (!row) return null;

  const empDocs = documents.filter((d) => d.userId === row.employeeId);
  const reqCodes = new Set(requirements.map((r) => r.code.toUpperCase()));
  const extraDocs = empDocs.filter((d) => !reqCodes.has(d.type.toUpperCase()));

  const pct =
    row.mandatoryTotal > 0
      ? Math.round((row.mandatoryCompleted / row.mandatoryTotal) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900 truncate">{row.name}</h2>
              {row.employeeCode && (
                <span className="rounded-md bg-slate-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {row.employeeCode}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {row.designationTitle || (row.roleName ? roleLabel(row.roleName) : row.email)}
              {row.departmentName ? ` • ${row.departmentName}` : ""}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="w-44 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    pct === 100 ? "bg-emerald-500" : "bg-[#1d61e7]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[11px] font-semibold text-slate-600">
                {row.mandatoryCompleted}/{row.mandatoryTotal} mandatory • {row.mandatoryVerified} verified
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onUpload(row.employeeId)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Required Checklist Section */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Configured Document Checklist ({requirements.length})
            </h3>

            {requirements.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No document items configured yet. Add items in Document List Setup.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {requirements.map((reqItem) => {
                  const slot = row.checklist[reqItem.code];
                  const doc = slot
                    ? empDocs.find((d) => d.id === slot.documentId) ?? null
                    : null;
                  const statusMeta = doc
                    ? EMPLOYEE_DOC_STATUS_CONFIG[doc.verificationStatus]
                    : null;
                  const isBusy = doc ? busyId === doc.id : false;

                  return (
                    <div
                      key={reqItem.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {reqItem.name}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              reqItem.isMandatory
                                ? "bg-rose-50 text-rose-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {reqItem.isMandatory ? "Required" : "Optional"}
                          </span>
                          {statusMeta ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Not uploaded</span>
                          )}
                        </div>

                        {doc ? (
                          <p className="text-[11px] text-slate-500 truncate">
                            {doc.fileName || doc.name}
                            {doc.fileSize ? ` • ${formatDocumentSize(doc.fileSize)}` : ""}
                            {doc.documentNumber ? ` • Ref: ${doc.documentNumber}` : ""}
                          </p>
                        ) : reqItem.description ? (
                          <p className="text-[11px] text-slate-400">{reqItem.description}</p>
                        ) : null}

                        {doc?.rejectionReason && (
                          <p className="text-[11px] text-rose-600">
                            Rejected: {doc.rejectionReason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {doc ? (
                          <>
                            {doc.hasFile && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onPreview(doc)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                                  title="Preview"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onDownload(doc)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#1d61e7] hover:bg-blue-50 cursor-pointer disabled:opacity-50"
                                  title="Download"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            {canVerify && (
                              <button
                                type="button"
                                onClick={() => onVerify(doc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                                title="Verify / Reject"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => onEdit(doc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                                title="Edit / Replace"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onDelete(doc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onUpload(row.employeeId, reqItem.code)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-[#1d61e7] hover:bg-blue-50/50 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Upload
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Additional / Other Documents */}
          {extraDocs.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Additional Documents ({extraDocs.length})
              </h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {extraDocs.map((doc) => {
                  const statusMeta = EMPLOYEE_DOC_STATUS_CONFIG[doc.verificationStatus];
                  const isBusy = busyId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {doc.name}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {documentTypeLabel(doc.type, requirements)} • {doc.fileName || "—"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {doc.hasFile && (
                          <>
                            <button
                              type="button"
                              onClick={() => onPreview(doc)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                              title="Preview"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onDownload(doc)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#1d61e7] hover:bg-blue-50 cursor-pointer"
                              title="Download"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {canVerify && (
                          <button
                            type="button"
                            onClick={() => onVerify(doc)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            title="Verify / Reject"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onDelete(doc)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EmployeeDocuments() {
  const canCreate = hasPermission("employee_documents.create");
  const canEdit = hasPermission("employee_documents.edit");
  const canDelete = hasPermission("employee_documents.delete");

  const [options, setOptions] = useState<EmployeeDocumentOptionsResponse | null>(null);
  const [summary, setSummary] = useState<EmployeeDocumentSummary | null>(null);
  const [checklist, setChecklist] = useState<EmployeeChecklistRow[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<"checklist" | "all" | "requirements">(
    "checklist",
  );
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [employeeFilter, setEmployeeFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | EmployeeDocumentVerificationStatus
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    initialEmployeeId?: number;
    initialType?: string;
    editingDocument?: EmployeeDocumentItem | null;
  }>({ open: false, mode: "create" });

  const [reqModal, setReqModal] = useState<{
    open: boolean;
    mode: "create" | "edit";
    editingRequirement?: EmployeeDocumentRequirementItem | null;
  }>({ open: false, mode: "create" });

  const [previewDoc, setPreviewDoc] = useState<EmployeeDocumentItem | null>(null);
  const [verifyDoc, setVerifyDoc] = useState<EmployeeDocumentItem | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const session = useSession();
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [optsRes, summaryRes, checklistRes, docsRes] = await Promise.all([
        fetchEmployeeDocumentOptions(),
        fetchEmployeeDocumentSummary(),
        fetchEmployeeDocumentChecklist(),
        fetchEmployeeDocuments({ limit: 200 }),
      ]);
      setOptions(optsRes);
      setSummary(summaryRes);
      setChecklist(checklistRes);
      setDocuments(docsRes.items);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load employee documents.",
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const canManageAll = Boolean(options?.canManageAll);
  const canVerify = Boolean(options?.canVerify);
  const activeRequirements = useMemo(() => options?.requirements ?? [], [options]);
  const allRequirements = useMemo(() => options?.allRequirements ?? [], [options]);
  const documentTypes = useMemo(() => options?.documentTypes ?? [], [options]);
  const employees = useMemo(() => options?.employees ?? [], [options]);

  const handleSelfPhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    const validationErr = validateProfilePhotoFile(file);
    if (validationErr) {
      showToast("error", validationErr);
      return;
    }
    setUploadingPhoto(true);
    try {
      await uploadMyAvatar(file);
      showToast("success", "Profile photo updated.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to upload profile photo.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSelfPhotoRemove = async () => {
    if (!session?.user.avatarPath) return;
    setUploadingPhoto(true);
    try {
      await removeMyAvatar();
      showToast("success", "Profile photo removed.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to remove profile photo.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDownload = async (doc: EmployeeDocumentItem) => {
    setBusyId(doc.id);
    try {
      await downloadEmployeeDocumentFile(doc.id, doc.fileName || doc.name);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to download document.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (doc: EmployeeDocumentItem) => {
    if (!window.confirm(`Delete "${doc.name}"?`)) return;
    setBusyId(doc.id);
    try {
      await deleteEmployeeDocumentApi(doc.id);
      showToast("success", "Employee document deleted.");
      await loadData();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete document.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRequirement = async (
    reqItem: EmployeeDocumentRequirementItem,
    patch: { isMandatory?: boolean; isActive?: boolean },
  ) => {
    setBusyId(reqItem.id);
    try {
      await updateDocumentRequirementApi(reqItem.id, patch);
      showToast("success", `Updated "${reqItem.name}".`);
      await loadData();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to update requirement.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRequirement = async (reqItem: EmployeeDocumentRequirementItem) => {
    if (
      !window.confirm(
        `Remove "${reqItem.name}" from the document checklist? Previously uploaded files will remain visible in All Uploaded Documents.`,
      )
    ) {
      return;
    }
    setBusyId(reqItem.id);
    try {
      await deleteDocumentRequirementApi(reqItem.id);
      showToast("success", `Removed "${reqItem.name}" from checklist.`);
      await loadData();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to remove document item.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const filteredChecklist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return checklist;
    return checklist.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        (row.employeeCode && row.employeeCode.toLowerCase().includes(q)) ||
        (row.departmentName && row.departmentName.toLowerCase().includes(q)) ||
        (row.designationTitle && row.designationTitle.toLowerCase().includes(q)),
    );
  }, [checklist, searchQuery]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (employeeFilter !== "ALL" && String(doc.userId) !== employeeFilter) return false;
      if (typeFilter !== "ALL" && doc.type.toUpperCase() !== typeFilter) return false;
      if (statusFilter !== "ALL" && doc.verificationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.type.toLowerCase().includes(q) ||
        documentTypeLabel(doc.type, allRequirements).toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        (doc.fileName && doc.fileName.toLowerCase().includes(q)) ||
        (doc.user?.name && doc.user.name.toLowerCase().includes(q))
      );
    });
  }, [documents, employeeFilter, typeFilter, statusFilter, searchQuery, allRequirements]);

  const selfChecklistRow = checklist[0] ?? null;
  const drawerRow = useMemo(
    () =>
      selectedEmployeeId != null
        ? checklist.find((r) => r.employeeId === selectedEmployeeId) ?? null
        : null,
    [checklist, selectedEmployeeId],
  );

  return (
    <div className="space-y-5 page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">Employee Documents</h1>
          <p className="page-subheading">
            {canManageAll
              ? "Manage the required document checklist, review employee uploads, and verify records."
              : "Upload the documents requested by HR and track verification status."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-xs disabled:opacity-60"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {canManageAll && (
            <button
              type="button"
              onClick={() => setActiveTab("requirements")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === "requirements"
                  ? "border-blue-300 bg-blue-50 text-[#1d61e7]"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Document List ({allRequirements.length})
            </button>
          )}

          {(canCreate || canManageAll) && (
            <button
              type="button"
              onClick={() => setFormState({ open: true, mode: "create" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] transition cursor-pointer shadow-sm shadow-blue-600/20"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Document
            </button>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xs ${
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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Uploads"
          value={summary?.total ?? documents.length}
          subtext={canManageAll ? "Across all employees" : "In your profile"}
          icon={FileCheck2}
          color="blue"
          isActive={activeTab === "all" && statusFilter === "ALL"}
          onClick={() => {
            if (canManageAll) setActiveTab("all");
            setStatusFilter("ALL");
          }}
        />
        <StatCard
          label="Pending Review"
          value={summary?.pending ?? 0}
          subtext="Awaiting verification"
          icon={Clock}
          color="purple"
          isActive={activeTab === "all" && statusFilter === "PENDING"}
          onClick={() => {
            if (canManageAll) setActiveTab("all");
            setStatusFilter("PENDING");
          }}
        />
        <StatCard
          label="Verified"
          value={summary?.verified ?? 0}
          subtext="Approved documents"
          icon={ShieldCheck}
          color="emerald"
          isActive={activeTab === "all" && statusFilter === "VERIFIED"}
          onClick={() => {
            if (canManageAll) setActiveTab("all");
            setStatusFilter("VERIFIED");
          }}
        />
        <StatCard
          label={canManageAll ? "Checklist Complete" : "Needs Re-upload"}
          value={
            canManageAll
              ? `${summary?.employeesComplete ?? 0}/${summary?.totalEmployees ?? 0}`
              : (summary?.rejected ?? 0)
          }
          subtext={
            canManageAll ? "Employees with all required docs" : "Rejected submissions"
          }
          icon={canManageAll ? FolderCheck : XCircle}
          color="sky"
          isActive={canManageAll ? activeTab === "checklist" : statusFilter === "REJECTED"}
          onClick={() => {
            if (canManageAll) setActiveTab("checklist");
            else setStatusFilter("REJECTED");
          }}
        />
      </div>

      {/* Employee Self-Service: Profile Photo Card */}
      {!canManageAll && session?.user && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar
              name={session.user.name}
              seed={session.user.id}
              src={session.user.avatarPath}
              size={56}
              className="ring-2 ring-slate-100"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Profile Photo</h2>
                {session.user.avatarPath && (
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Uploaded
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {session.user.avatarPath
                  ? "Visible on your employee profile and portal header."
                  : "Upload your profile photo (JPG, PNG, or WEBP up to 5 MB)."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void handleSelfPhotoUpload(file);
              }}
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] transition cursor-pointer shadow-xs disabled:opacity-60"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              {session.user.avatarPath ? "Change Photo" : "Upload Photo"}
            </button>
            {session.user.avatarPath && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => void handleSelfPhotoRemove()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>
      )}

      {/* Employee Self-Service: Clean Vertical Requested Documents Checklist */}
      {!canManageAll && selfChecklistRow && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Required Documents Checklist
              </h2>
              <p className="text-xs text-slate-500">
                {selfChecklistRow.mandatoryCompleted} of {selfChecklistRow.mandatoryTotal} mandatory uploaded ({selfChecklistRow.mandatoryVerified} verified)
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-32 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1d61e7] transition-all"
                  style={{
                    width: `${
                      selfChecklistRow.mandatoryTotal > 0
                        ? Math.round(
                            (selfChecklistRow.mandatoryCompleted /
                              selfChecklistRow.mandatoryTotal) *
                              100,
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span className="text-xs font-bold text-slate-700">
                {selfChecklistRow.mandatoryTotal > 0
                  ? `${Math.round(
                      (selfChecklistRow.mandatoryCompleted /
                        selfChecklistRow.mandatoryTotal) *
                        100,
                    )}%`
                  : "—"}
              </span>
            </div>
          </div>

          {activeRequirements.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No required documents configured by Admin yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeRequirements.map((reqItem) => {
                const slot = selfChecklistRow.checklist[reqItem.code];
                const matchDoc = slot
                  ? documents.find((d) => d.id === slot.documentId) ?? null
                  : null;
                const statusMeta = slot
                  ? EMPLOYEE_DOC_STATUS_CONFIG[slot.verificationStatus]
                  : null;

                return (
                  <div
                    key={reqItem.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                          slot?.verificationStatus === "VERIFIED"
                            ? "bg-emerald-50 text-emerald-600"
                            : slot?.verificationStatus === "REJECTED"
                              ? "bg-rose-50 text-rose-600"
                              : slot
                                ? "bg-amber-50 text-amber-600"
                                : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {reqItem.name}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              reqItem.isMandatory
                                ? "bg-rose-50 text-rose-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {reqItem.isMandatory ? "Required" : "Optional"}
                          </span>
                          {statusMeta && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {matchDoc
                            ? `${matchDoc.fileName || matchDoc.name}${
                                matchDoc.fileSize
                                  ? ` • ${formatDocumentSize(matchDoc.fileSize)}`
                                  : ""
                              }`
                            : reqItem.description || "Upload a clear PDF or image scan"}
                        </p>
                        {slot?.rejectionReason && (
                          <p className="text-[11px] text-rose-600 mt-0.5">
                            Reason: {slot.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {matchDoc ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(matchDoc)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(matchDoc)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Download
                          </button>
                          {matchDoc.verificationStatus !== "VERIFIED" && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormState({
                                  open: true,
                                  mode: "edit",
                                  editingDocument: matchDoc,
                                })
                              }
                              className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                            >
                              Replace
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setFormState({
                              open: true,
                              mode: "create",
                              initialType: reqItem.code,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Upload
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

      {/* Main Workspace Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {canManageAll ? (
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 self-start">
                <button
                  type="button"
                  onClick={() => setActiveTab("checklist")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "checklist"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Employees
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {checklist.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "all"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  All Documents
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {documents.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("requirements")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "requirements"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  Document List
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {allRequirements.length}
                  </span>
                </button>
              </div>
            ) : (
              <div className="text-sm font-bold text-slate-900">
                All My Uploads ({filteredDocs.length})
              </div>
            )}

            {activeTab !== "requirements" && (
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    canManageAll && activeTab === "checklist"
                      ? "Search employee or department..."
                      : "Search title, ref no, file..."
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition"
                />
              </div>
            )}
          </div>

          {/* Secondary Filters for All Documents */}
          {(!canManageAll || activeTab === "all") && (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                {canManageAll && (
                  <select
                    value={employeeFilter}
                    onChange={(e) => setEmployeeFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-blue-500"
                  >
                    <option value="ALL">All Employees</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="ALL">All Document Types</option>
                  {documentTypes.map((docType) => (
                    <option key={docType} value={docType}>
                      {documentTypeLabel(docType, allRequirements)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(["ALL", "PENDING", "VERIFIED", "REJECTED"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      statusFilter === st
                        ? "bg-blue-50 text-[#1d61e7] border border-blue-200"
                        : "text-slate-500 hover:bg-slate-100 border border-transparent"
                    }`}
                  >
                    {st === "ALL" ? "All Status" : EMPLOYEE_DOC_STATUS_CONFIG[st].label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* VIEW 1: CLEAN EMPLOYEES TABLE (Admin/HR — opens Drawer on click) */}
        {canManageAll && activeTab === "checklist" && (
          <>
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
                <p className="text-xs font-medium">Loading employees...</p>
              </div>
            ) : filteredChecklist.length === 0 ? (
              <div className="py-16 px-4 text-center space-y-2">
                <Users className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">No employees found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                      <th className="py-3 px-5">Employee</th>
                      <th className="py-3 px-4">Role & Department</th>
                      <th className="py-3 px-4 w-56">Checklist Progress</th>
                      <th className="py-3 px-4">Verification Summary</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredChecklist.map((row) => {
                      const initials = row.name
                        .split(" ")
                        .map((p) => p[0])
                        .filter(Boolean)
                        .slice(0, 2)
                        .join("")
                        .toUpperCase();
                      const pct =
                        row.mandatoryTotal > 0
                          ? Math.round((row.mandatoryCompleted / row.mandatoryTotal) * 100)
                          : 0;
                      const empDocs = documents.filter((d) => d.userId === row.employeeId);
                      const pendingCount = empDocs.filter(
                        (d) => d.verificationStatus === "PENDING",
                      ).length;
                      const rejectedCount = empDocs.filter(
                        (d) => d.verificationStatus === "REJECTED",
                      ).length;

                      return (
                        <tr
                          key={row.employeeId}
                          onClick={() => setSelectedEmployeeId(row.employeeId)}
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="h-9 w-9 rounded-full bg-[#1d61e7]/10 text-[#1d61e7] font-bold text-xs flex items-center justify-center shrink-0">
                                {initials || "E"}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">
                                  {row.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {row.employeeCode ? `${row.employeeCode} • ` : ""}
                                  {row.email}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-800">
                              {row.designationTitle ||
                                (row.roleName ? roleLabel(row.roleName) : "—")}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {row.departmentName || "No department"}
                            </p>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-semibold">
                                <span className="text-slate-700">
                                  {row.mandatoryCompleted}/{row.mandatoryTotal} mandatory
                                </span>
                                <span className="text-slate-400">
                                  {row.totalDocuments} total
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    pct === 100 ? "bg-emerald-500" : "bg-[#1d61e7]"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {row.totalDocuments === 0 ? (
                                <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                                  No uploads yet
                                </span>
                              ) : (
                                <>
                                  {row.mandatoryVerified === row.mandatoryTotal &&
                                  row.mandatoryTotal > 0 ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                      All Verified
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                      {row.mandatoryVerified} verified
                                    </span>
                                  )}
                                  {pendingCount > 0 && (
                                    <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                                      {pendingCount} pending
                                    </span>
                                  )}
                                  {rejectedCount > 0 && (
                                    <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                      {rejectedCount} rejected
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </td>

                          <td
                            className="py-3.5 px-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setFormState({
                                    open: true,
                                    mode: "create",
                                    initialEmployeeId: row.employeeId,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-[#1d61e7] hover:bg-blue-50/40 cursor-pointer"
                              >
                                <Upload className="w-3 h-3" />
                                Upload
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedEmployeeId(row.employeeId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-200/80 cursor-pointer"
                              >
                                Manage Docs
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* VIEW 2: ALL UPLOADED DOCUMENTS TABLE */}
        {(!canManageAll || activeTab === "all") && (
          <>
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
                <p className="text-xs font-medium">Loading documents...</p>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="py-16 px-4 text-center space-y-3">
                <FileCheck2 className="w-8 h-8 text-slate-300 mx-auto" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {documents.length === 0
                      ? "No employee documents uploaded yet"
                      : "No documents match your filter"}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload KYC, qualification, or onboarding files to store them securely.
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                      <th className="py-3 px-5">Document</th>
                      {canManageAll && <th className="py-3 px-4">Employee</th>}
                      <th className="py-3 px-4">File Details</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDocs.map((doc) => {
                      const statusMeta = EMPLOYEE_DOC_STATUS_CONFIG[doc.verificationStatus];
                      const isBusy = busyId === doc.id;
                      const allowEditRow =
                        canManageAll ||
                        canEdit ||
                        doc.verificationStatus !== "VERIFIED";
                      const allowDeleteRow =
                        canManageAll ||
                        canDelete ||
                        doc.verificationStatus !== "VERIFIED";

                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-5">
                            <div className="flex items-start gap-3">
                              <div className="mt-0.5 h-8 w-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">{doc.name}</p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span className="text-[11px] text-slate-500">
                                    {documentTypeLabel(doc.type, allRequirements)}
                                  </span>
                                  {doc.documentNumber && (
                                    <span className="font-mono text-[11px] text-slate-400">
                                      • {doc.documentNumber}
                                    </span>
                                  )}
                                </div>
                                {doc.rejectionReason && (
                                  <p className="text-[11px] text-rose-600 mt-0.5">
                                    {doc.rejectionReason}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {canManageAll && (
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-slate-900">
                                {doc.user?.name || "—"}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {doc.user?.employeeCode || doc.user?.email || ""}
                              </p>
                            </td>
                          )}

                          <td className="py-3.5 px-4">
                            <p className="text-slate-800 truncate max-w-[200px]">
                              {doc.fileName || "—"}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatDocumentSize(doc.fileSize)}
                              {doc.expiresAt
                                ? ` • Exp ${formatDocumentDate(doc.expiresAt)}`
                                : doc.issuedAt
                                  ? ` • Issued ${formatDocumentDate(doc.issuedAt)}`
                                  : ""}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                            {doc.verifiedBy && (
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                by {doc.verifiedBy.name}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-5">
                            <div className="flex items-center justify-end gap-1">
                              {doc.hasFile && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(doc)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                                    title="Preview"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleDownload(doc)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#1d61e7] hover:bg-blue-50 transition cursor-pointer disabled:opacity-50"
                                    title="Download"
                                  >
                                    {isBusy ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Download className="w-4 h-4" />
                                    )}
                                  </button>
                                </>
                              )}

                              {canVerify && (
                                <button
                                  type="button"
                                  onClick={() => setVerifyDoc(doc)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                                  title="Verify / Reject"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}

                              {allowEditRow && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFormState({
                                      open: true,
                                      mode: "edit",
                                      editingDocument: doc,
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                                  title="Edit / Replace"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}

                              {allowDeleteRow && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(doc)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* VIEW 3: DOCUMENT LIST SETUP (Admin) */}
        {canManageAll && activeTab === "requirements" && (
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Required Employee Document List
                </h3>
                <p className="text-xs text-slate-500">
                  Active items below appear on the Employee Self-Service portal and each employee’s checklist.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReqModal({ open: true, mode: "create" })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Document Item
              </button>
            </div>

            {allRequirements.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-2">
                <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  No documents in the checklist yet
                </p>
                <p className="text-xs text-slate-500">
                  Add items like Aadhaar Card, PAN Card, Passport, or Signed NDA.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {allRequirements.map((reqItem, index) => {
                  const isBusy = busyId === reqItem.id;
                  return (
                    <div
                      key={reqItem.id}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="h-6 w-6 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">{reqItem.name}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {reqItem.description || "No description provided"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleToggleRequirement(reqItem, {
                              isMandatory: !reqItem.isMandatory,
                            })
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                            reqItem.isMandatory
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                          }`}
                        >
                          {reqItem.isMandatory ? "Mandatory" : "Optional"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleToggleRequirement(reqItem, {
                              isActive: !reqItem.isActive,
                            })
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                            reqItem.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-zinc-200 bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {reqItem.isActive ? "Active" : "Hidden"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setReqModal({
                              open: true,
                              mode: "edit",
                              editingRequirement: reqItem,
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteRequirement(reqItem)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                          title="Remove from list"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Employee Documents Slide-Over Drawer (Admin) */}
      <EmployeeDrawer
        row={drawerRow}
        requirements={activeRequirements}
        documents={documents}
        canVerify={canVerify}
        canEdit={canManageAll || canEdit}
        canDelete={canManageAll || canDelete}
        busyId={busyId}
        onClose={() => setSelectedEmployeeId(null)}
        onUpload={(employeeId, initialType) =>
          setFormState({
            open: true,
            mode: "create",
            initialEmployeeId: employeeId,
            initialType,
          })
        }
        onEdit={(doc) =>
          setFormState({ open: true, mode: "edit", editingDocument: doc })
        }
        onPreview={(doc) => setPreviewDoc(doc)}
        onDownload={(doc) => void handleDownload(doc)}
        onVerify={(doc) => setVerifyDoc(doc)}
        onDelete={(doc) => void handleDelete(doc)}
      />

      {/* Modals */}
      <DocumentRequirementFormModal
        open={reqModal.open}
        mode={reqModal.mode}
        editingRequirement={reqModal.editingRequirement}
        onClose={() => setReqModal({ open: false, mode: "create" })}
        onSaved={(saved, isEdit) => {
          showToast(
            "success",
            isEdit
              ? `Updated "${saved.name}".`
              : `Added "${saved.name}" to employee document list.`,
          );
          void loadData();
        }}
      />

      <EmployeeDocumentFormModal
        open={formState.open}
        mode={formState.mode}
        canManageAll={canManageAll}
        employees={employees}
        documentTypes={documentTypes}
        requirements={allRequirements}
        initialEmployeeId={formState.initialEmployeeId}
        initialType={formState.initialType}
        editingDocument={formState.editingDocument}
        onClose={() => setFormState({ open: false, mode: "create" })}
        onSaved={(_saved, isEdit) => {
          showToast("success", isEdit ? "Document updated." : "Document uploaded.");
          void loadData();
        }}
      />

      <EmployeeDocumentPreviewModal
        document={previewDoc}
        requirements={allRequirements}
        onClose={() => setPreviewDoc(null)}
        onDownload={(doc) => void handleDownload(doc)}
      />

      <EmployeeDocumentVerifyModal
        document={verifyDoc}
        onClose={() => setVerifyDoc(null)}
        onVerified={(updated) => {
          showToast(
            "success",
            `Document marked as ${EMPLOYEE_DOC_STATUS_CONFIG[updated.verificationStatus].label}.`,
          );
          void loadData();
        }}
      />
    </div>
  );
}
