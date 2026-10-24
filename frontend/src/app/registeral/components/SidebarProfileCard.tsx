"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import Avatar from "./Avatar";
import { roleLabel, useProfile } from "./ProfileContext";

export default function SidebarProfileCard({ fallback, onNavigate, onLogout }: {
  /** Stored sign-in details, shown until the profile has loaded. */
  fallback: { full_name?: string; role?: string } | null;
  onNavigate: () => void;
  onLogout: () => void;
}) {
  const { profile } = useProfile();
  const active = usePathname() === "/registeral/profile";
  const name = profile?.full_name || fallback?.full_name || "Registrar";

  return (
    <div className="flex items-center gap-1">
      <Link
        href="/registeral/profile"
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        title="Open my profile"
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${
          active ? "bg-white/20 ring-white/30" : "bg-white/10 ring-white/10"
        }`}
      >
        <Avatar name={name} photo={profile?.profile_picture_url} className="h-9 w-9 bg-white/90 text-sm text-navy-600" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{name}</span>
          <span className="block truncate text-xs text-white/75">{roleLabel(profile?.role || fallback?.role)}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={onLogout}
        title="Sign out"
        aria-label="Sign out"
        className="rounded-xl p-2.5 text-white/75 hover:bg-white/10 hover:text-white"
      >
        <LogOut className="h-5 w-5" />
      </button>
    </div>
  );
}
