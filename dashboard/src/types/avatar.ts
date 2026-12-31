export type AvatarProps = {
  /** Person's full name; initials are derived from it. */
  name: string;
  /** Stable number (e.g. row id) used to pick a deterministic tint. */
  seed: number;
  /** Optional profile photo path or URL. */
  src?: string | null;
  /** Diameter in pixels. Defaults to 32. */
  size?: number;
  /** Optional hover tooltip text. */
  title?: string;
  className?: string;
};
