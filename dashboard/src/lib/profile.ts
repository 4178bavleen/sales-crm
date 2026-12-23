import type { UserProfile } from "../types/profile";
import { ApiError, request } from "./api";
import { apiUrl, ENDPOINTS } from "./endpoints";
import { getSession, updateSessionUser } from "./auth";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_AVATAR_EXT_RE = /\.(jpe?g|png|webp)$/i;

type ApiRole = { id: number; name: string } | string | null;

type ApiUser = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  avatarPath?: string | null;
  isActive?: boolean;
  joiningDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  role?: ApiRole;
  employeeProfile?: UserProfile["employeeProfile"];
};

type UserResponse = { user: ApiUser };

function roleName(role: ApiRole | undefined): string {
  if (!role) return "";
  return typeof role === "string" ? role : role.name;
}

function roleId(role: ApiRole | undefined): number {
  if (!role || typeof role === "string") return 0;
  return role.id;
}

function toProfile(user: ApiUser): UserProfile {
  const avatarPath = user.avatarPath ?? user.employeeProfile?.avatarPath ?? null;
  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email ?? "",
    phone: user.phone ?? "",
    avatarPath,
    role: roleName(user.role),
    roleId: roleId(user.role),
    isActive: user.isActive ?? true,
    joiningDate: user.joiningDate ?? "",
    createdAt: user.createdAt ?? "",
    updatedAt: user.updatedAt ?? "",
    employeeProfile: user.employeeProfile ?? null,
  };
}

/** Validate profile photo type and size on the client before upload. */
export function validateProfilePhotoFile(file: File): string | null {
  if (file.size > MAX_AVATAR_BYTES) {
    return "Profile photo must be 5 MB or smaller.";
  }
  const type = (file.type || "").toLowerCase();
  const hasAllowedMime = type ? ALLOWED_AVATAR_TYPES.has(type) : false;
  const hasAllowedExt = ALLOWED_AVATAR_EXT_RE.test(file.name || "");
  if (!hasAllowedMime && !hasAllowedExt) {
    return "Please select a JPG, PNG, or WEBP image.";
  }
  if (type && !hasAllowedMime) {
    return "Please select a JPG, PNG, or WEBP image.";
  }
  return null;
}

/**
 * Fetch the signed-in user's own profile from `/auth/me` (works for all roles).
 */
export async function fetchProfile(): Promise<UserProfile> {
  const session = getSession();
  if (!session) throw new ApiError("Not signed in", 401);

  try {
    const data = await request<UserResponse>(ENDPOINTS.profile.me, {
      token: session.token,
    });
    if (data?.user) {
      const profile = toProfile(data.user);
      updateSessionUser({
        name: profile.name,
        email: profile.email,
        phone: profile.phone || null,
        avatarPath: profile.avatarPath,
      });
      return profile;
    }
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401 || error.status === 403) throw error;
  }

  return toProfile({
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    phone: session.user.phone,
    avatarPath: session.user.avatarPath ?? null,
    role: session.user.role,
  });
}

/** Upload or replace the signed-in user's own profile photo. */
export async function uploadMyAvatar(file: File): Promise<UserProfile> {
  const session = getSession();
  if (!session) throw new ApiError("Not signed in", 401);

  const validationError = validateProfilePhotoFile(file);
  if (validationError) throw new ApiError(validationError, 400);

  const fd = new FormData();
  fd.append("file", file);

  const res = await fetch(apiUrl(ENDPOINTS.profile.avatar), {
    method: "POST",
    headers: { Authorization: `Bearer ${session.token}` },
    body: fd,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(json?.message || json?.error?.message || "Failed to upload photo", res.status);
  }
  const profile = toProfile(json.data.user);
  updateSessionUser({ avatarPath: profile.avatarPath });
  return profile;
}

/** Remove the signed-in user's own profile photo. */
export async function removeMyAvatar(): Promise<UserProfile> {
  const session = getSession();
  if (!session) throw new ApiError("Not signed in", 401);

  const data = await request<UserResponse>(ENDPOINTS.profile.avatar, {
    method: "DELETE",
    token: session.token,
  });
  const profile = toProfile(data.user);
  updateSessionUser({ avatarPath: profile.avatarPath });
  return profile;
}
