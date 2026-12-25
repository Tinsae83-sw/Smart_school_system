"use client";

import { useCallback, useEffect, useState } from "react";
import { principalApi } from "@/lib/api";
import { Card, StatusBadge, fmtCurrency, fmtDate, inputCls, btnPrimary, btnSecondary, btnDanger, useFinanceModuleLang } from "./shared";

type ProposalItem = {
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
  proposer?: { full_name?: string };
  department?: { name?: string } | null;
  items: ProposalItem[];
};

export function PrincipalProposalReview({ onReviewed }: { onReviewed?: () => void }) {
  const { lang, t } = useFinanceModuleLang();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [comments, setComments] = useState("");
  const [approvedAmounts, setApprovedAmounts] = useState<Record<number, string>>({});
  const [statusFilter, setStatusFilter] = useState("SUBMITTED");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      const res = await principalApi.get(`/financial/budget-proposals${qs}`);
      if (res.ok) setProposals(await res.json());
      else setError(t.error);
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, t.error]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleReview(id: number, decision: "APPROVED" | "REJECTED" | "REVISION_REQUESTED") {
    if ((decision === "REJECTED" || decision === "REVISION_REQUESTED") && comments.trim().length < 3) {
      setError(`${t.reviewComments} (${t.required})`);
      return;
    }
    if (!window.confirm(`${decision === "APPROVED" ? t.approve : decision === "REJECTED" ? t.reject : t.requestRevision} — ${proposals.find((p) => p.annual_budget_id === id)?.title || ""}?`)) {
      return;
    }
    setReviewing(id);
    setError("");
    try {
      const proposal = proposals.find((p) => p.annual_budget_id === id);
      const approved_items = decision === "APPROVED" && proposal
        ? proposal.items.map((i) => ({
            budget_item_id: i.budget_item_id,
            approved_amount: approvedAmounts[i.budget_item_id] !== undefined && approvedAmounts[i.budget_item_id] !== ""
              ? Number(approvedAmounts[i.budget_item_id])
              : Number(i.requested_amount),
          }))
        : undefined;
      const res = await principalApi.post(`/financial/budget-proposals/${id}/review`, {
        decision,
        comments: comments.trim() || undefined,
        approved_items,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || data.message || t.error);
        return;
      }
      setReviewing(null);
      setComments("");
      setApprovedAmounts({});
      await load();
      onReviewed?.();
    } catch {
      setError(t.error);
    } finally {
      setReviewing(null);
    }
  }

  const submitted = proposals.filter((p) => p.status === "SUBMITTED");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.budgetProposals}</h2>
        <select className={`${inputCls} w-auto`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          {["SUBMITTED", "APPROVED", "REJECTED", "REVISION_REQUESTED", "DRAFT", ""].map((s) => (
            <option key={s} value={s}>{s ? s.replace(/_/g, " ") : t.status}</option>
          ))}
        </select>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">{error}</div>}

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-400">{t.loading}</p>
      ) : proposals.length === 0 ? (
        <Card><p className="py-6 text-center text-sm text-slate-400">{t.noProposals}</p></Card>
      ) : (
        proposals.map((p) => (
          <Card key={p.annual_budget_id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{p.title}</h3>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {p.academic_year} · {p.department?.name || "—"} · {t.proposedBy}: {p.proposer?.full_name || "—"} · {fmtDate(p.submitted_at || p.created_at)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{fmtCurrency(p.total_requested, lang)}</p>
                <p className="text-[11px] text-slate-400">{t.totalRequested}</p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-700">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60">
                    <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase text-slate-500">{t.category}</th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase text-slate-500">{t.description}</th>
                    <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-slate-500">{t.requestedAmount}</th>
                    {p.status === "SUBMITTED" && (
                      <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-slate-500">{t.approvedAmount}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {p.items.map((i) => (
                    <tr key={i.budget_item_id}>
                      <td className="px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-200">{i.category}</td>
                      <td className="px-3 py-2 text-sm text-slate-500">{i.description || "—"}</td>
                      <td className="px-3 py-2 text-right text-sm tabular-nums">{fmtCurrency(i.requested_amount, lang)}</td>
                      {p.status === "SUBMITTED" && (
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className={`${inputCls} w-32 text-right`}
                            placeholder={String(i.requested_amount)}
                            value={approvedAmounts[i.budget_item_id] ?? ""}
                            onChange={(e) => setApprovedAmounts({ ...approvedAmounts, [i.budget_item_id]: e.target.value })}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {p.status === "SUBMITTED" && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-700">
                <textarea
                  className={`${inputCls} min-h-[70px]`}
                  placeholder={t.reviewComments}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <button className={btnPrimary} disabled={reviewing === p.annual_budget_id} onClick={() => handleReview(p.annual_budget_id, "APPROVED")}>
                    {t.approve}
                  </button>
                  <button className={btnSecondary} disabled={reviewing === p.annual_budget_id} onClick={() => handleReview(p.annual_budget_id, "REVISION_REQUESTED")}>
                    {t.requestRevision}
                  </button>
                  <button className={btnDanger} disabled={reviewing === p.annual_budget_id} onClick={() => handleReview(p.annual_budget_id, "REJECTED")}>
                    {t.reject}
                  </button>
                </div>
              </div>
            )}
            {p.review_comments && p.status !== "SUBMITTED" && (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {t.reviewComments}: {p.review_comments}
              </p>
            )}
          </Card>
        ))
      )}
      {submitted.length === 0 && statusFilter === "SUBMITTED" && !loading && (
        <p className="text-center text-xs text-slate-400">—</p>
      )}
    </div>
  );
}
