"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Discussion = {
  discussion_id: number;
  title: string;
  description: string;
  created_by: string;
  can_manage?: boolean;
  created_at: string;
  category: string;
  status: string;
  participant_count: number;
  message_count: number;
};

type DiscussionMessage = {
  message_id: number;
  discussion_id: number;
  sender_name: string;
  sender_role: string;
  content: string;
  timestamp: string;
  is_own?: boolean;
};

const CATEGORIES = ["General", "Academic", "Financial", "Facilities", "Events", "Policy"];

export default function DiscussionsPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [selectedDiscussion, setSelectedDiscussion] = useState<Discussion | null>(null);
  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [newDiscussion, setNewDiscussion] = useState({
    title: "",
    description: "",
    category: "General",
  });
  const [discussionErrors, setDiscussionErrors] = useState<Record<string, string>>({});
  const [messageError, setMessageError] = useState("");

  const loadDiscussions = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await ptsaFetch("/discussions");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setLoadError(body.error || "Unable to load discussions.");
        return;
      }
      const list: Discussion[] = await res.json();
      setDiscussions(list);
      setSelectedDiscussion((prev) =>
        prev ? list.find((d) => d.discussion_id === prev.discussion_id) || prev : null
      );
    } catch (error) {
      console.error("Error loading discussions:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (discussionId: number) => {
    setMessagesLoading(true);
    try {
      const res = await ptsaFetch(`/discussions/${discussionId}/messages`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error || "Failed to load messages.");
        return;
      }
      setMessages(await res.json());
    } catch (error) {
      console.error("Error loading messages:", error);
      toast.error("Failed to load discussion messages.");
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiscussions();
  }, [loadDiscussions]);

  useEffect(() => {
    if (selectedDiscussion) {
      loadMessages(selectedDiscussion.discussion_id);
    }
  }, [selectedDiscussion, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function createDiscussion() {
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      description: [v.required("Description"), v.maxLength(2000, "Description")],
      category: [v.enum(CATEGORIES, "Category")],
    };
    const { isValid, errors } = validateForm(newDiscussion, rules);
    if (!isValid) {
      setDiscussionErrors(errors);
      toast.error(t.fillTitleDesc);
      return;
    }
    setDiscussionErrors({});

    setCreating(true);
    try {
      const res = await ptsaFetch("/discussions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newDiscussion.title.trim(),
          description: newDiscussion.description.trim(),
          category: newDiscussion.category,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.discussionCreateFail);
        return;
      }
      setNewDiscussion({ title: "", description: "", category: "General" });
      setDiscussionErrors({});
      setShowCreateForm(false);
      await loadDiscussions();
      toast.success(t.discussionCreated);
    } catch (error) {
      console.error("Error creating discussion:", error);
      toast.error(t.discussionCreateFail);
    } finally {
      setCreating(false);
    }
  }

  async function sendMessage() {
    if (sending || !selectedDiscussion) return;
    const messageRules: ValidationRules = {
      content: [v.required("Message"), v.maxLength(2000, "Message")],
    };
    const { isValid, errors } = validateForm({ content: newMessage }, messageRules);
    if (!isValid) {
      setMessageError(errors.content ?? "");
      return;
    }
    setMessageError("");

    setSending(true);
    try {
      const res = await ptsaFetch(`/discussions/${selectedDiscussion.discussion_id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newMessage.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.messageSendFail);
        return;
      }
      setNewMessage("");
      await Promise.all([
        loadMessages(selectedDiscussion.discussion_id),
        loadDiscussions(),
      ]);
    } catch (error) {
      console.error("Error sending message:", error);
      toast.error(t.messageSendFail);
    } finally {
      setSending(false);
    }
  }

  async function toggleDiscussionStatus(discussion: Discussion) {
    const nextStatus = discussion.status === "Active" ? "Closed" : "Active";
    try {
      const res = await ptsaFetch(`/discussions/${discussion.discussion_id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.requestFailed);
        return;
      }
      toast.success(`Discussion marked as ${nextStatus}.`);
      await loadDiscussions();
    } catch {
      toast.error(t.requestFailed);
    }
  }

  async function deleteDiscussion(discussionId: number) {
    try {
      const res = await ptsaFetch(`/discussions/${discussionId}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || t.requestFailed);
        return;
      }
      setConfirmDeleteId(null);
      if (selectedDiscussion?.discussion_id === discussionId) {
        setSelectedDiscussion(null);
        setMessages([]);
      }
      toast.success("Discussion deleted.");
      await loadDiscussions();
    } catch {
      toast.error(t.requestFailed);
    }
  }

  function categoryLabel(cat: string): string {
    if (cat === "Academic") return t.categoryAcademic;
    if (cat === "Financial") return t.categoryFinancial;
    if (cat === "Facilities") return t.categoryFacilities;
    if (cat === "Events") return t.categoryEvents;
    if (cat === "Policy") return t.categoryPolicy;
    return t.priorityGeneral;
  }

  const filteredDiscussions = discussions.filter((d) => {
    if (categoryFilter !== "ALL" && d.category !== categoryFilter) return false;
    if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.created_by.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.discTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.discSubtitle}</p>
        </div>
        {!selectedDiscussion && (
          <button
            onClick={() => setShowCreateForm(true)}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
          >
            {t.startDiscussion}
          </button>
        )}
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadDiscussions} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {showCreateForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.newDiscussionTitle}</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.titleRequired}</label>
              <input
                type="text"
                value={newDiscussion.title}
                onChange={(e) => setNewDiscussion({ ...newDiscussion, title: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${discussionErrors.title ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                placeholder={t.discTitlePlaceholder}
              />
              {discussionErrors.title && <p className="mt-1 text-xs text-red-600">{discussionErrors.title}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.category}</label>
              <select
                value={newDiscussion.category}
                onChange={(e) => setNewDiscussion({ ...newDiscussion, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.descriptionRequired}</label>
              <textarea
                value={newDiscussion.description}
                onChange={(e) => setNewDiscussion({ ...newDiscussion, description: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none resize-none ${discussionErrors.description ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                rows={4}
                placeholder={t.discDescPlaceholder}
              />
              {discussionErrors.description && <p className="mt-1 text-xs text-red-600">{discussionErrors.description}</p>}
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={createDiscussion}
              disabled={creating}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {creating ? t.saving : t.startDiscussion}
            </button>
            <button
              onClick={() => setShowCreateForm(false)}
              disabled={creating}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingDiscussions}</div>
        </div>
      ) : !selectedDiscussion ? (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search discussions..."
              className="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm text-slate-900 dark:text-white focus:border-teal-500 outline-none"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">{t.all} ({t.category})</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">{t.all} ({t.statusLabel})</option>
              <option value="Active">{t.statusActive}</option>
              <option value="Closed">{t.statusClosed}</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.activeDiscussions}</h2>
            <div className="space-y-3">
              {filteredDiscussions.map((discussion) => (
                <div
                  key={discussion.discussion_id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition cursor-pointer"
                  onClick={() => setSelectedDiscussion(discussion)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            discussion.status === "Active"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {discussion.status === "Active" ? t.statusActive : t.statusClosed}
                        </span>
                        <span className="rounded-full bg-purple-50 dark:bg-purple-900/30 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-300">
                          {categoryLabel(discussion.category)}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{discussion.title}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{discussion.description}</p>
                      <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{t.startedBy} {discussion.created_by}</span>
                        <span>{new Date(discussion.created_at).toLocaleDateString(dateLocale)}</span>
                        <span>{discussion.participant_count} {t.participants}</span>
                        <span>{discussion.message_count} {t.messages}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {filteredDiscussions.length === 0 && (
                <p className="text-sm text-slate-400">{t.noDiscussions}</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4 mb-4">
            <div className="flex items-start gap-3 min-w-0">
              <button
                onClick={() => {
                  setSelectedDiscussion(null);
                  setMessages([]);
                }}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition shrink-0"
                aria-label="Back to discussions"
              >
                <svg className="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                </svg>
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      selectedDiscussion.status === "Active"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {selectedDiscussion.status === "Active" ? t.statusActive : t.statusClosed}
                  </span>
                  <span className="rounded-full bg-purple-50 dark:bg-purple-900/30 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-300">
                    {categoryLabel(selectedDiscussion.category)}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{selectedDiscussion.title}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">{selectedDiscussion.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => loadMessages(selectedDiscussion.discussion_id)}
                className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Refresh
              </button>
              {selectedDiscussion.can_manage && (
                <>
                  <button
                    onClick={() => toggleDiscussionStatus(selectedDiscussion)}
                    className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                  >
                    {selectedDiscussion.status === "Active" ? "Close Topic" : "Reopen Topic"}
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(selectedDiscussion.discussion_id)}
                    className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition"
                  >
                    {t.delete}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Messages */}
          <div className="space-y-3 mb-4 max-h-96 overflow-y-auto pr-1">
            {messagesLoading && messages.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">{t.loading}</p>
            ) : (
              messages.map((message) => (
                <div
                  key={message.message_id}
                  className={`rounded-xl p-4 border ${
                    message.is_own
                      ? "bg-teal-50/70 border-teal-200 dark:bg-teal-900/20 dark:border-teal-800"
                      : "bg-slate-50 border-slate-200 dark:bg-slate-900/50 dark:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center shrink-0">
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          {message.sender_name.charAt(0)}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{message.sender_name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{message.sender_role.replace(/_/g, " ")}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-400">{new Date(message.timestamp).toLocaleString(dateLocale)}</p>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{message.content}</p>
                </div>
              ))
            )}
            {!messagesLoading && messages.length === 0 && (
              <p className="text-sm text-slate-400 text-center py-8">{t.noMessages}</p>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Input */}
          {selectedDiscussion.status === "Closed" ? (
            <div className="rounded-xl bg-slate-100 dark:bg-slate-700/50 px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              This discussion is closed. Reopen it to post new messages.
            </div>
          ) : (
            <div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => {
                    setNewMessage(e.target.value);
                    if (messageError) setMessageError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={t.messagePlaceholder}
                  className={`flex-1 rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${messageError ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                />
                <button
                  onClick={sendMessage}
                  disabled={sending || !newMessage.trim()}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
                >
                  {sending ? "..." : t.send}
                </button>
              </div>
              {messageError && <p className="mt-1 text-xs text-red-600">{messageError}</p>}
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Delete discussion?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This will permanently remove the discussion thread and all of its messages.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => deleteDiscussion(confirmDeleteId)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
