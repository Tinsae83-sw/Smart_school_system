"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Receipt } from "lucide-react";
import { financeApi } from "@/lib/api";
import { Card, StatusBadge, fmtCurrency, fmtDate, inputCls, btnPrimary, btnSecondary, useFinanceModuleLang } from "./shared";

type FeeStructure = {
  fee_structure_id: number;
  name: string;
  fee_type: string;
  grade_level: number;
  academic_year: string;
  amount: number;
  currency: string;
  is_active: boolean;
};

type Invoice = {
  invoice_id: number;
  invoice_number: string;
  student_id: number;
  academic_year: string;
  description: string | null;
  total_amount: number;
  paid_amount: number;
  balance: number;
  status: string;
  due_date: string | null;
  issued_at: string;
  student?: { student_number?: string | null; first_name?: string; last_name?: string; grade_level?: number | null };
  payments?: { invoice_payment_id: number; amount: number; payment_method: string | null; reference: string | null; paid_at: string }[];
};

const FEE_TYPES = ["TUITION", "LAB", "LIBRARY", "EXTRACURRICULAR", "TRANSPORT", "BOARDING", "OTHER"];
const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE", "CARD", "OTHER"];

export function FeesPanel() {
  const { lang, t } = useFinanceModuleLang();
  const [tab, setTab] = useState<"structures" | "invoices">("structures");
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showFeeForm, setShowFeeForm] = useState(false);
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [expandedInvoice, setExpandedInvoice] = useState<number | null>(null);

  const [feeForm, setFeeForm] = useState({ name: "", fee_type: "TUITION", grade_level: "0", academic_year: "", amount: "", description: "" });
  const [invoiceForm, setInvoiceForm] = useState({ student_id: "", academic_year: "", total_amount: "", due_date: "", description: "", fee_structure_id: "" });
  const [genForm, setGenForm] = useState({ academic_year: "", grade_level: "", due_date: "" });
  const [showGen, setShowGen] = useState(false);
  const [payForm, setPayForm] = useState({ amount: "", payment_method: "CASH", reference: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, iRes] = await Promise.all([financeApi.get("/fee-structures"), financeApi.get("/invoices")]);
      if (sRes.ok) setStructures(await sRes.json());
      if (iRes.ok) setInvoices(await iRes.json());
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [t.error]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateFee(e: React.FormEvent) {
    e.preventDefault();
    const res = await financeApi.post("/fee-structures", {
      name: feeForm.name,
      fee_type: feeForm.fee_type,
      grade_level: Number(feeForm.grade_level),
      academic_year: feeForm.academic_year || undefined,
      amount: Number(feeForm.amount),
      description: feeForm.description || undefined,
    });
    if (res.ok) {
      setShowFeeForm(false);
      setFeeForm({ name: "", fee_type: "TUITION", grade_level: "0", academic_year: "", amount: "", description: "" });
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error || t.error);
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    const res = await financeApi.post("/invoices", {
      student_id: Number(invoiceForm.student_id),
      academic_year: invoiceForm.academic_year || undefined,
      fee_structure_id: invoiceForm.fee_structure_id ? Number(invoiceForm.fee_structure_id) : undefined,
      total_amount: Number(invoiceForm.total_amount),
      due_date: invoiceForm.due_date || undefined,
      description: invoiceForm.description || undefined,
    });
    if (res.ok) {
      setShowInvoiceForm(false);
      setInvoiceForm({ student_id: "", academic_year: "", total_amount: "", due_date: "", description: "", fee_structure_id: "" });
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error || t.error);
    }
  }

  async function handleGenerate() {
    const res = await financeApi.post("/invoices/generate", {
      academic_year: genForm.academic_year || undefined,
      grade_level: genForm.grade_level !== "" ? Number(genForm.grade_level) : undefined,
      due_date: genForm.due_date || undefined,
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      alert(`${d.created} invoices created, ${d.skipped} skipped`);
      setShowGen(false);
      load();
    } else {
      setError(d.error || t.error);
    }
  }

  async function handlePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInvoice) return;
    const res = await financeApi.post(`/invoices/${payingInvoice.invoice_id}/payments`, {
      amount: Number(payForm.amount),
      payment_method: payForm.payment_method,
      reference: payForm.reference || undefined,
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPayingInvoice(null);
      setPayForm({ amount: "", payment_method: "CASH", reference: "" });
      load();
    } else {
      setError(d.error || t.error);
    }
  }

  const outstanding = invoices.filter((i) => ["UNPAID", "PARTIAL", "OVERDUE"].includes(i.status));
  const outstandingTotal = outstanding.reduce((s, i) => s + i.balance, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(["structures", "invoices"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${tab === k ? "bg-white text-teal-700 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}>
              {k === "structures" ? t.feeStructures : `${t.invoices} (${outstanding.length})`}
            </button>
          ))}
        </div>
        {tab === "structures" ? (
          <button className={btnPrimary} onClick={() => setShowFeeForm(!showFeeForm)}><Plus className="h-4 w-4" /> {t.newFeeStructure}</button>
        ) : (
          <div className="flex gap-2">
            <button className={btnSecondary} onClick={() => setShowGen(!showGen)}>{t.generateInvoices}</button>
            <button className={btnPrimary} onClick={() => setShowInvoiceForm(!showInvoiceForm)}><Plus className="h-4 w-4" /> {t.newInvoice}</button>
          </div>
        )}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{error}</div>}

      {showGen && (
        <Card title={t.generateInvoices}>
          <div className="flex flex-wrap items-end gap-3">
            <div><label className="mb-1 block text-xs font-semibold">{t.academicYear}</label>
              <input className={`${inputCls} w-36`} placeholder="2025-2026" value={genForm.academic_year} onChange={(e) => setGenForm({ ...genForm, academic_year: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-semibold">{t.gradeLevel}</label>
              <input className={`${inputCls} w-28`} type="number" min="0" max="12" value={genForm.grade_level} onChange={(e) => setGenForm({ ...genForm, grade_level: e.target.value })} placeholder={t.allGrades} /></div>
            <div><label className="mb-1 block text-xs font-semibold">{t.dueDate}</label>
              <input type="date" className={`${inputCls} w-40`} value={genForm.due_date} onChange={(e) => setGenForm({ ...genForm, due_date: e.target.value })} /></div>
            <button className={btnPrimary} onClick={handleGenerate}>{t.generateInvoices}</button>
          </div>
        </Card>
      )}

      {showFeeForm && (
        <Card title={t.newFeeStructure}>
          <form onSubmit={handleCreateFee} className="grid gap-3 sm:grid-cols-3">
            <input className={inputCls} placeholder={t.feeName} required value={feeForm.name} onChange={(e) => setFeeForm({ ...feeForm, name: e.target.value })} />
            <select className={inputCls} value={feeForm.fee_type} onChange={(e) => setFeeForm({ ...feeForm, fee_type: e.target.value })}>
              {FEE_TYPES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <input className={inputCls} type="number" min="0" max="12" placeholder={t.gradeLevel} value={feeForm.grade_level} onChange={(e) => setFeeForm({ ...feeForm, grade_level: e.target.value })} />
            <input className={inputCls} placeholder={t.academicYear} value={feeForm.academic_year} onChange={(e) => setFeeForm({ ...feeForm, academic_year: e.target.value })} />
            <input className={inputCls} type="number" min="0" step="0.01" placeholder={`${t.amount} (ETB)`} required value={feeForm.amount} onChange={(e) => setFeeForm({ ...feeForm, amount: e.target.value })} />
            <input className={inputCls} placeholder={t.description} value={feeForm.description} onChange={(e) => setFeeForm({ ...feeForm, description: e.target.value })} />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setShowFeeForm(false)}>{t.cancel}</button>
              <button type="submit" className={btnPrimary}>{t.save}</button>
            </div>
          </form>
        </Card>
      )}

      {showInvoiceForm && (
        <Card title={t.newInvoice}>
          <form onSubmit={handleCreateInvoice} className="grid gap-3 sm:grid-cols-3">
            <input className={inputCls} type="number" min="1" placeholder={`${t.student} ID`} required value={invoiceForm.student_id} onChange={(e) => setInvoiceForm({ ...invoiceForm, student_id: e.target.value })} />
            <input className={inputCls} type="number" min="0.01" step="0.01" placeholder={`${t.total} (ETB)`} required value={invoiceForm.total_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, total_amount: e.target.value })} />
            <input className={inputCls} placeholder={t.academicYear} value={invoiceForm.academic_year} onChange={(e) => setInvoiceForm({ ...invoiceForm, academic_year: e.target.value })} />
            <input type="date" className={inputCls} value={invoiceForm.due_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })} />
            <input className={inputCls} placeholder={t.description} value={invoiceForm.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, description: e.target.value })} />
            <select className={inputCls} value={invoiceForm.fee_structure_id} onChange={(e) => setInvoiceForm({ ...invoiceForm, fee_structure_id: e.target.value })}>
              <option value="">{t.feeStructures}</option>
              {structures.map((f) => <option key={f.fee_structure_id} value={f.fee_structure_id}>{f.name} — {fmtCurrency(f.amount, lang)}</option>)}
            </select>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setShowInvoiceForm(false)}>{t.cancel}</button>
              <button type="submit" className={btnPrimary}>{t.submit}</button>
            </div>
          </form>
        </Card>
      )}

      {payingInvoice && (
        <Card title={`${t.recordPayment} — ${payingInvoice.invoice_number}`}>
          <form onSubmit={handlePayment} className="flex flex-wrap items-end gap-3">
            <div><label className="mb-1 block text-xs font-semibold">{t.paymentAmount} ({fmtCurrency(payingInvoice.balance, lang)})</label>
              <input type="number" min="0.01" step="0.01" max={payingInvoice.balance} className={`${inputCls} w-40`} required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-semibold">{t.paymentMethod}</label>
              <select className={`${inputCls} w-44`} value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select></div>
            <div><label className="mb-1 block text-xs font-semibold">{t.transactionReference}</label>
              <input className={`${inputCls} w-48`} value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} /></div>
            <button type="submit" className={btnPrimary}>{t.recordPayment}</button>
            <button type="button" className={btnSecondary} onClick={() => setPayingInvoice(null)}>{t.cancel}</button>
          </form>
        </Card>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-400">{t.loading}</p>
      ) : tab === "structures" ? (
        <Card>
          {structures.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t.noFeeStructures}</p> : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
                <thead><tr className="bg-slate-50/80 dark:bg-slate-800/60">
                  {[t.feeName, t.feeType, t.gradeLevel, t.academicYear, t.amount, t.status].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">{h}</th>
                  ))}
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {structures.map((f) => (
                    <tr key={f.fee_structure_id}>
                      <td className="px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">{f.name}</td>
                      <td className="px-4 py-2.5 text-sm text-slate-500">{f.fee_type}</td>
                      <td className="px-4 py-2.5 text-sm">{f.grade_level === 0 ? t.allGrades : f.grade_level}</td>
                      <td className="px-4 py-2.5 text-sm">{f.academic_year}</td>
                      <td className="px-4 py-2.5 text-sm font-semibold tabular-nums">{fmtCurrency(f.amount, lang)}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={f.is_active ? "ACTIVE" : "CANCELLED"} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-xs text-slate-500">{t.outstanding}</p>
              <p className="mt-1 text-xl font-bold text-rose-600">{fmtCurrency(outstandingTotal, lang)}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-xs text-slate-500">{t.invoices}</p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{invoices.length}</p>
            </div>
          </div>
          <Card title={t.invoices}>
            {invoices.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t.noInvoices}</p> : (
              <div className="space-y-3">
                {invoices.map((inv) => (
                  <div key={inv.invoice_id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                    <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setExpandedInvoice(expandedInvoice === inv.invoice_id ? null : inv.invoice_id)}>
                      <div className="flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-teal-600" />
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{inv.invoice_number}</p>
                          <p className="text-xs text-slate-400">
                            {inv.student ? `${inv.student.first_name || ""} ${inv.student.last_name || ""} (${inv.student.student_number || "Not issued"})` : `#${inv.student_id}`} · {inv.academic_year} · {fmtDate(inv.issued_at)}
                            {inv.due_date ? ` · ${t.dueDate}: ${fmtDate(inv.due_date)}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right text-xs text-slate-500">
                          <p>{t.total}: <span className="font-semibold text-slate-800 dark:text-slate-200">{fmtCurrency(inv.total_amount, lang)}</span></p>
                          <p>{t.balance}: <span className="font-semibold text-rose-600">{fmtCurrency(inv.balance, lang)}</span></p>
                        </div>
                        <StatusBadge status={inv.status} />
                      </div>
                    </button>
                    <div className="mt-2 flex gap-2">
                      {!["PAID", "CANCELLED"].includes(inv.status) && (
                        <button className={btnPrimary} onClick={() => setPayingInvoice(inv)}>{t.recordPayment}</button>
                      )}
                    </div>
                    {expandedInvoice === inv.invoice_id && inv.payments && inv.payments.length > 0 && (
                      <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 dark:border-slate-700">
                        {inv.payments.map((p) => (
                          <p key={p.invoice_payment_id} className="text-xs text-slate-600 dark:text-slate-300">
                            {fmtDate(p.paid_at)} · {fmtCurrency(p.amount, lang)} · {p.payment_method || "—"} {p.reference ? `· ${p.reference}` : ""}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
