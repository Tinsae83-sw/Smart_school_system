"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { financeApi } from "@/lib/api";
import type { PurchaseRequest } from "./types";
import { useFinanceTranslations } from "./useFinanceTranslations";
import { useFinanceModuleLang } from "@/components/finance-module/shared";

const BASE_INPUT = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-[inset_0_1px_2px_rgba(27,42,74,0.04)] transition focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#0F5257]/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

type Props = {
  request: PurchaseRequest;
  onClose: () => void;
  onProcessed: () => void;
};

export function ProcessPurchaseModal({ request, onClose, onProcessed }: Props) {
  const { t } = useFinanceTranslations();
  const { t: mt } = useFinanceModuleLang();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    supplier_name: "",
    purchase_reference: "",
    actual_cost: String(request.total_cost ?? ""),
    receipt_url: "",
    notes: "",
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await financeApi.post(`/purchase-requests/${request.request_id}/process`, {
        supplier_name: form.supplier_name || undefined,
        purchase_reference: form.purchase_reference,
        actual_cost: Number(form.actual_cost),
        receipt_url: form.receipt_url || undefined,
        notes: form.notes || undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || data.message || mt.error);
        return;
      }
      onProcessed();
    } catch {
      setError(mt.error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl sm:p-7 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight text-[#1B2A4A] dark:text-slate-100">
            {mt.processPurchase} — {request.request_number}
          </h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
          <p className="font-semibold text-slate-800 dark:text-slate-200">{request.item_name}</p>
          <p className="text-xs text-slate-500">
            {t.totalCost}: {request.total_cost} {request.category ? `· ${request.category}` : ""}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{mt.supplierName}</label>
            <input className={BASE_INPUT} value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{mt.purchaseReference} *</label>
            <input className={BASE_INPUT} required value={form.purchase_reference} onChange={(e) => setForm({ ...form, purchase_reference: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{mt.actualCost} *</label>
            <input type="number" min="0" step="0.01" required className={BASE_INPUT} value={form.actual_cost} onChange={(e) => setForm({ ...form, actual_cost: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{mt.receiptUrl}</label>
            <input type="url" className={BASE_INPUT} value={form.receipt_url} onChange={(e) => setForm({ ...form, receipt_url: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{mt.notes}</label>
            <textarea rows={2} className={BASE_INPUT} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              {mt.cancel}
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-gradient-to-r from-[#D96B43] to-[#C05A2E] px-5 py-2.5 text-sm font-bold text-white shadow-[0_6px_16px_-6px_rgba(217,107,67,0.6)] transition hover:brightness-110 disabled:opacity-60">
              {submitting ? mt.loading : mt.processPurchase}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
