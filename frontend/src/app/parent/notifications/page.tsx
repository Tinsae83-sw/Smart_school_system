"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, CalendarDays, ChartColumn, CheckCheck, ClipboardList, MessageCircle, Users, Wallet } from "lucide-react";
import { useParent } from "../ParentContext";
import { Card, EmptyState, LoadFailed, PageHeader, PageSkeleton, Tabs } from "../ui";
import { useParentData, useParentDates, useParentText } from "../useParentData";

type Notification = { id: number; type: string; title: string; body: string; read: boolean; created_at: string };

// Where a parent can read more about each kind of notification
const KINDS: Record<string, { icon: typeof Bell; href?: string }> = {
  ATTENDANCE: { icon: CalendarDays, href: "/parent/attendance" },
  GRADE: { icon: ChartColumn, href: "/parent/grades" },
  ASSIGNMENT: { icon: ClipboardList, href: "/parent/assignments" },
  EVALUATION: { icon: Users, href: "/parent/conduct" },
  MESSAGE: { icon: MessageCircle, href: "/parent/messages" },
  PAYMENT: { icon: Wallet },
};

export default function NotificationsPage() {
  const { authFetch } = useParent();
  const t = useParentText();
  const n = t.notifications;
  const dates = useParentDates();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const { data, failed, reload, update } = useParentData<Notification[]>("/api/parent/notifications");

  if (failed) {
    return (
      <div className="max-w-3xl space-y-6">
        <PageHeader title={n.title} />
        <LoadFailed onRetry={reload} />
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const unread = data.filter((item) => !item.read);
  const visible = filter === "unread" ? unread : data;

  async function markRead(id: number | "all") {
    setSaving(true);
    setSaveFailed(false);
    try {
      await authFetch("/api/parent/notifications/read", { method: "POST", body: JSON.stringify({ notificationId: id }) });
      update((items) => items.map((item) => (id === "all" || item.id === id ? { ...item, read: true } : item)));
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={n.title}
        action={unread.length > 0 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => markRead("all")}
            className="inline-flex items-center gap-2 rounded-xl border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/30 px-4 py-2 text-sm font-semibold text-orange-800 dark:text-orange-300 transition hover:bg-orange-100 dark:hover:bg-orange-900/50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <CheckCheck aria-hidden className="w-4 h-4" />
            {n.markAllRead}
          </button>
        )}
      />

      {saveFailed && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{n.markFailed}</p>}

      <Tabs
        label={n.title}
        active={filter}
        onChange={setFilter}
        tabs={[
          { key: "all", label: `${n.all} (${data.length})` },
          { key: "unread", label: `${n.unread} (${unread.length})` },
        ]}
      />

      {visible.length === 0 ? (
        <EmptyState message={filter === "unread" ? n.noUnread : n.noneYet} icon={<Bell aria-hidden className="w-10 h-10" />} />
      ) : (
        <ul className="space-y-3">
          {visible.map((item) => {
            const { icon: Icon, href } = KINDS[item.type] ?? { icon: Bell };
            return (
              <li key={item.id}>
                <Card className={`flex items-start gap-4 p-4 sm:p-5 ${item.read ? "" : "ring-1 ring-orange-300 dark:ring-orange-700"}`}>
                  <div className="flex w-10 h-10 flex-shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400">
                    <Icon aria-hidden className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className={`break-words text-slate-900 dark:text-white ${item.read ? "font-medium" : "font-bold"}`}>
                      {item.title}
                      {!item.read && <span className="ml-2 inline-block w-2 h-2 rounded-full bg-orange-500 align-middle"><span className="sr-only">{n.unread}</span></span>}
                    </h2>
                    <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">{item.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{dates.dateTime(item.created_at)}</span>
                      {href && (
                        <Link
                          href={href}
                          onClick={() => { if (!item.read) void markRead(item.id); }}
                          className="font-semibold text-orange-700 dark:text-orange-400 hover:underline"
                        >
                          {n.open}
                        </Link>
                      )}
                      {!item.read && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => markRead(item.id)}
                          className="font-semibold text-slate-600 dark:text-slate-300 hover:underline disabled:opacity-60"
                        >
                          {n.markRead}
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
