"use client";

import { useCallback, useEffect, useState } from "react";
import { financeApi } from "@/lib/api";
import type { Budget, Expenditure, IncomeTransaction, PurchaseRequest } from "./types";

export function useFinanceData() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [expenditures, setExpenditures] = useState<Expenditure[]>([]);
  const [income, setIncome] = useState<IncomeTransaction[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [budRes, expRes, incRes, reqRes] = await Promise.all([
        financeApi.get("/budgets"),
        financeApi.get("/expenditures"),
        financeApi.get("/income"),
        financeApi.get("/purchase-requests"),
      ]);

      if (budRes.ok) setBudgets(await budRes.json());
      if (expRes.ok) setExpenditures(await expRes.json());
      if (incRes.ok) setIncome(await incRes.json());
      if (reqRes.ok) setPurchaseRequests(await reqRes.json());
    } catch (error) {
      console.error("Failed to fetch financial data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const updatePurchaseRequest = useCallback(
    async (requestId: number, action: "approve" | "reject") => {
      try {
        const res = await financeApi.post(`/purchase-requests/${requestId}/${action}`, {});
        if (res.ok) {
          fetchData();
        }
      } catch (error) {
        console.error(`Failed to ${action} request:`, error);
      }
    },
    [fetchData]
  );

  return {
    budgets,
    expenditures,
    income,
    purchaseRequests,
    loading,
    fetchData,
    updatePurchaseRequest,
  };
}
