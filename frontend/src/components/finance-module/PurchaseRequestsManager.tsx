"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Card, StatusBadge, fmtCurrency, fmtDate, inputCls, btnPrimary, btnSecondary, useFinanceModuleLang } from "./shared";

type RequestItem = { item_id: number; item_name: string; quantity: number; unit_price: number; total_price: number };
type Approval = { approval_id: number; action: string; comments: string | null; created_at: string; approver?: { full_name?: string } };
export type ManagedPurchaseRequest = {
  request_id: number;
  request_number: string;
  item_name: string;
  quantity: number;
  total_cost: number | null;
  actual_cost: number | null;
  category: string;
  priority: string;
  status: string;
  justification: string;
  department_name: string | null;
  rejection_reason: string | null;
  required_date: string | null;
  created_at: string;
  requester?: { full_name?: string; role?: string };
  items?: RequestItem[];
  approvals?: Approval[];
};

type ItemForm = { item_name: string; quantity: string; unit_price: string };

export function PurchaseRequestsManager({
  apiGet,
  apiPost,
  basePath,
  showDepartment = false,
}: {
  apiGet: (path: string) => Promise<Response>;
  apiPost: (path: string, data?: unknown) => Promise<Response>;
  basePath: string;
  showDepartment?: boolean;
}) {
  const { lang, t } = useFinanceModuleLang();
  const [requests, setRequests] = useState<ManagedPurchaseRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");

  const [form, setForm] = useState({
    category: "SUPPLIES",
    priority: "MEDIUM",
    justification: "",
    required_date: "",
    department_id: "",
    items: [{ item_name: "", quantity: "1", unit_price: "" }] as ItemForm[],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      const res = await apiGet(`${basePath}${qs}`);
      if (res.ok) setRequests(await res.json());
      else setError(t.error);
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [apiGet, basePath, statusFilter, t.error]);

  useEffect(() => {
    load();
  }, [load]);

  const grandTotal = form.items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const items = form.items
      .filter((i) => i.item_name.trim())
      .map((i) => ({ item_name: i.item_name.trim(), quantity: Number(i.quantity), unit_price: Number(i.unit_price) }));
    if (items.length === 0 || !form.justification.trim()) {
      setError(t.required);
      return;
    }
    if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity <= 0 || !(i.unit_price > 0))) {
      setError(t.error);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await apiPost(basePath, {
        items,
        category: form.category,
        priority: form.priority,
        justification: form.justification.trim(),
        required_date: form.required_date || undefined,
        department_id: form.department_id ? Number(form.department_id) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || data.message || t.error);
        return;
      }
      setShowForm(false);
      setForm({ category: "SUPPLIES", priority: "MEDIUM", justification: "", required_date: "", department_id: "", items: [{ item_name: "", quantity: "1", unit_price: "" }] });
      await load();
    } catch {
      setError(t.error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.purchaseRequests}</h2>
          <select className={`${inputCls} w-auto`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t.status}: {t.pending} / {t.approved} / {t.rejected} / {t.ordered}</option>
            {["PENDING", "APPROVED", "REJECTED", "ORDERED", "RECEIVED"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <button className={btnPrimary} onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4" /> {t.newRequest}
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{error}</div>}

      {showForm && (
        <Card title={t.newRequest}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.category}</label>
                <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {["EQUIPMENT", "MATERIALS", "SUPPLIES", "SERVICES", "OTHER"].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.priority}</label>
                <select className={inputCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.requiredDate}</label>
                <input type="date" className={inputCls} value={form.required_date} onChange={(e) => setForm({ ...form, required_date: e.target.value })} />
              </div>
            </div>

            {showDepartment && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.department} ID</label>
                <input type="number" className={inputCls} value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} />
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t.items}</label>
                <button type="button" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
                  onClick={() => setForm({ ...form, items: [...form.items, { item_name: "", quantity: "1", unit_price: "" }] })}>
                  + {t.addItem}
                </button>
              </div>
              <div className="space-y-2">
                {form.items.map((item, idx) => (
                  <div key={idx} className="grid gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-700 sm:grid-cols-[2fr_1fr_1fr_auto]">
                    <input className={inputCls} placeholder={t.itemName} value={item.item_name}
                      onChange={(e) => { const items = [...form.items]; items[idx] = { ...item, item_name: e.target.value }; setForm({ ...form, items }); }} />
                    <input className={inputCls} type="number" min="1" placeholder={t.quantity} value={item.quantity}
                      onChange={(e) => { const items = [...form.items]; items[idx] = { ...item, quantity: e.target.value }; setForm({ ...form, items }); }} />
                    <input className={inputCls} type="number" min="0" step="0.01" placeholder={t.unitPrice} value={item.unit_price}
                      onChange={(e) => { const items = [...form.items]; items[idx] = { ...item, unit_price: e.target.value }; setForm({ ...form, items }); }} />
                    <button type="button" className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                      onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-right text-sm font-semibold text-slate-700 dark:text-slate-200">{t.totalCost}: {fmtCurrency(grandTotal, lang)}</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.justification}</label>
              <textarea className={`${inputCls} min-h-[80px]`} value={form.justification} onChange={(e) => setForm({ ...form, justification: e.target.value })} />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setShowForm(false)}>{t.cancel}</button>
              <button type="submit" className={btnPrimary} disabled={saving}>{t.submit}</button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        {loading ? (
          <p className="py-6 text-center text-sm text-slate-400">{t.loading}</p>
        ) : requests.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{t.noRequests}</p>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div key={r.request_id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setExpanded(expanded === r.request_id ? null : r.request_id)}>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {r.request_number} — {r.item_name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {r.requester?.full_name || ""} {r.department_name ? `· ${r.department_name}` : ""} · {fmtDate(r.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{fmtCurrency(r.total_cost, lang)}</span>
                    <StatusBadge status={r.status} />
                  </div>
                </button>

                {expanded === r.request_id && (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {r.items && r.items.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {r.items.map((i) => (
                          <span key={i.item_id} className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-700">
                            {i.item_name} × {i.quantity} @ {fmtCurrency(i.unit_price, lang)}
                          </span>
                        ))}
                      </div>
                    )}
                    <p><span className="font-semibold">{t.justification}:</span> {r.justification}</p>
                    {r.required_date && <p><span className="font-semibold">{t.requiredDate}:</span> {fmtDate(r.required_date)}</p>}
                    {r.rejection_reason && <p className="text-rose-600"><span className="font-semibold">{t.reject}:</span> {r.rejection_reason}</p>}
                    {r.actual_cost != null && <p><span className="font-semibold">{t.actualCost}:</span> {fmtCurrency(r.actual_cost, lang)}</p>}
                    {r.approvals && r.approvals.length > 0 && (
                      <div className="space-y-1">
                        {r.approvals.map((a) => (
                          <p key={a.approval_id} className="rounded-lg bg-slate-50 px-2 py-1 dark:bg-slate-800">
                            <StatusBadge status={a.action} /> {a.comments || ""} · {fmtDate(a.created_at)}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
