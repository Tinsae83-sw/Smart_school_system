"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAuthenticatedRole, getUser, shouldShowParentViewLink } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";

export default function ParentViewSidebarLink({ onClick }: { onClick?: () => void }) {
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
      className="mx-4 my-2 flex items-center justify-center rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 transition hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-900/30 dark:text-teal-200 dark:hover:bg-teal-900/50"
    >
      {language === "am" ? "የወላጅ እይታ" : "Parent view"}
    </Link>
  );
}
