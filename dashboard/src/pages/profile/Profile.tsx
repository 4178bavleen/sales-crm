import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  CircleCheck,
  Clock,
  IdCard,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import type { UserProfile } from "../../types/profile";
import { fetchProfile, removeMyAvatar, uploadMyAvatar, validateProfilePhotoFile } from "../../lib/profile";
import { roleLabel } from "../../lib/users";
import { ApiError } from "../../lib/api";
import Avatar from "../../components/ui/Avatar";

/** Absolute date, for User.createdAt ("member since"). */
function formatDate(value: string) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Absolute date + time, for User.updatedAt. */
function formatDateTime(value: string) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * The signed-in user's profile, including self-service profile photo upload.
 */
export default function Profile() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchProfile()
      .then((data) => {
        if (cancelled) return;
        setProfile(data);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "Could not load your profile.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePhotoSelected = async (file: File | undefined) => {
    if (!file) return;
    const validationErr = validateProfilePhotoFile(file);
    if (validationErr) {
      setPhotoFeedback({ type: "error", message: validationErr });
      return;
    }

    setUploadingPhoto(true);
    setPhotoFeedback(null);
    try {
      const updated = await uploadMyAvatar(file);
      setProfile(updated);
      setPhotoFeedback({
        type: "success",
        message: "Profile photo updated successfully.",
      });
    } catch (error) {
      setPhotoFeedback({
        type: "error",
        message:
          error instanceof ApiError
            ? error.message
            : "Failed to upload profile photo.",
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!profile?.avatarPath) return;
    setUploadingPhoto(true);
    setPhotoFeedback(null);
    try {
      const updated = await removeMyAvatar();
      setProfile(updated);
      setPhotoFeedback({
        type: "success",
        message: "Profile photo removed.",
      });
    } catch (error) {
      setPhotoFeedback({
        type: "error",
        message:
          error instanceof ApiError
            ? error.message
            : "Failed to remove profile photo.",
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-2 text-sm text-slate-500">
        <Loader2 size={16} className="animate-spin" />
        Loading your profile…
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{loadError || "Could not load your profile."}</span>
        </div>
      </div>
    );
  }

  const emp = profile.employeeProfile;
  const hasPhoto = Boolean(profile.avatarPath);

  return (
    <div className="mx-auto max-w-5xl">
      {/* Page header */}
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Profile</h1>
        <p className="mt-1 text-xs text-slate-600">
          Your employee profile details and photo.
        </p>
      </header>

      {/* Photo feedback banner */}
      {photoFeedback && (
        <div
          role={photoFeedback.type === "error" ? "alert" : "status"}
          className={`mt-4 flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            photoFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {photoFeedback.type === "success" ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertCircle size={15} className="shrink-0" />
            )}
            {photoFeedback.message}
          </span>
          <button
            type="button"
            onClick={() => setPhotoFeedback(null)}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Identity card */}
      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-r from-indigo-600 via-indigo-700 to-indigo-600 shadow-sm">
        <div className="px-5 pb-5 pt-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-4">
              <div className="relative">
                <Avatar
                  name={profile.name}
                  seed={profile.id}
                  src={profile.avatarPath}
                  size={72}
                  className="ring-4 ring-white shadow-md"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  title={hasPhoto ? "Change profile photo" : "Upload profile photo"}
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {uploadingPhoto ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Camera size={12} />
                  )}
                </button>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-white drop-shadow-sm">
                    {profile.name || "Unnamed user"}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded bg-white/25 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                    <CircleCheck size={11} />
                    {profile.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-indigo-50">
                  {emp?.designationTitle ||
                    (profile.role ? roleLabel(profile.role) : "No role assigned")}
                  {emp?.departmentName ? ` · ${emp.departmentName}` : ""}
                </p>
                <a
                  href={`mailto:${profile.email}`}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-indigo-50 hover:text-white"
                >
                  <Mail size={13} className="text-indigo-100" />
                  {profile.email}
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void handlePhotoSelected(file);
                }}
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50 disabled:opacity-60 cursor-pointer"
              >
                {uploadingPhoto ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Upload size={14} />
                )}
                {hasPhoto ? "Change Photo" : "Upload Photo"}
              </button>
              {hasPhoto && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => void handleRemovePhoto()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/15 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              )}
            </div>
          </div>
          <p className="mt-3 text-[11px] text-indigo-100/90">
            Accepted formats: JPG, PNG, or WEBP up to 5 MB.
          </p>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        {/* Personal information */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
          <div className="flex items-center gap-2">
            <UserRound size={16} className="text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-800">
              Personal information
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Account details are managed by your administrator; you can update your profile photo above.
          </p>

          <dl className="mt-4 space-y-3">
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
              <UserRound size={15} className="mt-0.5 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">Name</dt>
                <dd className="mt-0.5 text-sm text-slate-700">
                  {profile.name || "—"}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
              <Phone size={15} className="mt-0.5 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">Phone</dt>
                <dd className="mt-0.5 text-sm text-slate-700">
                  {profile.phone || "Not set"}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
              <Mail size={15} className="mt-0.5 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">Email</dt>
                <dd className="mt-0.5 break-words text-sm text-slate-700">
                  {profile.email}
                </dd>
              </div>
            </div>
            {(emp?.employeeCode || emp?.departmentName || emp?.designationTitle || emp?.workLocation) && (
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                {emp.employeeCode && (
                  <div className="flex items-start gap-3">
                    <IdCard size={15} className="mt-0.5 text-slate-400" />
                    <div className="min-w-0">
                      <dt className="text-[11px] text-slate-400">Employee Code</dt>
                      <dd className="mt-0.5 text-sm font-mono text-slate-700">
                        {emp.employeeCode}
                      </dd>
                    </div>
                  </div>
                )}
                {emp.departmentName && (
                  <div className="flex items-start gap-3">
                    <Building2 size={15} className="mt-0.5 text-slate-400" />
                    <div className="min-w-0">
                      <dt className="text-[11px] text-slate-400">Department</dt>
                      <dd className="mt-0.5 text-sm text-slate-700">
                        {emp.departmentName}
                      </dd>
                    </div>
                  </div>
                )}
                {emp.designationTitle && (
                  <div className="flex items-start gap-3">
                    <Briefcase size={15} className="mt-0.5 text-slate-400" />
                    <div className="min-w-0">
                      <dt className="text-[11px] text-slate-400">Designation</dt>
                      <dd className="mt-0.5 text-sm text-slate-700">
                        {emp.designationTitle}
                      </dd>
                    </div>
                  </div>
                )}
                {emp.workLocation && (
                  <div className="flex items-start gap-3">
                    <MapPin size={15} className="mt-0.5 text-slate-400" />
                    <div className="min-w-0">
                      <dt className="text-[11px] text-slate-400">Work Location</dt>
                      <dd className="mt-0.5 text-sm text-slate-700">
                        {emp.workLocation}
                      </dd>
                    </div>
                  </div>
                )}
              </div>
            )}
          </dl>
        </section>

        {/* Account card — read-only, straight from the API */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-800">Account</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Managed by your administrator.
          </p>

          <dl className="mt-4 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">Role</dt>
                <dd className="mt-0.5 truncate text-sm text-slate-700">
                  {profile.role ? roleLabel(profile.role) : "—"}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CircleCheck size={15} className="mt-0.5 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">Status</dt>
                <dd className="mt-0.5 truncate text-sm text-slate-700">
                  {profile.isActive ? "Active" : "Inactive"}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarDays size={15} className="mt-0.5 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">
                  {profile.joiningDate ? "Joining date" : "Member since"}
                </dt>
                <dd className="mt-0.5 truncate text-sm text-slate-700">
                  {formatDate(profile.joiningDate || profile.createdAt)}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock size={15} className="mt-0.5 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[11px] text-slate-400">Last updated</dt>
                <dd className="mt-0.5 truncate text-sm text-slate-700">
                  {formatDateTime(profile.updatedAt)}
                </dd>
              </div>
            </div>
          </dl>
        </section>
      </div>

      <p className="mt-4 text-xs text-slate-400">
        {profile.createdAt
          ? `Member since ${formatDate(profile.createdAt)} · Last updated ${formatDateTime(profile.updatedAt)}`
          : "Account timeline is not available."}
      </p>
    </div>
  );
}
