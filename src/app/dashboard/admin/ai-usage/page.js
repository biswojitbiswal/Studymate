"use client";

import { useState } from "react";
import AIUsagePolicies from "./AIUsagePolicies";
import AdminUsageOverview from "@/components/admin/ai-usage/AdminUsageOverview";

export default function AIUsagePage() {
  const [tab, setTab] = useState("overview");
  const tabs = [
    { id: "overview", label: "Usage overview" },
    { id: "policies", label: "Policies" },
  ];
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div
        role="tablist"
        aria-label="AI usage sections"
        className="inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1"
      >
        {tabs.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`usage-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`usage-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => setTab(item.id)}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? tabs.length - 1
                    : (index +
                        (event.key === "ArrowRight" ? 1 : -1) +
                        tabs.length) %
                      tabs.length;
              setTab(tabs[next].id);
              document.getElementById(`usage-tab-${tabs[next].id}`)?.focus();
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${tab === item.id ? "bg-blue-600 text-white" : "text-slate-500 hover:bg-slate-50"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`usage-panel-${tab}`}
        aria-labelledby={`usage-tab-${tab}`}
      >
        {tab === "overview" ? <AdminUsageOverview /> : <AIUsagePolicies />}
      </div>
    </div>
  );
}
