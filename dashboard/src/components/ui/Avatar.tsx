import { useState } from "react";
import type { AvatarProps } from "../../types/avatar";
import { resolveUploadUrl } from "../../lib/endpoints";

/** Deterministic avatar tints so list rows are visually distinguishable. */
const avatarTints = [
  "bg-blue-50 text-blue-700",
  "bg-violet-50 text-violet-700",
  "bg-emerald-50 text-emerald-700",
  "bg-amber-50 text-amber-700",
  "bg-rose-50 text-rose-700",
  "bg-cyan-50 text-cyan-700",
];

/** First letters of up to two words, upper-cased ("Amelia Hartley" -> "AH"). */
function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map(part => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Reusable circular avatar with photo support and initials fallback. */
export default function Avatar({
  name,
  seed,
  src,
  size = 32,
  title,
  className = "",
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = resolveUploadUrl(src);
  const imgFailed = Boolean(resolvedSrc) && failedSrc === resolvedSrc;

  if (resolvedSrc && !imgFailed) {
    return (
      <img
        src={resolvedSrc}
        alt={name ? `${name} profile photo` : "Profile photo"}
        title={title}
        onError={() => setFailedSrc(resolvedSrc)}
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-full object-cover bg-slate-100 ${className}`}
      />
    );
  }

  // Scale the initials only for large circles (the profile hero uses 64px).
  // Smaller sizes keep the original 10px so existing lists/dialogs are
  // untouched.
  const textSize = size >= 56 ? "text-lg" : size <= 22 ? "text-[9px]" : "text-[10px]";
  return (
    <div
      style={{ width: size, height: size }}
      title={title}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${textSize} ${
        avatarTints[seed % avatarTints.length]
      } ${className}`}
    >
      {initials(name) || "?"}
    </div>
  );
}
