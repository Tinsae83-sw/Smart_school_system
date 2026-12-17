"use client";

import type { ChangeEvent, FormEvent } from "react";
import type { Budget } from "./types";
import {
  FINANCE_CATEGORIES,
  FINANCE_INCOME_SOURCES,
  FINANCE_PRIORITIES,
  FINANCE_REQUEST_CATEGORIES,
  translateFinanceValue,
} from "./utils";
import { useFinanceTranslations } from "./useFinanceTranslations";
import type { FinanceFormData, FinanceModalType } from "./useFinanceForm";

type Props = {
  modalType: FinanceModalType;
  formData: FinanceFormData;
  budgets: Budget[];
  onInputChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
};

export function FinanceModal({ modalType, formData, budgets, onInputChange, onSubmit, onClose }: Props) {
  const { t } = useFinanceTranslations();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-lg sm:p-7 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">
            {modalType === "expenditure" && t.expenditureModal}
            {modalType === "income" && t.incomeModal}
            {modalType === "request" && t.requestModal}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          {modalType === "expenditure" && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.budget}</label>
                <select
                  name="budget_id"
                  value={formData.budget_id}
                  onChange={onInputChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  <option value="">{t.selectBudget}</option>
                  {budgets.map((bud) => (
                    <option key={bud.budget_id} value={bud.budget_id}>
                      {bud.budget_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.category}</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={onInputChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  <option value="">{t.selectCategory}</option>
                  {FINANCE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateFinanceValue(cat, t)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.description}</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={onInputChange}
                  required
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.amountETB}</label>
                  <input
                    type="number"
                    name="amount"
                    value={formData.amount}
                    onChange={onInputChange}
                    required
                    step="0.01"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.date}</label>
                  <input
                    type="date"
                    name="expenditure_date"
                    value={formData.expenditure_date}
                    onChange={onInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>
            </>
          )}

          {modalType === "income" && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.incomeSource}</label>
                <select
                  name="income_source"
                  value={formData.income_source}
                  onChange={onInputChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  <option value="">{t.selectSource}</option>
                  {FINANCE_INCOME_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {translateFinanceValue(src, t)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.description}</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={onInputChange}
                  required
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.amountETB}</label>
                  <input
                    type="number"
                    name="amount"
                    value={formData.amount}
                    onChange={onInputChange}
                    required
                    step="0.01"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.date}</label>
                  <input
                    type="date"
                    name="income_date"
                    value={formData.income_date}
                    onChange={onInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>
            </>
          )}

          {modalType === "request" && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.itemName}</label>
                <input
                  type="text"
                  name="item_name"
                  value={formData.item_name}
                  onChange={onInputChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.quantity}</label>
                  <input
                    type="number"
                    name="quantity"
                    value={formData.quantity}
                    onChange={onInputChange}
                    required
                    min="1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.unitCost}</label>
                  <input
                    type="number"
                    name="unit_cost"
                    value={formData.unit_cost}
                    onChange={onInputChange}
                    required
                    step="0.01"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.category}</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={onInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  >
                    <option value="">{t.selectCategory}</option>
                    {FINANCE_REQUEST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {translateFinanceValue(cat, t)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t.priority}</label>
                  <select
                    name="priority"
                    value={formData.priority}
                    onChange={onInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  >
                    {FINANCE_PRIORITIES.map((pri) => (
                      <option key={pri} value={pri}>
                        {translateFinanceValue(pri, t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.justification}</label>
                <textarea
                  name="justification"
                  value={formData.justification}
                  onChange={onInputChange}
                  required
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 transition"
            >
              {t.newRequest}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

