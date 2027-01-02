"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { API_BASE, API_ORIGIN } from "@/lib/api";
import { getAuthenticatedRole, getToken, getUser, updateStoredUser, UserRole } from "@/lib/auth";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRouter } from "next/navigation";

type NotificationItem = {
  id: number;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  linkUrl?: string | null;
};

type NotificationResponse = {
  unreadCount: number;
  notifications: NotificationItem[];
};

export default function NotificationCenter({ role: panelRole }: { role?: UserRole }) {
  const { language } = useLanguage();
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<NotificationItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [error, setError] = useState("");
  const [showParentViewLink, setShowParentViewLink] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const role = panelRole || getAuthenticatedRole();
    if (!role || role === "PARENT" || role === "STUDENT") {
      setShowParentViewLink(false);
      return;
    }
    const localUser = getUser(role);
    if (localUser?.has_parent_profile === true) {
      setShowParentViewLink(true);
      return;
    }
    if (localUser?.has_parent_profile === false) {
      setShowParentViewLink(false);
      return;
    }
    const token = getToken(role);
    if (!token) return;
    let active = true;
    fetch(`${API_BASE}/auth/profile`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!active || !payload?.data) return;
        const hasParent = Boolean(payload.data.has_parent_profile);
        updateStoredUser(role, { has_parent_profile: hasParent });
        setShowParentViewLink(hasParent);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [panelRole]);

  const loadNotifications = useCallback(async () => {
    const role = panelRole || getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    if (!token) return;

    const response = await fetch(`${API_BASE}/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error("Unable to load notifications.");
    }

    const data = (await response.json()) as NotificationResponse;
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
    setError("");
  }, [panelRole]);

  useEffect(() => {
    const role = panelRole || getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    if (!token) return;

    let active = true;
    const refresh = () => {
      loadNotifications().catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load notifications.");
        }
      });
    };

    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || API_ORIGIN;
    const socket: Socket = io(socketUrl, {
      auth: { token },
      withCredentials: true,
    });
    socket.on("connect", refresh);
    socket.on("new_notification", refresh);
    socket.on("notification_read", refresh);
    socket.on("notifications_read_all", refresh);
    refresh();

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);

    return () => {
      active = false;
      document.removeEventListener("mousedown", closeOnOutsideClick);
      socket.disconnect();
    };
  }, [loadNotifications, panelRole]);

  async function markRead(notificationId: number) {
    const role = panelRole || getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    if (!token) return;

    try {
      const response = await fetch(`${API_BASE}/notifications/${notificationId}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to mark notification as read.");
      setNotifications((current) => current.map((item) =>
        item.id === notificationId ? { ...item, read: true } : item
      ));
      setUnreadCount((current) => Math.max(0, current - 1));
      setError("");
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Unable to mark notification as read.");
    }
  }

  async function markAllRead() {
    const role = panelRole || getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    if (!token) return;

    try {
      const response = await fetch(`${API_BASE}/notifications/read-all`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to mark notifications as read.");
      setNotifications((current) => current.map((item) => ({ ...item, read: true })));
      setUnreadCount(0);
      setError("");
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Unable to mark notifications as read.");
    }
  }

  async function openNotificationDetail(notification: NotificationItem) {
    setIsOpen(false);
    if (!notification.read) void markRead(notification.id);

    // Go straight to the exact record when a safe destination link exists — no intermediate popup.
    if (notification.linkUrl && notification.linkUrl.startsWith("/") && !notification.linkUrl.startsWith("//")) {
      router.push(notification.linkUrl);
      return;
    }

    setSelectedNotification(notification);
    setDetailError("");
    setDetailLoading(true);

    const role = panelRole || getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    if (!token) {
      setDetailLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/notifications/${notification.id}`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || (language === "am" ? "ማሳወቂያውን መጫን አልተቻለም።" : "Unable to load notification details."));
      }
      const detail = (await response.json()) as NotificationItem;
      if (detail.linkUrl && detail.linkUrl.startsWith("/") && !detail.linkUrl.startsWith("//")) {
        setSelectedNotification(null);
        router.push(detail.linkUrl);
        return;
      }
      setSelectedNotification({ ...detail, read: true });
    } catch (loadError) {
      setDetailError(
        loadError instanceof Error
          ? loadError.message
          : (language === "am" ? "ማሳወቂያውን መጫን አልተቻለም።" : "Unable to load notification details.")
      );
    } finally {
      setDetailLoading(false);
    }
  }

  const text = language === "am"
    ? {
        title: "ማሳወቂያዎች",
        markAll: "ሁሉንም እንደተነበቡ ምልክት አድርግ",
        empty: "ምንም ማሳወቂያ የለም",
        unread: "ያልተነበቡ",
        read: "ተነብቧል",
        open: "ማሳወቂያዎችን ክፈት",
        close: "ዝጋ",
        loading: "በመጫን ላይ...",
        openRecord: "መዝገቡን ክፈት",
        type: "አይነት",
        date: "ቀን",
        message: "መልዕክት",
      }
    : {
        title: "Notifications",
        markAll: "Mark all as read",
        empty: "No notifications",
        unread: "unread",
        read: "Read",
        open: "Open notifications",
        close: "Close",
        loading: "Loading...",
        openRecord: "Open record",
        type: "Type",
        date: "Date",
        message: "Message",
      };

  return (
    <div className="relative flex items-center gap-2" ref={rootRef}>
      {showParentViewLink && (
        <Link
          href="/parent"
          className="inline-flex h-9 items-center rounded-lg border border-teal-200 bg-teal-50 px-2.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-900/30 dark:text-teal-200 dark:hover:bg-teal-900/50"
        >
          {language === "am" ? "የወላጅ እይታ" : "Parent view"}
        </Link>
      )}
      <button
        type="button"
        aria-label={`${text.open}${unreadCount ? `, ${unreadCount} ${text.unread}` : ""}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 004 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-5 text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <section
          data-app-popover
          aria-label={text.title}
          className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-700">
            <h2 className="text-sm font-semibold">{text.title}</h2>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-300">
                {text.markAll}
              </button>
            )}
          </div>
          {error && <p role="alert" className="px-4 py-2 text-xs text-rose-600 dark:text-rose-300">{error}</p>}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">{text.empty}</p>
            ) : notifications.map((notification) => (
              <button
                type="button"
                key={notification.id}
                onClick={() => void openNotificationDetail(notification)}
                className={`block w-full border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/60 ${notification.read ? "" : "bg-teal-50/60 dark:bg-teal-900/20"}`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-sm font-semibold">{notification.title}</span>
                  {!notification.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-600" aria-label={text.unread} />}
                </span>
                <span className="mt-1 block line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{notification.body}</span>
                <span className="mt-2 block text-[11px] text-slate-400">
                  {new Date(notification.createdAt).toLocaleString(language === "am" ? "am-ET" : "en-US")}
                  {notification.read ? ` · ${text.read}` : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {selectedNotification && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notification-detail-title"
          onClick={() => setSelectedNotification(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                  {selectedNotification.type}
                </span>
                <h2 id="notification-detail-title" className="mt-2 break-words text-lg font-bold text-slate-900 dark:text-slate-100">
                  {selectedNotification.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label={text.close}
                onClick={() => setSelectedNotification(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  <strong className="font-semibold text-slate-700 dark:text-slate-300">{text.type}:</strong>{" "}
                  {selectedNotification.type}
                </span>
                <span>
                  <strong className="font-semibold text-slate-700 dark:text-slate-300">{text.date}:</strong>{" "}
                  {new Date(selectedNotification.createdAt).toLocaleString(language === "am" ? "am-ET" : "en-US")}
                </span>
              </div>

              {detailError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                  {detailError}
                </p>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {text.message}
                </p>
                {detailLoading && !selectedNotification.body ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">{text.loading}</p>
                ) : (
                  <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-700 dark:text-slate-200">
                    {selectedNotification.body}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedNotification(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {text.close}
              </button>
              {selectedNotification.linkUrl?.startsWith("/") && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedNotification.linkUrl!;
                    setSelectedNotification(null);
                    router.push(target);
                  }}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700"
                >
                  {text.openRecord}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
