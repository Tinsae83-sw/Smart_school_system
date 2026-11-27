"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function TeacherProfileRedirect() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to settings page as profile is consolidated into settings
    router.replace("/teacher/setting");
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
        <p className="text-sm text-slate-500 dark:text-slate-400">Redirecting to Settings...</p>
      </div>
    </div>
  );
}
