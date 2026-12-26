"use client";

import { FilePlus2 } from "lucide-react";
import type { PurchaseRequest } from "./types";
import {
  financeBtnPrimary,
  financeSurfaceCls,
  financeTdCls,
  financeThCls,
  formatFinanceCurrency,
  getFinancePriorityColor,
  getFinanceStatusColor,
  translateFinanceValue,
} from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";
import { useFinanceModuleLang } from "@/components/finance-module/shared";

type Props = {
  purchaseRequests: PurchaseRequest[];
  onNewRequest?: () => void;
  onApprove?: (requestId: number) => void;
  onReject?: (requestId: number) => void;
  onProcess?: (request: PurchaseRequest) => void;
};

export function FinanceRequestsTab({ purchaseRequests, onNewRequest, onApprove, onReject, onProcess }: Props) {
  const { language, t } = useFinanceTranslations();
  const { t: mt } = useFinanceModuleLang();

  return (
    <div className={financeSurfaceCls}>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-6 dark:border-slate-700/70 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-extrabold tracking-tight text-[#1B2A4A] dark:text-white">{t.purchaseRequests}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="mr-2 inline-flex rounded-full bg-[#F4B942]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#8a6d1d] dark:text-yellow-300">
              {purchaseRequests.length}
            </span>
            {t.purchaseRequests.toLowerCase()}
          </p>
        </div>
        {onNewRequest && (
          <button onClick={onNewRequest} className={financeBtnPrimary}>
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            {t.submit}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
          <thead>
            <tr className="bg-slate-50/90 dark:bg-slate-800/60">
              <th className={financeThCls}>{t.requestNumber}</th>
              <th className={financeThCls}>{t.item}</th>
              <th className={financeThCls}>{t.quantity}</th>
              <th className={`${financeThCls} text-right`}>{t.totalCost}</th>
              <th className={financeThCls}>{t.priority}</th>
              <th className={financeThCls}>{t.status}</th>
              <th className={`${financeThCls} text-right`}>{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/70 dark:bg-slate-900/40">
            {purchaseRequests.map((req) => (
              <tr key={req.request_id} className="transition-colors hover:bg-[#0F5257]/[0.04] dark:hover:bg-slate-800/60">
                <td className={`${financeTdCls} whitespace-nowrap font-mono text-xs font-bold text-[#1B2A4A] dark:text-slate-200`}>
                  {req.request_number}
                </td>
                <td className={`${financeTdCls} whitespace-nowrap font-medium text-slate-800 dark:text-slate-200`}>{req.item_name}</td>
                <td className={`${financeTdCls} text-slate-500`}>{req.quantity}</td>
                <td className="whitespace-nowrap px-5 py-4 text-right">
                  <span className="inline-flex items-center rounded-lg bg-[#1B2A4A]/10 px-2.5 py-1 text-sm font-extrabold tabular-nums text-[#1B2A4A] dark:bg-slate-700 dark:text-slate-100">
                    {formatFinanceCurrency(req.total_cost, language)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getFinancePriorityColor(
                      req.priority
                    )}`}
                  >
                    <span className="h-1 w-1 rounded-full bg-current" />
                    {translateFinanceValue(req.priority, t)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getFinanceStatusColor(
                      req.status
                    )}`}
                  >
                    <span className="h-1 w-1 rounded-full bg-current" />
                    {translateFinanceValue(req.status, t)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-right">
                  {req.status === "APPROVED" && onProcess && (
                    <button
                      onClick={() => onProcess(req)}
                      className="rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
                    >
                      {mt.processRequest}
                    </button>
                  )}
                  {req.status === "PENDING" && onApprove && onReject && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => onApprove(req.request_id)}
                        className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                      >
                        {t.approve}
                      </button>
                      <button
                        onClick={() => onReject(req.request_id)}
                        className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-900/30 dark:text-rose-300 dark:hover:bg-rose-900/50"
                      >
                        {t.reject}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {purchaseRequests.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-14 text-center text-sm text-slate-400">
                  {t.noRequests}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
