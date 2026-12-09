import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import {
  EMPLOYEE_DOC_STATUS_CONFIG,
  createDocumentRequirementApi,
  documentTypeLabel,
  fetchEmployeeDocumentPreviewBlob,
  formatDocumentDate,
  formatDocumentSize,
  updateDocumentRequirementApi,
  updateEmployeeDocument,
  uploadEmployeeDocument,
  verifyEmployeeDocumentApi,
} from "../../lib/employeeDocuments";
import type {
  EmployeeDocumentEmployeeOption,
  EmployeeDocumentItem,
  EmployeeDocumentRequirementItem,
  EmployeeDocumentVerificationStatus,
} from "../../types/employeeDocument";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelCls = "block text-[11px] font-semibold text-slate-600 mb-1";

export function DocumentRequirementFormModal({
  open,
  mode,
  editingRequirement,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: "create" | "edit";
  editingRequirement?: EmployeeDocumentRequirementItem | null;
  onClose: () => void;
  onSaved: (saved: EmployeeDocumentRequirementItem, isEdit: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isMandatory, setIsMandatory] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === "edit" && editingRequirement) {
      setName(editingRequirement.name);
      setDescription(editingRequirement.description || "");
      setIsMandatory(editingRequirement.isMandatory);
      setIsActive(editingRequirement.isActive);
    } else {
      setName("");
      setDescription("");
      setIsMandatory(true);
      setIsActive(true);
    }
  }, [open, mode, editingRequirement]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Please enter a document name.");
      return;
    }

    setSaving(true);
    try {
      const saved =
        mode === "edit" && editingRequirement
          ? await updateDocumentRequirementApi(editingRequirement.id, {
              name: name.trim(),
              description: description.trim() || null,
              isMandatory,
              isActive,
            })
          : await createDocumentRequirementApi({
              name: name.trim(),
              description: description.trim() || null,
              isMandatory,
              isActive,
            });
      onSaved(saved, mode === "edit");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save document item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {mode === "edit" ? "Edit Document Requirement" : "Add Document to Checklist"}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Visible on both the Admin panel and Employee Self-Service portal
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className={labelCls}>Document Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Passport, 10th Marksheet, Police Verification"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Instructions / Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Upload a clear scan or PDF of both sides"
              className={inputCls}
            />
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="rounded border-slate-300 text-[#1d61e7]"
              />
              Mandatory for employees
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-[#1d61e7]"
              />
              Active (show in portal)
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === "edit" ? "Save Changes" : "Add to List"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EmployeeDocumentFormModal({
  open,
  mode,
  canManageAll,
  employees,
  documentTypes,
  requirements,
  initialEmployeeId,
  initialType,
  editingDocument,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: "create" | "edit";
  canManageAll: boolean;
  employees: EmployeeDocumentEmployeeOption[];
  documentTypes: string[];
  requirements?: EmployeeDocumentRequirementItem[];
  initialEmployeeId?: number;
  initialType?: string;
  editingDocument?: EmployeeDocumentItem | null;
  onClose: () => void;
  onSaved: (saved: EmployeeDocumentItem, isEdit: boolean) => void;
}) {
  const [userId, setUserId] = useState<string>("");
  const [type, setType] = useState<string>("AADHAR");
  const [name, setName] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState<string>("");
  const [issuedAt, setIssuedAt] = useState<string>("");
  const [expiresAt, setExpiresAt] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFile(null);

    if (mode === "edit" && editingDocument) {
      setUserId(String(editingDocument.userId));
      setType(editingDocument.type);
      setName(editingDocument.name);
      setDocumentNumber(editingDocument.documentNumber || "");
      setIssuedAt(editingDocument.issuedAt ? editingDocument.issuedAt.slice(0, 10) : "");
      setExpiresAt(editingDocument.expiresAt ? editingDocument.expiresAt.slice(0, 10) : "");
      setNotes(editingDocument.notes || "");
    } else {
      const defaultType = initialType || documentTypes[0] || "OTHER";
      const defaultEmpId =
        initialEmployeeId ?? (employees.length === 1 ? employees[0].id : undefined);
      setUserId(defaultEmpId ? String(defaultEmpId) : "");
      setType(defaultType);
      setName(documentTypeLabel(defaultType, requirements));
      setDocumentNumber("");
      setIssuedAt("");
      setExpiresAt("");
      setNotes("");
    }
  }, [
    open,
    mode,
    editingDocument,
    initialEmployeeId,
    initialType,
    documentTypes,
    requirements,
    employees,
  ]);

  if (!open) return null;

  const selectedReq = requirements?.find(
    (r) => r.code.toUpperCase() === type.toUpperCase(),
  );

  const handleTypeChange = (nextType: string) => {
    const prevLabel = documentTypeLabel(type, requirements);
    setType(nextType);
    if (!name.trim() || name.trim() === prevLabel) {
      setName(documentTypeLabel(nextType, requirements));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "create" && canManageAll && !userId) {
      setError("Please select an employee.");
      return;
    }
    if (!type.trim()) {
      setError("Please select a document type.");
      return;
    }
    if (!name.trim()) {
      setError("Please enter a document title.");
      return;
    }
    if (mode === "create" && !file) {
      setError("Please choose a file to upload.");
      return;
    }

    setSaving(true);
    try {
      const saved =
        mode === "edit" && editingDocument
          ? await updateEmployeeDocument(editingDocument.id, {
              type,
              name: name.trim(),
              documentNumber: documentNumber.trim(),
              issuedAt,
              expiresAt,
              notes: notes.trim(),
              file,
            })
          : await uploadEmployeeDocument({
              userId: userId ? Number(userId) : undefined,
              type,
              name: name.trim(),
              documentNumber: documentNumber.trim() || undefined,
              issuedAt: issuedAt || undefined,
              expiresAt: expiresAt || undefined,
              notes: notes.trim() || undefined,
              file: file!,
            });

      onSaved(saved, mode === "edit");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save document.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {mode === "edit" ? "Update Employee Document" : "Upload Employee Document"}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Stored securely in the database • PDF, JPG, PNG, WebP, DOC/DOCX (max 10 MB)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-3.5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {canManageAll && mode === "create" && !initialEmployeeId && (
            <div>
              <label className={labelCls}>Employee *</label>
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className={inputCls}
              >
                <option value="">-- Select Employee --</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.name}
                    {emp.employeeCode ? ` (${emp.employeeCode})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Document Type *</label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value)}
                className={inputCls}
              >
                {documentTypes.map((docType) => (
                  <option key={docType} value={docType}>
                    {documentTypeLabel(docType, requirements)}
                  </option>
                ))}
              </select>
              {selectedReq?.description && (
                <p className="text-[10px] text-slate-500 mt-1">{selectedReq.description}</p>
              )}
            </div>

            <div>
              <label className={labelCls}>Document Title *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aadhaar Card Front & Back"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Document / Reference No.</label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="Optional ID / ref number"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Issued Date</label>
              <input
                type="date"
                value={issuedAt}
                onChange={(e) => setIssuedAt(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Expiry Date</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>
                {mode === "edit" ? "Replace File (optional)" : "Document File *"}
              </label>
              <label className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3.5 py-3 hover:border-blue-400 hover:bg-blue-50/40 transition cursor-pointer">
                <div className="h-9 w-9 rounded-lg bg-blue-50 text-[#1d61e7] flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {file
                      ? file.name
                      : mode === "edit" && editingDocument?.fileName
                        ? `Current: ${editingDocument.fileName}`
                        : "Click to select PDF, image, or Word document"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {file
                      ? formatDocumentSize(file.size)
                      : "Max 10 MB • Replacing a file resets verification to Pending"}
                  </p>
                </div>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === "edit" ? "Save Changes" : "Upload Document"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EmployeeDocumentPreviewModal({
  document,
  requirements,
  onClose,
  onDownload,
}: {
  document: EmployeeDocumentItem | null;
  requirements?: EmployeeDocumentRequirementItem[];
  onClose: () => void;
  onDownload: (doc: EmployeeDocumentItem) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!document) return;
    let active = true;
    let currentUrl: string | null = null;

    async function load() {
      setLoading(true);
      setError(null);
      setBlobUrl(null);
      try {
        const res = await fetchEmployeeDocumentPreviewBlob(document!.id);
        if (!active) {
          window.URL.revokeObjectURL(res.url);
          return;
        }
        currentUrl = res.url;
        setBlobUrl(res.url);
        setMimeType(res.mimeType);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load preview.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      if (currentUrl) window.URL.revokeObjectURL(currentUrl);
    };
  }, [document]);

  if (!document) return null;

  const isImage = mimeType.startsWith("image/");
  const isPdf = mimeType.includes("pdf");
  const statusMeta = EMPLOYEE_DOC_STATUS_CONFIG[document.verificationStatus];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {document.name}
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {document.user?.name || "Employee"} •{" "}
              {documentTypeLabel(document.type, requirements)}
              {document.documentNumber ? ` • Ref: ${document.documentNumber}` : ""}
              {document.fileSize ? ` • ${formatDocumentSize(document.fileSize)}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(document)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 min-h-[380px] flex flex-col items-center justify-center">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-500 py-16">
              <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
              <p className="text-xs font-medium">Loading document preview...</p>
            </div>
          ) : error ? (
            <div className="text-center space-y-2 py-12">
              <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
              <p className="text-xs font-semibold text-rose-700">{error}</p>
            </div>
          ) : blobUrl && isImage ? (
            <img
              src={blobUrl}
              alt={document.name}
              className="max-h-[70vh] w-auto rounded-lg border border-slate-200 bg-white shadow-sm object-contain"
            />
          ) : blobUrl && isPdf ? (
            <iframe
              src={blobUrl}
              title={document.name}
              className="w-full h-[70vh] rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <div className="text-center space-y-3 py-12">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Preview not available for this file type
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Click Download above to open {document.fileName || "the document"}.
                </p>
              </div>
            </div>
          )}
        </div>

        {(document.rejectionReason || document.notes || document.issuedAt || document.expiresAt) && (
          <div className="px-5 py-3 bg-white border-t border-slate-200 text-xs text-slate-600 flex flex-wrap gap-x-6 gap-y-1">
            {document.issuedAt && (
              <span>
                <strong>Issued:</strong> {formatDocumentDate(document.issuedAt)}
              </span>
            )}
            {document.expiresAt && (
              <span>
                <strong>Expires:</strong> {formatDocumentDate(document.expiresAt)}
              </span>
            )}
            {document.notes && (
              <span>
                <strong>Notes:</strong> {document.notes}
              </span>
            )}
            {document.rejectionReason && (
              <span className="text-rose-700">
                <strong>Rejection Reason:</strong> {document.rejectionReason}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function EmployeeDocumentVerifyModal({
  document,
  onClose,
  onVerified,
}: {
  document: EmployeeDocumentItem | null;
  onClose: () => void;
  onVerified: (updated: EmployeeDocumentItem) => void;
}) {
  const [status, setStatus] = useState<EmployeeDocumentVerificationStatus>("VERIFIED");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!document) return;
    setStatus(document.verificationStatus === "REJECTED" ? "REJECTED" : "VERIFIED");
    setReason(document.rejectionReason || "");
    setError(null);
  }, [document]);

  if (!document) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (status === "REJECTED" && !reason.trim()) {
      setError("Please enter a reason for rejecting this document.");
      return;
    }

    setSaving(true);
    try {
      const updated = await verifyEmployeeDocumentApi(
        document.id,
        status,
        status === "REJECTED" ? reason.trim() : undefined,
      );
      onVerified(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update verification.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Verify Employee Document</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {document.user?.name} • {document.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setStatus("VERIFIED")}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                status === "VERIFIED"
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              Verify
            </button>
            <button
              type="button"
              onClick={() => setStatus("REJECTED")}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                status === "REJECTED"
                  ? "border-rose-500 bg-rose-50 text-rose-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <XCircle className="w-4 h-4" />
              Reject
            </button>
          </div>

          {status === "REJECTED" && (
            <div>
              <label className={labelCls}>Rejection Reason *</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain what needs to be re-uploaded (e.g. blurry scan, wrong document)..."
                className={inputCls}
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                status === "REJECTED"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {status === "REJECTED" ? "Confirm Reject" : "Confirm Verify"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
