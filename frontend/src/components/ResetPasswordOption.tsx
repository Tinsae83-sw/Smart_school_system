"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getAuthenticatedRole } from "@/lib/auth";

export default function ResetPasswordOption() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(Boolean(getAuthenticatedRole()));
  }, []);

  if (!visible) return null;

  return (
    <Link
      href="/change-password"
      className="fixed bottom-5 right-5 z-[60] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-lg hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
    >
      Reset password
    </Link>
  );
}
