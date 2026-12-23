"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useStudent } from "../StudentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";
import { resolveFileUrl } from "@/lib/api";
import { v, validateField, validateForm, normalizePhone } from "@/lib/validation";

export default function StudentProfile() {
  const { profile, authFetch, refreshProfile } = useStudent();
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"].profile;
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profilePictureUrl, setProfilePictureUrl] = useState("");
  const [pictureFile, setPictureFile] = useState<File | null>(null);
  const [picturePreview, setPicturePreview] = useState("");
  const [pictureUploading, setPictureUploading] = useState(false);
  const pictureInputRef = useRef<HTMLInputElement>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [feedback, setFeedback] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [pictureError, setPictureError] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile) {
      setProfileName(profile.full_name || "");
      setProfilePhone(profile.phone_number || "");
      setProfilePictureUrl(profile.profile_picture_url || "");
      setPictureFile(null);
      setPicturePreview("");
      setLoading(false);
    }
  }, [profile]);

  async function handleSaveProfile() {
    const phoneErr = validateField(profilePhone, [v.phone("Phone number")]);
    setPhoneError(phoneErr || "");
    if (phoneErr) {
      setFeedback(phoneErr);
      return;
    }
    try {
      await authFetch("/api/student/profile", {
        method: "PUT",
        body: JSON.stringify({
          phone_number: normalizePhone(profilePhone) ?? profilePhone.trim(),
        }),
      });
      setFeedback(t.profileUpdated);
      refreshProfile();
    } catch (error) {
      setFeedback((error as Error).message);
    }
  }

  function handlePictureSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setPictureError("");
    setFeedback("");
    if (!file) {
      setPictureFile(null);
      setPicturePreview("");
      return;
    }
    if (!file.type.startsWith("image/")) {
      setPictureError(t.chooseImageFile);
      setPictureFile(null);
      setPicturePreview("");
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPictureError(t.imageTooLarge);
      setPictureFile(null);
      setPicturePreview("");
      e.target.value = "";
      return;
    }
    setPictureFile(file);
    setPicturePreview(URL.createObjectURL(file));
  }

  async function handleSavePicture() {
    if (!pictureFile) {
      setPictureError(t.chooseImageToUpload);
      setFeedback(t.chooseImageToUpload);
      return;
    }
    setPictureUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", pictureFile);
      const res = await authFetch("/api/student/profile/photo", {
        method: "POST",
        body: formData,
      });
      setProfilePictureUrl(res.profile_picture_url || "");
      setPictureFile(null);
      setPicturePreview("");
      if (pictureInputRef.current) pictureInputRef.current.value = "";
      setFeedback(t.pictureUpdated);
      refreshProfile();
    } catch (error) {
      setFeedback((error as Error).message);
    } finally {
      setPictureUploading(false);
    }
  }

  async function handleChangePassword() {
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
      setPasswordMessage(t.correctPasswordFields);
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordErrors((prev) => ({
        ...prev,
        newPassword: t.passwordMustDiffer,
      }));
      setPasswordMessage(t.passwordMustDiffer);
      return;
    }
    try {
      await authFetch("/api/student/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPasswordMessage(t.passwordChanged);
      setPasswordErrors({});
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setPasswordMessage((error as Error).message);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-orange-200 dark:border-slate-600 border-t-orange-600 dark:border-t-orange-400 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">{t.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.subtitle}</p>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 p-4 text-sm text-orange-800 dark:text-orange-300">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* FR-S04: Profile Details */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{t.personalInfo}</h2>
          <div className="space-y-4">
            <div className="flex items-center gap-4 mb-6">
              {profilePictureUrl ? (
                <img
                  src={resolveFileUrl(profilePictureUrl) || profilePictureUrl}
                  alt="Profile"
                  className="w-20 h-20 rounded-2xl object-cover"
                  onError={(e) => (e.currentTarget.style.display = 'none')}
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-orange-100 dark:bg-orange-900/50 flex items-center justify-center text-orange-700 dark:text-orange-400 font-bold text-2xl">
                  {profileName.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{profile?.full_name || t.student}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{profile?.student_number || ""}</p>
                {profile?.class && (
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.classLabel}: {profile.class}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.studentId}</label>
              <input
                value={profile?.student_id || ""}
                disabled
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2.5 text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900"
              />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.studentIdLocked}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.fullName}</label>
              <input
                value={profile?.full_name || profileName}
                disabled
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2.5 text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 cursor-not-allowed"
              />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.fullNameLocked}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email}</label>
              <input
                value={profile?.email || ""}
                disabled
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2.5 text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900"
              />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.emailLocked}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.phone}</label>
              <input
                value={profilePhone}
                onChange={(e) => {
                  setProfilePhone(e.target.value);
                  setPhoneError("");
                }}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                  phoneError ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                }`}
              />
              {phoneError && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{phoneError}</p>
              )}
            </div>

            <button
              onClick={handleSaveProfile}
              className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
            >
              {t.saveChanges}
            </button>
          </div>
        </div>

        {/* FR-S04: Profile Picture & Password */}
        <div className="space-y-6">
          {/* Profile Picture */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{t.profilePicture}</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.profileImage}</label>
                <input
                  ref={pictureInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePictureSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => pictureInputRef.current?.click()}
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-400 transition text-center"
                >
                  {pictureFile ? pictureFile.name : t.chooseImage}
                </button>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t.imageHint}</p>
                {pictureError && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{pictureError}</p>
                )}
              </div>
              {(picturePreview || profilePictureUrl) && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-700 p-4 flex items-center justify-center">
                  <img
                    src={picturePreview || resolveFileUrl(profilePictureUrl) || profilePictureUrl}
                    alt={t.preview}
                    className="w-24 h-24 rounded-xl object-cover"
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                </div>
              )}
              <button
                onClick={handleSavePicture}
                disabled={pictureUploading || !pictureFile}
                className="w-full rounded-xl bg-slate-900 dark:bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-slate-600 transition disabled:opacity-50"
              >
                {pictureUploading ? t.uploading : t.updatePicture}
              </button>
            </div>
          </div>

          {/* FR-S05: Change Password */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{t.changePassword}</h2>
            {passwordMessage && (
              <div className={`rounded-xl p-3 text-sm mb-4 ${
                passwordMessage === t.passwordChanged ? "bg-orange-50 dark:bg-orange-900/20 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800" : "bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
              }`}>
                {passwordMessage}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.currentPassword}</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    setPasswordErrors((prev) => ({ ...prev, currentPassword: "" }));
                  }}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                    passwordErrors.currentPassword ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                  }`}
                />
                {passwordErrors.currentPassword && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{passwordErrors.currentPassword}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.newPassword}</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setPasswordErrors((prev) => ({ ...prev, newPassword: "" }));
                  }}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                    passwordErrors.newPassword ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                  }`}
                />
                {passwordErrors.newPassword && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{passwordErrors.newPassword}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.confirmNewPassword}</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPasswordErrors((prev) => ({ ...prev, confirmPassword: "" }));
                  }}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                    passwordErrors.confirmPassword ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                  }`}
                />
                {passwordErrors.confirmPassword && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{passwordErrors.confirmPassword}</p>
                )}
              </div>
              <button
                onClick={handleChangePassword}
                className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
              >
                {t.changePasswordButton}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
