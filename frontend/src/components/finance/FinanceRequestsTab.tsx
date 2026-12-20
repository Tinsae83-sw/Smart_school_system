"use client";

import { FilePlus2 } from "lucide-react";
import type { PurchaseRequest } from "./types";
import {
  formatFinanceCurrency,
  getFinancePriorityColor,
  getFinanceStatusColor,
  translateFinanceValue,
} from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";

type Props = {
  purchaseRequests: PurchaseRequest[];
  onNewRequest?: () => void;
  onApprove?: (requestId: number) => void;
  onReject?: (requestId: number) => void;
};

export function FinanceRequestsTab({ purchaseRequests, onNewRequest, onApprove, onReject }: Props) {
  const { language, t } = useFinanceTranslations();

  return (
    <div className="overflow-hidden">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t.purchaseRequests}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {purchaseRequests.length} {t.purchaseRequests.toLowerCase()}
          </p>
        </div>
        {onNewRequest && (
          <button
            onClick={onNewRequest}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            {t.submit}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100">
          <thead>
            <tr className="bg-slate-50/80">
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.requestNumber}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.item}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.quantity}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.totalCost}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.priority}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.status}
              </th>
              <th className="whitespace-nowrap px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.actions}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {purchaseRequests.map((req) => (
              <tr key={req.request_id} className="transition-colors hover:bg-slate-50/80">
                <td className="whitespace-nowrap px-5 py-4 text-sm font-semibold text-slate-900">
                  {req.request_number}
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-700">{req.item_name}</td>
                <td className="px-5 py-4 text-sm text-slate-500">{req.quantity}</td>
                <td className="whitespace-nowrap px-5 py-4 text-right text-sm font-semibold tabular-nums text-slate-900">
                  {formatFinanceCurrency(req.total_cost, language)}
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getFinancePriorityColor(
                      req.priority
                    )}`}
                  >
                    {translateFinanceValue(req.priority, t)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getFinanceStatusColor(
                      req.status
                    )}`}
                  >
                    {translateFinanceValue(req.status, t)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-right">
                  {req.status === "PENDING" && onApprove && onReject && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => onApprove(req.request_id)}
                        className="rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-100 transition"
                      >
                        {t.approve}
                      </button>
                      <button
                        onClick={() => onReject(req.request_id)}
                        className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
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
                <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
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
