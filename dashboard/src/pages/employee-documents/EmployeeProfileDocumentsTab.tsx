import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  EMPLOYEE_DOC_STATUS_CONFIG,
  deleteEmployeeDocumentApi,
  documentTypeLabel,
  downloadEmployeeDocumentFile,
  fetchEmployeeDocumentOptions,
  fetchEmployeeDocuments,
  formatDocumentDate,
  formatDocumentSize,
} from "../../lib/employeeDocuments";
import {
  EmployeeDocumentFormModal,
  EmployeeDocumentPreviewModal,
  EmployeeDocumentVerifyModal,
} from "./EmployeeDocumentModals";
import type {
  EmployeeDocumentItem,
  EmployeeDocumentOptionsResponse,
} from "../../types/employeeDocument";

export default function EmployeeProfileDocumentsTab({
  userId,
  employeeName,
}: {
  userId: number;
  employeeName: string;
}) {
  const [options, setOptions] = useState<EmployeeDocumentOptionsResponse | null>(null);
  const [docs, setDocs] = useState<EmployeeDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    editingDocument?: EmployeeDocumentItem | null;
  }>({ open: false, mode: "create" });
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocumentItem | null>(null);
  const [verifyDoc, setVerifyDoc] = useState<EmployeeDocumentItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [opts, listRes] = await Promise.all([
        fetchEmployeeDocumentOptions(),
        fetchEmployeeDocuments({ userId, limit: 100 }),
      ]);
      setOptions(opts);
      setDocs(listRes.items);
    } catch (err) {
      setMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load documents.",
      });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDownload = async (doc: EmployeeDocumentItem) => {
    setBusyId(doc.id);
    try {
      await downloadEmployeeDocumentFile(doc.id, doc.fileName || doc.name);
    } catch (err) {
      setMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Download failed.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (doc: EmployeeDocumentItem) => {
    if (!window.confirm(`Delete "${doc.name}"?`)) return;
    setBusyId(doc.id);
    try {
      await deleteEmployeeDocumentApi(doc.id);
      setMsg({ type: "success", text: "Document deleted." });
      await load();
    } catch (err) {
      setMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Delete failed.",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Documents for {employeeName}
          </h2>
          <p className="text-xs text-slate-500">
            Upload, verify, preview, or download KYC and onboarding documents.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormState({ open: true, mode: "create" })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          <Upload size={15} />
          Upload Document
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            msg.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 size={18} className="animate-spin text-blue-600" />
          Loading employee documents...
        </div>
      ) : docs.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
          <FileCheck2 size={28} className="mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No documents uploaded yet</p>
          <p className="text-xs text-slate-500">
            Click Upload Document to add Aadhaar, PAN, Bank Proof, Resume, or Contracts.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-2.5 px-4">Document</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">File</th>
                <th className="py-2.5 px-4">Issued / Expiry</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {docs.map((doc) => {
                const statusMeta = EMPLOYEE_DOC_STATUS_CONFIG[doc.verificationStatus];
                const isBusy = busyId === doc.id;
                return (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{doc.name}</div>
                      {doc.documentNumber && (
                        <div className="font-mono text-[11px] text-slate-500">
                          Ref: {doc.documentNumber}
                        </div>
                      )}
                      {doc.rejectionReason && (
                        <div className="text-[11px] text-rose-600 mt-0.5">
                          {doc.rejectionReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {documentTypeLabel(doc.type, options?.allRequirements)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="truncate max-w-[180px] text-slate-800">
                        {doc.fileName || "—"}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {formatDocumentSize(doc.fileSize)}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[11px] text-slate-600">
                      {doc.issuedAt || doc.expiresAt ? (
                        <>
                          {doc.issuedAt && <div>Issued: {formatDocumentDate(doc.issuedAt)}</div>}
                          {doc.expiresAt && (
                            <div className="text-slate-400">
                              Exp: {formatDocumentDate(doc.expiresAt)}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        {doc.hasFile && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                              title="Preview"
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDownload(doc)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer disabled:opacity-50"
                              title="Download"
                            >
                              <Download size={15} />
                            </button>
                          </>
                        )}
                        {options?.canVerify && (
                          <button
                            type="button"
                            onClick={() => setVerifyDoc(doc)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            title="Verify / Reject"
                          >
                            <CheckCircle2 size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setFormState({ open: true, mode: "edit", editingDocument: doc })
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          title="Edit / Replace"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(doc)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                          title="Delete"
                        >
                          <Trash2 size={15} />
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

      <EmployeeDocumentFormModal
        open={formState.open}
        mode={formState.mode}
        canManageAll={Boolean(options?.canManageAll)}
        employees={options?.employees ?? []}
        documentTypes={options?.documentTypes ?? []}
        requirements={options?.allRequirements ?? []}
        initialEmployeeId={userId}
        editingDocument={formState.editingDocument}
        onClose={() => setFormState({ open: false, mode: "create" })}
        onSaved={(_saved, isEdit) => {
          setMsg({
            type: "success",
            text: isEdit ? "Document updated." : "Document uploaded.",
          });
          void load();
        }}
      />

      <EmployeeDocumentPreviewModal
        document={previewDoc}
        requirements={options?.allRequirements ?? []}
        onClose={() => setPreviewDoc(null)}
        onDownload={(doc) => void handleDownload(doc)}
      />

      <EmployeeDocumentVerifyModal
        document={verifyDoc}
        onClose={() => setVerifyDoc(null)}
        onVerified={(updated) => {
          setMsg({
            type: "success",
            text: `Document marked as ${EMPLOYEE_DOC_STATUS_CONFIG[updated.verificationStatus].label}.`,
          });
          void load();
        }}
      />
    </div>
  );
}
