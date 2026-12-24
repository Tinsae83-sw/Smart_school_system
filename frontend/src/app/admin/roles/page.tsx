"use client";

import { useEffect, useState } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useAdminTranslation } from "@/translations/admin";

type RoleData = { catalog: Record<string, string>; roles: string[]; grants: { role: string; permission: string }[] };

export default function RolePermissionsPage() {
  const tr = useAdminTranslation();
  const [data, setData] = useState<RoleData | null>(null);
  const [role, setRole] = useState("ADMIN");
  const [permissions, setPermissions] = useState<string[]>([]);

  useEffect(() => {
    const token = getToken("ADMIN");
    fetch(`${ADMIN_API_BASE}/roles/permissions`, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((value: RoleData) => setData(value))
      .catch(() => toast.error(tr("sessionLoadError")));
  }, [tr]);

  useEffect(() => {
    setPermissions(data?.grants.filter((grant) => grant.role === role).map((grant) => grant.permission) || []);
  }, [data, role]);

  async function save() {
    const token = getToken("ADMIN");
    const response = await fetch(`${ADMIN_API_BASE}/roles/${role}/permissions`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ permissions }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      toast.error(body?.error || tr("sessionLoadError"));
      return;
    }
    toast.success(tr("permissionsSaved"));
  }

  if (!data) return <p>{tr("sessionLoading")}</p>;
  return (
    <section className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">{tr("rolePermissionsTitle")}</h1>
      <p className="mt-2 text-sm text-slate-500">{tr("rolePermissionsDescription")}</p>
      <select value={role} onChange={(event) => setRole(event.target.value)} className="mt-6 rounded-lg border px-3 py-2 dark:bg-slate-800">
        {data.roles.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {Object.entries(data.catalog).map(([permission, description]) => (
          <label key={permission} className="flex gap-3 rounded-xl border p-4 dark:border-slate-700">
            <input type="checkbox" checked={permissions.includes(permission)} onChange={(event) => setPermissions((current) => event.target.checked ? [...current, permission] : current.filter((item) => item !== permission))} />
            <span><span className="block text-sm font-semibold">{permission}</span><span className="text-xs text-slate-500">{description}</span></span>
          </label>
        ))}
      </div>
      <button type="button" onClick={() => void save()} className="mt-6 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">{tr("savePermissions")}</button>
    </section>
  );
}
