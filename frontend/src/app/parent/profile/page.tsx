"use client";

import { useEffect, useState } from "react";
import { useParent } from "../ParentContext";
import { getUser } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";
import { v, validateForm, normalizePhone } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";

type Feedback = { ok: boolean; text: string };

const SAVE_BUTTON = "ml-auto rounded-xl bg-orange-600 px-6 py-3 text-white font-semibold hover:bg-orange-700 transition disabled:opacity-60 disabled:cursor-wait focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-800";

function FeedbackMessage({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) return null;
  return (
    <p role={feedback.ok ? "status" : "alert"} className={`text-sm font-medium ${feedback.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
      {feedback.text}
    </p>
  );
}

export default function ProfilePage() {
  const { profile, authFetch, refreshProfile, children } = useParent();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const p = t.profile;
  const c = t.common;
  const [profileFirstName, setProfileFirstName] = useState("");
  const [profileMiddleName, setProfileMiddleName] = useState("");
  const [profileLastName, setProfileLastName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileLanguage, setProfileLanguage] = useState("");
  const [profileRelationship, setProfileRelationship] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<"profile" | "password" | null>(null);

  // Change password states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    const fallbackUser = getUser('PARENT');
    const source = profile || fallbackUser;

    if (source) {
      const nameParts = source as typeof source & {
        first_name?: string | null;
        middle_name?: string | null;
        last_name?: string | null;
      };
      setProfileFirstName(nameParts.first_name || "");
      setProfileMiddleName(nameParts.middle_name || "");
      setProfileLastName(nameParts.last_name || "");
      setProfilePhone(source.phone_number || "");
      setProfileLanguage(source.preferred_language || (language === "am" ? "Amharic" : "English"));
      setProfileRelationship(source.relationship || "Guardian");
      setProfileAddress(source.address || "");
    }
  }, [profile, language]);

  /** The server explains what is wrong; without an answer there is only the connection to blame. */
  function reasonOf(error: unknown) {
    return error instanceof Error && !(error instanceof TypeError) ? error.message : p.saveFailed;
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const existingPhone = profile?.phone_number || getUser("PARENT")?.phone_number || "";
    const { isValid, errors } = validateForm(
      {
        first_name: profileFirstName,
        middle_name: profileMiddleName,
        last_name: profileLastName,
        phone_number: profilePhone,
        relationship: profileRelationship,
        address: profileAddress,
      },
      {
        first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
        middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
        last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
        phone_number: profilePhone === existingPhone ? [] : [v.phone("Phone number")],
        relationship: [v.enum(["Father", "Mother", "Guardian"], "Relationship")],
        address: [v.maxLength(500, "Address")],
      }
    );
    setProfileErrors(errors);
    if (!isValid) {
      setFeedback({ ok: false, text: p.correctFields });
      return;
    }
    setSaving("profile");
    try {
      await authFetch("/api/parent/profile", {
        method: "PUT",
        body: JSON.stringify({
          first_name: profileFirstName.trim(),
          middle_name: profileMiddleName.trim(),
          last_name: profileLastName.trim(),
          phone_number: profilePhone === existingPhone ? profilePhone : (normalizePhone(profilePhone) ?? profilePhone.trim()),
          preferred_language: profileLanguage,
          relationship: profileRelationship,
          address: profileAddress.trim(),
        }),
      });
      setProfileErrors({});
      setFeedback({ ok: true, text: p.profileUpdated });
      refreshProfile();
    } catch (error) {
      setFeedback({ ok: false, text: reasonOf(error) });
    } finally {
      setSaving(null);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordFeedback(null);
    const { isValid, errors } = validateForm(
      { currentPassword, newPassword, confirmPassword },
      {
        currentPassword: [v.currentPassword("Current password")],
        newPassword: [v.required("New password"), v.password("New password")],
        confirmPassword: [
          v.required("Confirm new password"),
          v.matches("newPassword", "New passwords do not match."),
        ],
      }
    );
    setPasswordErrors(errors);
    if (!isValid) {
      setPasswordFeedback({ ok: false, text: p.correctFields });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordErrors((prev) => ({ ...prev, newPassword: p.passwordSame }));
      setPasswordFeedback({ ok: false, text: p.correctFields });
      return;
    }
    setSaving("password");
    try {
      await authFetch("/api/parent/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPasswordErrors({});
      setPasswordFeedback({ ok: true, text: p.passwordChanged });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setPasswordFeedback({ ok: false, text: reasonOf(error) });
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{p.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{p.subtitle}</p>
      </div>

      {/* FR-P04: View and Edit Profile */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-700 dark:text-emerald-300 font-bold text-2xl">
            {profile?.full_name?.charAt(0) || "P"}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white break-words">{profile?.full_name || getUser('PARENT')?.full_name || p.parent}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 break-all">{profile?.email || getUser('PARENT')?.email || ""}</p>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 uppercase font-medium">{profile?.relationship || getUser('PARENT')?.relationship || ""}</p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <PersonNameFields
              value={{ first_name: profileFirstName, middle_name: profileMiddleName, last_name: profileLastName }}
              legacyFullName={profile?.full_name || getUser("PARENT")?.full_name || ""}
              errors={profileErrors}
              onChange={(patch) => {
                if (patch.first_name !== undefined) setProfileFirstName(patch.first_name);
                if (patch.middle_name !== undefined) setProfileMiddleName(patch.middle_name);
                if (patch.last_name !== undefined) setProfileLastName(patch.last_name);
                setProfileErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, ""])) }));
              }}
              className="sm:col-span-2"
            />
            <div>
              <EthiopianPhoneField id="parent-phone" label={p.phoneNumber} value={profilePhone} onChange={(value) => { setProfilePhone(value); setProfileErrors((prev) => ({ ...prev, phone_number: "" })); }} error={Boolean(profileErrors.phone_number)} />
              {profileErrors.phone_number && (
                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{profileErrors.phone_number}</p>
              )}
            </div>
            <div>
              <label htmlFor="parent-language" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{p.preferredLanguage}</label>
              <select
                id="parent-language"
                value={profileLanguage}
                onChange={(e) => setProfileLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              >
                <option value="English">{p.languageNames.English}</option>
                <option value="Amharic">{p.languageNames.Amharic}</option>
                <option value="Oromo">{p.languageNames.Oromo}</option>
                <option value="Tigrinya">{p.languageNames.Tigrinya}</option>
                <option value="Somali">{p.languageNames.Somali}</option>
              </select>
            </div>
            <div>
              <label htmlFor="parent-relationship" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{p.relationship}</label>
              <select
                id="parent-relationship"
                value={profileRelationship}
                onChange={(e) => setProfileRelationship(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              >
                <option value="Father">{p.relationshipNames.Father}</option>
                <option value="Mother">{p.relationshipNames.Mother}</option>
                <option value="Guardian">{p.relationshipNames.Guardian}</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="parent-address" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{p.address}</label>
            <textarea
              id="parent-address"
              value={profileAddress}
              onChange={(e) => {
                setProfileAddress(e.target.value);
                setProfileErrors((prev) => ({ ...prev, address: "" }));
              }}
              rows={3}
              className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:border-transparent ${
                profileErrors.address
                  ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                  : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
              }`}
              placeholder={p.addressPlaceholder}
            />
            {profileErrors.address && (
              <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{profileErrors.address}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <FeedbackMessage feedback={feedback} />
            <button type="submit" disabled={saving === "profile"} className={SAVE_BUTTON}>
              {p.saveChanges}
            </button>
          </div>
        </form>
      </div>

      {/* Loved Ones (Linked Children) */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{p.lovedOnes}</h2>
        {children.length > 0 ? (
          <div className="space-y-3">
            {children.map((child: any) => (
              <div key={child.student_id} className="flex items-center gap-4 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800">
                <div className="w-12 h-12 rounded-full bg-orange-200 dark:bg-orange-800 flex items-center justify-center text-orange-800 dark:text-orange-200 font-bold text-lg">
                  {child.full_name?.charAt(0) || "S"}
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-slate-900 dark:text-white">{child.full_name}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{child.student_number || `${p.studentIdPrefix} ${child.student_id}`}</p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">{child.class_name || c.classNotAssigned}</p>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    {p.linked}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-slate-500 dark:text-slate-400">
            <p>{p.noChildren}</p>
          </div>
        )}
      </div>

      {/* FR-P05: Change Password */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{p.changePassword}</h2>
        <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
          <div>
            <label htmlFor="current-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{p.currentPassword}</label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPasswordErrors((prev) => ({ ...prev, currentPassword: "" }));
              }}
              className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:border-transparent ${
                passwordErrors.currentPassword
                  ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                  : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
              }`}
              required
            />
            {passwordErrors.currentPassword && (
              <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{passwordErrors.currentPassword}</p>
            )}
          </div>
          <div>
            <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{p.newPassword}</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setPasswordErrors((prev) => ({ ...prev, newPassword: "" }));
              }}
              className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:border-transparent ${
                passwordErrors.newPassword
                  ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                  : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
              }`}
              required
            />
            {passwordErrors.newPassword && (
              <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{passwordErrors.newPassword}</p>
            )}
          </div>
          <div>
            <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{p.confirmNewPassword}</label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPasswordErrors((prev) => ({ ...prev, confirmPassword: "" }));
              }}
              className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:border-transparent ${
                passwordErrors.confirmPassword
                  ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                  : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
              }`}
              required
            />
            {passwordErrors.confirmPassword && (
              <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{passwordErrors.confirmPassword}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <FeedbackMessage feedback={passwordFeedback} />
            <button type="submit" disabled={saving === "password"} className={SAVE_BUTTON}>
              {p.updatePassword}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
