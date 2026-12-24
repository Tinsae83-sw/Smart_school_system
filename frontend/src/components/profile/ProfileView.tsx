"use client";

import { KeyboardEvent, useState } from "react";
import { CalendarDays, CircleCheck, Clock, KeyRound, RefreshCw, UserRound } from "lucide-react";
import { useProfile } from "./ProfileContext";
import { cardClass } from "@/app/registeral/components/shared";
import DetailsForm from "./DetailsForm";
import PasswordForm from "./PasswordForm";
import ProfileHero from "./ProfileHero";

const TABS = [
  { id: "details", label: "Personal details", icon: UserRound },
  { id: "security", label: "Password", icon: KeyRound },
] as const;
type TabId = (typeof TABS)[number]["id"];

function formatDate(value: string | null, withTime = false): string {
  if (!value) return "Not recorded";
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    ...(withTime && { timeStyle: "short" }),
  });
}

/** Full profile page, shared by every panel that wraps its layout in ProfileProvider. */
export default function ProfileView() {
  const { profile, error, reload } = useProfile();
  const [tab, setTab] = useState<TabId>("details");

  function handleTabKeys(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next: TabId = tab === "details" ? "security" : "details";
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  if (!profile && error) {
    return (
      <div className={`${cardClass} mx-auto mt-16 max-w-md p-8 text-center`}>
        <h1 className="text-lg font-bold">Your profile didn&apos;t load</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{error}</p>
        <button
          type="button"
          onClick={() => void reload()}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 !text-sm !font-semibold text-white transition hover:bg-teal-700"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-5xl animate-pulse space-y-6" role="status" aria-label="Loading your profile">
        <div className="h-52 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  const facts = [
    { label: "Status", value: profile.is_active ? "Active" : "Inactive", icon: CircleCheck },
    { label: "Last sign-in", value: formatDate(profile.last_login, true), icon: Clock },
    { label: "Member since", value: formatDate(profile.created_at), icon: CalendarDays },
  ];

  return (
    // Bottom space keeps the floating "Reset password" link off the save button.
    <div className="mx-auto max-w-5xl space-y-6 pb-14">
      <div>
        <h1 className="text-2xl font-bold">My profile</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Update your details, photo, and password.</p>
      </div>

      <ProfileHero profile={profile} />

      <dl className="grid gap-4 sm:grid-cols-3">
        {facts.map(({ label, value, icon: Icon }) => (
          <div key={label} className={`${cardClass} flex items-center gap-3 p-4`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-600 dark:bg-teal-600 dark:text-white">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="text-balance text-sm font-semibold text-slate-900 dark:text-white">{value}</dd>
            </div>
          </div>
        ))}
      </dl>

      <section className={cardClass}>
        <div
          role="tablist"
          aria-label="Profile sections"
          onKeyDown={handleTabKeys}
          className="flex gap-1 border-b border-slate-200 px-4 dark:border-slate-700"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const selected = tab === id;
            return (
              <button
                key={id}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`panel-${id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(id)}
                className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3.5 !text-sm !font-semibold transition ${
                  selected
                    ? "border-orange-600 text-slate-900 dark:text-white"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>
        {/* Both panels stay mounted so switching tabs never discards typed changes. */}
        <div id="panel-details" role="tabpanel" aria-labelledby="tab-details" hidden={tab !== "details"} className="p-6">
          <DetailsForm profile={profile} />
        </div>
        <div id="panel-security" role="tabpanel" aria-labelledby="tab-security" hidden={tab !== "security"} className="p-6">
          <PasswordForm />
        </div>
      </section>
    </div>
  );
}
