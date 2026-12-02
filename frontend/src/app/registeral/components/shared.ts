export async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const payload = await response.json();
    return payload.error || payload.message || fallback;
  } catch {
    return fallback;
  }
}

export const inputClass =
  "mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500";

export const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300";

export const cardClass =
  "rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700";
