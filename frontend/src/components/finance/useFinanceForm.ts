"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { financeApi } from "@/lib/api";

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

export function useFinanceForm(fetchData: () => Promise<void> | void) {
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<FinanceModalType>("expenditure");
  const [formData, setFormData] = useState(initialFormData);

  function openModal(type: FinanceModalType) {
    setModalType(type);
    setFormData({ ...initialFormData, priority: "MEDIUM" });
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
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
    openModal,
    closeModal,
    handleInputChange,
    handleSubmit,
  };
}
