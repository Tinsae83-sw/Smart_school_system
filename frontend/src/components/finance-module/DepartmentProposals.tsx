"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { departmentHeadApi } from "@/lib/api";
import { Card, StatusBadge, fmtCurrency, fmtDate, inputCls, btnPrimary, btnSecondary, useFinanceModuleLang } from "./shared";

const CATEGORIES = ["SALARIES", "MATERIALS", "INFRASTRUCTURE", "MAINTENANCE", "EXTRACURRICULAR", "EQUIPMENT", "UTILITIES", "TRANSPORT", "FOOD", "OTHER"];

type BudgetItem = {
  budget_item_id: number;
  category: string;
  description: string | null;
  requested_amount: number;
  approved_amount: number | null;
  status: string;
};

type Proposal = {
  annual_budget_id: number;
  title: string;
  academic_year: string;
  status: string;
  total_requested: number;
  total_approved: number | null;
  review_comments: string | null;
  created_at: string;
  submitted_at: string | null;
  department: { name: string } | null;
  items: BudgetItem[];
};

type ItemForm = { category: string; description: string; requested_amount: string };

export function DepartmentProposals() {
  const { lang, t } = useFinanceModuleLang();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({ title: "", academic_year: "", items: [] as ItemForm[] });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await departmentHeadApi.get("/finance/budget-proposals");
      if (res.ok) setProposals(await res.json());
      else setError(t.error);
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [t.error]);

  useEffect(() => {
    load();
  }, [load]);

  const totalRequested = form.items.reduce((s, i) => s + (Number(i.requested_amount) || 0), 0);

  function resetForm() {
    setForm({ title: "", academic_year: "", items: [{ category: "OTHER", description: "", requested_amount: "" }] });
    setEditingId(null);
    setShowForm(false);
  }

  function startEdit(p: Proposal) {
    setEditingId(p.annual_budget_id);
    setForm({
      title: p.title,
      academic_year: p.academic_year,
      items: p.items.map((i) => ({
        category: i.category,
        description: i.description || "",
        requested_amount: String(i.requested_amount),
      })),
    });
    setShowForm(true);
  }

  async function handleSave(submit: boolean) {
    const items = form.items
      .filter((i) => i.category && Number(i.requested_amount) > 0)
      .map((i) => ({ category: i.category, description: i.description, requested_amount: Number(i.requested_amount) }));
    if (!form.title.trim() || items.length === 0) {
      setError(t.required);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        title: form.title.trim(),
        academic_year: form.academic_year.trim() || undefined,
        items,
      };
      const res = editingId
        ? await departmentHeadApi.put(`/finance/budget-proposals/${editingId}`, payload)
        : await departmentHeadApi.post("/finance/budget-proposals", payload);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || t.error);
        return;
      }
      const created = await res.json();
      if (submit) {
        await departmentHeadApi.post(`/finance/budget-proposals/${created.annual_budget_id}/submit`, {});
      }
      resetForm();
      await load();
    } catch {
      setError(t.error);
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitProposal(id: number) {
    try {
      const res = await departmentHeadApi.post(`/finance/budget-proposals/${id}/submit`, {});
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || t.error);
        return;
      }
      await load();
    } catch {
      setError(t.error);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.budgetProposals}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.proposedBy}: {t.department}</p>
        </div>
        <button className={btnPrimary} onClick={() => { resetForm(); setShowForm(true); }}>
          <Plus className="h-4 w-4" /> {t.newProposal}
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{error}</div>}

      {showForm && (
        <Card title={editingId ? t.reviewProposal : t.newProposal}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.proposalTitle}</label>
                <input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{t.academicYear}</label>
                <input className={inputCls} placeholder="2025-2026" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t.items}</label>
                <button
                  type="button"
                  className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
                  onClick={() => setForm({ ...form, items: [...form.items, { category: "OTHER", description: "", requested_amount: "" }] })}
                >
                  + {t.addItem}
                </button>
              </div>
              <div className="space-y-2">
                {form.items.map((item, idx) => (
                  <div key={idx} className="grid gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-700 sm:grid-cols-[1fr_2fr_1fr_auto]">
                    <select
                      className={inputCls}
                      value={item.category}
                      onChange={(e) => {
                        const items = [...form.items];
                        items[idx] = { ...item, category: e.target.value };
                        setForm({ ...form, items });
                      }}
                    >
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input
                      className={inputCls}
                      placeholder={t.itemDescription}
                      value={item.description}
                      onChange={(e) => {
                        const items = [...form.items];
                        items[idx] = { ...item, description: e.target.value };
                        setForm({ ...form, items });
                      }}
                    />
                    <input
                      className={inputCls}
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={t.requestedAmount}
                      value={item.requested_amount}
                      onChange={(e) => {
                        const items = [...form.items];
                        items[idx] = { ...item, requested_amount: e.target.value };
                        setForm({ ...form, items });
                      }}
                    />
                    <button
                      type="button"
                      className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                      onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-right text-sm font-semibold text-slate-700 dark:text-slate-200">
                {t.totalRequested}: {fmtCurrency(totalRequested, lang)}
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button className={btnSecondary} onClick={resetForm}>{t.cancel}</button>
              <button className={btnSecondary} disabled={saving} onClick={() => handleSave(false)}>{t.save}</button>
              <button className={btnPrimary} disabled={saving} onClick={() => handleSave(true)}>{t.submitForApproval}</button>
            </div>
          </div>
        </Card>
      )}

      <Card>
        {loading ? (
          <p className="py-6 text-center text-sm text-slate-400">{t.loading}</p>
        ) : proposals.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{t.noProposals}</p>
        ) : (
          <div className="space-y-3">
            {proposals.map((p) => (
              <div key={p.annual_budget_id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.title}</p>
                    <p className="text-xs text-slate-400">{p.academic_year} · {fmtDate(p.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={p.status} />
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{fmtCurrency(p.total_requested, lang)}</span>
                  </div>
                </div>
                {p.review_comments && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                    {t.reviewComments}: {p.review_comments}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.items.map((i) => (
                    <span key={i.budget_item_id} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                      {i.category}: {fmtCurrency(i.requested_amount, lang)}
                    </span>
                  ))}
                </div>
                {(p.status === "DRAFT" || p.status === "REVISION_REQUESTED") && (
                  <div className="mt-3 flex gap-2">
                    <button className={btnSecondary} onClick={() => startEdit(p)}>{t.save}</button>
                    <button className={btnPrimary} onClick={() => handleSubmitProposal(p.annual_budget_id)}>{t.submitForApproval}</button>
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
