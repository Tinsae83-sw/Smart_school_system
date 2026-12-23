"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { financeApi } from "@/lib/api";
import { v, validateForm, validateField, type ValidationRules } from "@/lib/validation";

export type FinanceModalType = "expenditure" | "income" | "request";

const initialFormData = {
  budget_id: "",
  category: "",
  description: "",
  amount: "",
  expenditure_date: "",
  income_source: "",
  income_date: "",
  item_name: "",
  quantity: "",
  unit_cost: "",
  priority: "MEDIUM",
  justification: "",
};

export type FinanceFormData = typeof initialFormData;

const expenditureRules: ValidationRules = {
  budget_id: [v.required("Budget")],
  category: [v.required("Category")],
  description: [v.required("Description"), v.maxLength(500, "Description")],
  amount: [v.required("Amount"), v.positive("Amount")],
  expenditure_date: [v.required("Date"), v.date("Date")],
};

const incomeRules: ValidationRules = {
  income_source: [v.required("Income source")],
  description: [v.required("Description"), v.maxLength(500, "Description")],
  amount: [v.required("Amount"), v.positive("Amount")],
  income_date: [v.required("Date"), v.date("Date")],
};

const requestRules: ValidationRules = {
  item_name: [v.required("Item name"), v.maxLength(200, "Item name")],
  quantity: [v.required("Quantity"), v.number({ label: "Quantity", min: 1, integer: true })],
  unit_cost: [v.required("Unit cost"), v.nonNegative("Unit cost")],
  category: [v.required("Category")],
  priority: [v.required("Priority")],
  justification: [v.required("Justification"), v.maxLength(1000, "Justification")],
};

function rulesFor(type: FinanceModalType): ValidationRules {
  if (type === "income") return incomeRules;
  if (type === "request") return requestRules;
  return expenditureRules;
}

export function useFinanceForm(fetchData: () => Promise<void> | void) {
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<FinanceModalType>("expenditure");
  const [formData, setFormData] = useState(initialFormData);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function openModal(type: FinanceModalType) {
    setModalType(type);
    setFormData({ ...initialFormData, priority: "MEDIUM" });
    setFieldErrors({});
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    const rules = rulesFor(modalType)[name];
    if (rules) {
      setFieldErrors((prev) => ({ ...prev, [name]: validateField(value, rules, { ...formData, [name]: value }) ?? "" }));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const rules = rulesFor(modalType);
    const { isValid, errors } = validateForm(formData as unknown as Record<string, unknown>, rules);
    setFieldErrors(errors);
    if (!isValid) return;
    try {
      let url = "";
      let payload: Record<string, unknown> = {};

      if (modalType === "expenditure") {
        url = "/expenditures";
        payload = {
          budget_id: parseInt(formData.budget_id),
          category: formData.category,
          description: formData.description,
          amount: parseFloat(formData.amount),
          expenditure_date: formData.expenditure_date,
        };
      } else if (modalType === "income") {
        url = "/income";
        payload = {
          income_source: formData.income_source,
          amount: parseFloat(formData.amount),
          description: formData.description,
          income_date: formData.income_date,
        };
      } else if (modalType === "request") {
        url = "/purchase-requests";
        payload = {
          item_name: formData.item_name,
          quantity: parseInt(formData.quantity),
          unit_cost: parseFloat(formData.unit_cost),
          total_cost: parseFloat(formData.quantity) * parseFloat(formData.unit_cost),
          category: formData.category,
          priority: formData.priority,
          justification: formData.justification,
        };
      }

      const res = await financeApi.post(url, payload);

      if (res.ok) {
        closeModal();
        fetchData();
      }
    } catch (error) {
      console.error("Failed to submit:", error);
    }
  }

  return {
    showModal,
    modalType,
    formData,
    fieldErrors,
    openModal,
    closeModal,
    handleInputChange,
    handleSubmit,
  };
}
