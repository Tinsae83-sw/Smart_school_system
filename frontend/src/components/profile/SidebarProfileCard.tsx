"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import Avatar from "./Avatar";
import { useProfile } from "./ProfileContext";

const TONES = {
  dark: {
    card: "bg-white/10 ring-white/10",
    activeCard: "bg-white/20 ring-white/30",
    avatar: "bg-white/90 text-navy-600",
    name: "text-white",
    role: "text-white/75",
    logout: "text-white/75 hover:bg-white/10 hover:text-white",
  },
  light: {
    card: "bg-slate-50 ring-slate-200 hover:bg-slate-100 dark:bg-slate-700 dark:ring-slate-600 dark:hover:bg-slate-600",
    activeCard: "bg-teal-50 ring-teal-300 dark:bg-teal-900/30 dark:ring-teal-700",
    avatar: "bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300",
    name: "text-slate-900 dark:text-slate-100",
    role: "text-slate-500 dark:text-slate-400",
    logout: "text-slate-400 hover:text-rose-500",
  },
};

export default function SidebarProfileCard({ href, fallbackName, role, signOutLabel, tone, onNavigate, onLogout }: {
  href: string;
  /** Stored sign-in name, shown until the profile has loaded. */
  fallbackName: string;
  role: string;
  signOutLabel: string;
  /** Matches the sidebar background the card sits on. */
  tone: keyof typeof TONES;
  onNavigate: () => void;
  onLogout: () => void;
}) {
  const { profile } = useProfile();
  const active = usePathname() === href;
  const name = profile?.full_name || fallbackName;
  const colors = TONES[tone];

  return (
    <div className="flex items-center gap-1">
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 ring-1 transition ${active ? colors.activeCard : colors.card}`}
      >
        <Avatar name={name} photo={profile?.profile_picture_url} className={`h-9 w-9 text-sm ${colors.avatar}`} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm font-semibold ${colors.name}`}>{name}</span>
          <span className={`block truncate text-xs ${colors.role}`}>{role}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={onLogout}
        title={signOutLabel}
        aria-label={signOutLabel}
        className={`rounded-xl p-2.5 transition ${colors.logout}`}
      >
        <LogOut className="h-5 w-5" />
      </button>
    </div>
  );
}
