export function inputClass(invalid: boolean): string {
  return `w-full rounded-2xl border bg-white px-4 py-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-700 dark:text-slate-100 ${invalid ? "border-rose-500" : "border-slate-300 dark:border-slate-600"}`;
}
