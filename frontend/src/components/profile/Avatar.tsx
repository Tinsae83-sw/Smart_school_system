"use client";

import { useState } from "react";
import { resolveFileUrl } from "@/lib/api";

function initials(name?: string | null): string {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "R";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (words[0][0] + last).toUpperCase();
}

/** User photo, or initials when there is no photo or it fails to load. */
export default function Avatar({ name, photo, className = "" }: {
  name?: string | null;
  /** Backend path ("/uploads/...") or a local blob: preview. */
  photo?: string | null;
  className?: string;
}) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const src = photo?.startsWith("blob:") ? photo : resolveFileUrl(photo);

  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold ${className}`}>
      {src && failedPhoto !== photo ? (
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailedPhoto(photo ?? null)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
