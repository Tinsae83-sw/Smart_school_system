"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Camera, Loader2, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { profileApi } from "@/lib/api";
import { toast } from "@/components/Toast";
import Avatar from "../components/Avatar";
import { Profile, roleLabel, useProfile } from "../components/ProfileContext";
import { cardClass, readError } from "../components/shared";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

export default function ProfileHero({ profile }: { profile: Profile }) {
  const { setProfile } = useProfile();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function savePhoto(request: () => Promise<Response>, done: string, failed: string) {
    setBusy(true);
    try {
      const response = await request();
      if (!response.ok) {
        toast.error(await readError(response, failed));
        return;
      }
      setProfile((await response.json()).data);
      toast.success(done);
    } catch {
      toast.error("Unable to connect to the server. Please try again.");
    } finally {
      setPreview(null);
      setBusy(false);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > MAX_PHOTO_SIZE) {
      toast.error("Photo must be 5 MB or smaller.");
      return;
    }
    setPreview(URL.createObjectURL(file));
    void savePhoto(() => profileApi.uploadPhoto(file), "Profile photo updated.", "Unable to upload your photo.");
  }

  return (
    <section className={`${cardClass} overflow-hidden`}>
      <div className="h-28 bg-gradient-to-r from-teal-500 via-teal-600 to-navy-500" />
      <div className="flex flex-col items-center gap-4 px-6 pb-6 text-center sm:flex-row sm:items-end sm:text-left">
        <div className="relative -mt-14">
          <Avatar
            name={profile.full_name}
            photo={preview || profile.profile_picture_url}
            className="h-28 w-28 border-4 border-white bg-teal-100 text-3xl text-teal-700 shadow-md dark:border-navy-500 dark:bg-teal-600 dark:text-white"
          />
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white">
              <Loader2 className="h-7 w-7 animate-spin" />
            </span>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            title="Change photo"
            aria-label="Change photo"
            className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-orange-600 text-white shadow transition hover:scale-105 hover:bg-orange-700 disabled:opacity-60 dark:border-navy-500"
          >
            <Camera className="h-4 w-4" />
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={PHOTO_TYPES.join(",")}
            onChange={handleFile}
            className="hidden"
            aria-label="Profile photo file"
          />
        </div>

        <div className="min-w-0 flex-1 sm:pb-1">
          <h2 className="truncate text-2xl font-bold">{profile.full_name}</h2>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-slate-500 dark:text-slate-300 sm:justify-start">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-600 dark:bg-teal-600 dark:text-white">
              <ShieldCheck className="h-3.5 w-3.5" />
              {roleLabel(profile.role)}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Mail className="h-4 w-4 shrink-0" />
              <span className="truncate">{profile.email}</span>
            </span>
          </div>
        </div>

        {profile.profile_picture_url && (
          <button
            type="button"
            disabled={busy}
            onClick={() => savePhoto(profileApi.removePhoto, "Profile photo removed.", "Unable to remove your photo.")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 !text-sm !font-medium text-slate-600 transition hover:border-rose-400 hover:text-rose-600 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
          >
            <Trash2 className="h-4 w-4" />
            Remove photo
          </button>
        )}
      </div>
    </section>
  );
}
