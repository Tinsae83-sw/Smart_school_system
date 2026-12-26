"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { API_BASE, API_ORIGIN } from "@/lib/api";
import { getAuthenticatedRole, getToken, UserRole } from "@/lib/auth";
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
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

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

  const text = language === "am"
    ? { title: "ማሳወቂያዎች", markAll: "ሁሉንም እንደተነበቡ ምልክት አድርግ", empty: "ምንም ማሳወቂያ የለም", unread: "ያልተነበቡ", read: "ተነብቧል", open: "ማሳወቂያዎችን ክፈት" }
    : { title: "Notifications", markAll: "Mark all as read", empty: "No notifications", unread: "unread", read: "Read", open: "Open notifications" };

  return (
    <div className="relative" ref={rootRef}>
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
                onClick={() => {
                  if (!notification.read) void markRead(notification.id);
                  if (notification.linkUrl?.startsWith("/")) router.push(notification.linkUrl);
                }}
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
    </div>
  );
}
