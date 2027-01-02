"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getAuthenticatedRole, getUser, shouldShowParentViewLink } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";

export default function ParentViewSidebarLink({ onClick }: { onClick?: () => void }) {
  const pathname = usePathname();
  const { language } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const role = getAuthenticatedRole();
    setVisible(shouldShowParentViewLink(role, role ? getUser(role) : null));
  }, []);

  if (!visible) return null;

  return (
    <Link
      href="/parent"
      onClick={onClick}
      aria-current={pathname.startsWith("/parent") ? "page" : undefined}
      className={`mx-4 my-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
        pathname.startsWith("/parent")
          ? "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
          : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
      }`}
    >
      <span className={pathname.startsWith("/parent") ? "text-teal-600 dark:text-teal-400" : "text-slate-400 dark:text-slate-500"}>
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2m16 0v-2a4 4 0 00-3-3.87M14 3.13a4 4 0 010 7.75M14 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      </span>
      {language === "am" ? "የወላጅ እይታ" : "Parent view"}
    </Link>
  );
}
