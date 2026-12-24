"use client";

import { useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";

type SettingsPayload = { settings: Record<string, Record<string, unknown>>; gateways: { email: { configured: boolean; enabled: boolean }; sms: { configured: boolean; enabled: boolean } } };

export default function SystemSettingsPage() {
  const [payload, setPayload] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    const token = getToken("ADMIN");
    setLoading(true);
    try {
      const response = await fetch(`${ADMIN_API_BASE}/settings`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) throw new Error();
      setPayload(await response.json());
    } catch {
      toast.error("Unable to load system settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function save(key: string, value: Record<string, unknown>) {
    const token = getToken("ADMIN");
    const response = await fetch(`${ADMIN_API_BASE}/settings/${encodeURIComponent(key)}`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(value),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || "Unable to save setting.");
      return;
    }
    toast.success("Setting saved.");
    await load();
  }

  if (loading) return <p>Loading settings...</p>;
  if (!payload) return <p>Unable to load system settings.</p>;

  return (
    <section className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">System settings</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {Object.entries(payload.settings).map(([key, value]) => (
          <article key={key} className="rounded-xl border p-4 dark:border-slate-700">
            <h2 className="font-semibold">{key}</h2>
            <pre className="mt-3 overflow-x-auto rounded bg-slate-100 p-3 text-xs dark:bg-slate-900">{JSON.stringify(value, null, 2)}</pre>
            {key !== "email_gateway_status" && key !== "sms_gateway_status" && (
              <button type="button" onClick={() => {
                const text = window.prompt("JSON value", JSON.stringify(value));
                if (!text) return;
                try { void save(key, JSON.parse(text)); } catch { toast.error("Invalid JSON."); }
              }} className="mt-3 rounded-lg bg-teal-700 px-3 py-2 text-sm text-white">Edit JSON</button>
            )}
          </article>
        ))}
      </div>
      <div className="mt-6 rounded-xl border p-4 dark:border-slate-700">
        <h2 className="font-semibold">Gateway status</h2>
        <p className="mt-2 text-sm">Email: {payload.gateways.email.configured ? "Configured" : "Not configured"} · {payload.gateways.email.enabled ? "Enabled" : "Disabled"}</p>
        <p className="text-sm">SMS: not configured</p>
      </div>
    </section>
  );
}
