"use client";

import { useEffect, useState } from "react";
import type { FinanceTab } from "./types";

export function useFinanceTabs() {
  const [activeTab, setActiveTab] = useState<FinanceTab>("budget");

  useEffect(() => {
    function syncActiveTab() {
      const section = window.location.hash.slice(1);
      let tab: FinanceTab = "budget";
      if (section === "income" || section === "expenditures" || section === "requests" || section === "report") {
        tab = section;
      }
      setActiveTab(tab);
      if (section) {
        window.requestAnimationFrame(() => {
          document.getElementById("finance-sections")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    }

    syncActiveTab();
    window.addEventListener("hashchange", syncActiveTab);
    return () => window.removeEventListener("hashchange", syncActiveTab);
  }, []);

  function selectTab(tab: FinanceTab) {
    setActiveTab(tab);
    const hash = tab === "budget" ? "" : `#${tab}`;
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    } else if (hash) {
      document.getElementById("finance-sections")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return { activeTab, selectTab };
}
