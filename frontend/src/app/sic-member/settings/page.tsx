"use client";

import { useEffect, useState } from "react";
import { sicFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { sicMemberTranslations } from "@/translations/sic-member";
import { v, validateForm, type ValidationRules } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";
import PersonalInfoReadOnlyNotice from "@/components/PersonalInfoReadOnlyNotice";

type Profile = {
  sic_member_id: number;
  user_id: number;
  role: string | null;
  term_start: string | null;
  term_end: string | null;
  user: {
    full_name: string;
    first_name: string;
    middle_name: string;
    last_name: string;
    email: string;
    phone_number: string | null;
    profile_picture_url: string | null;
  };
};

type NeedsAssessment = {
  assessment_id: number;
  assessment_name: string;
  academic_year: string;
  assessment_type: string;
  status: string;
  created_at: string;
};

type Partnership = {
  partnership_id: number;
  partner_name: string;
  partner_type: string;
  partnership_type: string;
  description: string | null;
  contact_person: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  start_date: string;
  status: string;
  created_at: string;
};

export default function SettingsPage() {
  const { language } = useLanguage();
  const t = sicMemberTranslations[language === "am" ? "am" : "en"];
  const st = t.settings;
  const [activeTab, setActiveTab] = useState<"profile" | "needs-assessment" | "partnerships">("profile");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [needsAssessments, setNeedsAssessments] = useState<NeedsAssessment[]>([]);
  const [partnerships, setPartnerships] = useState<Partnership[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditForm, setShowEditForm] = useState(false);
  
  const [editProfile, setEditProfile] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    phone_number: "",
    profile_picture_url: ""
  });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  async function fetchData() {
    setLoading(true);
    try {
      const [profileRes, needsRes, partnershipsRes] = await Promise.all([
        sicFetch(`/profile`),
        sicFetch(`/needs-assessments`),
        sicFetch(`/partnerships`)
      ]);

      if (profileRes.ok) {
        const data = await profileRes.json();
        setProfile(data);
        setEditProfile({
          first_name: data.user.first_name || "",
          middle_name: data.user.middle_name || "",
          last_name: data.user.last_name || "",
          phone_number: data.user.phone_number || "",
          profile_picture_url: data.user.profile_picture_url || ""
        });
      }

      if (needsRes.ok) {
        const data = await needsRes.json();
        setNeedsAssessments(data);
      }

      if (partnershipsRes.ok) {
        const data = await partnershipsRes.json();
        setPartnerships(data);
      }
    } catch (error) {
      console.error("Error fetching settings data:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  async function updateProfile(e: React.FormEvent) {
    e.preventDefault();
    const phoneUnchanged = profile && editProfile.phone_number === (profile.user.phone_number || "");
    const rules: ValidationRules = {
      first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
      middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
      last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
      phone_number: phoneUnchanged ? [] : [v.phone("Phone number")],
      profile_picture_url: [v.maxLength(500, "Profile picture URL"), (value) => {
        const s = typeof value === "string" ? value.trim() : "";
        if (!s) return null;
        try {
          new URL(s);
          return null;
        } catch {
          return "Enter a valid URL.";
        }
      }],
    };
    const { isValid, errors } = validateForm(editProfile, rules);
    if (!isValid) {
      setProfileErrors(errors);
      return;
    }
    setProfileErrors({});
    try {
      const res = await sicFetch(`/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_picture_url: editProfile.profile_picture_url })
      });
      if (res.ok) {
        setShowEditForm(false);
        setProfileErrors({});
        fetchData();
      }
    } catch (error) {
      console.error("Error updating profile:", error);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500 dark:text-slate-400">{st.loading}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.nav.settings}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{st.subtitle}</p>
      </div>

      {/* Tab Navigation */}
      <div className="mb-6 border-b border-slate-200 dark:border-slate-700">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("profile")}
            className={`pb-3 text-sm font-medium transition-colors ${
              activeTab === "profile"
                ? "text-rose-600 dark:text-rose-400 border-b-2 border-rose-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {st.tabProfile}
          </button>
          <button
            onClick={() => setActiveTab("needs-assessment")}
            className={`pb-3 text-sm font-medium transition-colors ${
              activeTab === "needs-assessment"
                ? "text-rose-600 dark:text-rose-400 border-b-2 border-rose-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {st.tabNeedsAssessment}
          </button>
          <button
            onClick={() => setActiveTab("partnerships")}
            className={`pb-3 text-sm font-medium transition-colors ${
              activeTab === "partnerships"
                ? "text-rose-600 dark:text-rose-400 border-b-2 border-rose-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {st.tabPartnerships}
          </button>
        </nav>
      </div>

      {/* Profile Tab */}
      {activeTab === "profile" && profile && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{st.profileInformation}</h2>
              <button
                onClick={() => setShowEditForm(!showEditForm)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
              >
                {st.editProfile}
              </button>
            </div>

            {showEditForm && (
              <form onSubmit={updateProfile} className="mb-6 rounded-xl bg-rose-50 dark:bg-rose-900/30 p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{st.updateProfile}</h3>
                <PersonalInfoReadOnlyNotice className="mb-3" />
                <div className="space-y-3">
                  <PersonNameFields
                    value={editProfile}
                    legacyFullName={profile.user.full_name}
                    errors={profileErrors}
                    disabled
                    onChange={(patch) => setEditProfile(prev => ({ ...prev, ...patch }))}
                    className="sm:col-span-2"
                  />
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{st.phoneNumber}</label>
                      <EthiopianPhoneField id="sic-phone" label={st.phoneNumber} value={editProfile.phone_number} disabled onChange={(phone_number) => setEditProfile(prev => ({ ...prev, phone_number }))} error={Boolean(profileErrors.phone_number)} />
                    {profileErrors.phone_number && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{profileErrors.phone_number}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{st.profilePictureUrl}</label>
                    <input
                      type="url"
                      value={editProfile.profile_picture_url}
                      onChange={(e) => setEditProfile(prev => ({ ...prev, profile_picture_url: e.target.value }))}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${profileErrors.profile_picture_url ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                    />
                    {profileErrors.profile_picture_url && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{profileErrors.profile_picture_url}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                      {t.common.saveChanges}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditForm(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="space-y-4">
              <div className="flex items-center gap-4">
                {profile.user.profile_picture_url ? (
                  <img
                    src={profile.user.profile_picture_url}
                    alt="Profile"
                    className="h-16 w-16 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 text-xl font-bold">
                    {profile.user.full_name?.charAt(0)?.toUpperCase() || "S"}
                  </div>
                )}
                <div>
                  <p className="text-lg font-semibold text-slate-900 dark:text-white">{profile.user.full_name}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{profile.user.email}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{st.role}</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{profile.role || t.common.member}</p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{st.phone}</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{profile.user.phone_number || t.common.notProvided}</p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{st.termStart}</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {profile.term_start ? new Date(profile.term_start).toLocaleDateString() : t.common.notSet}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{st.termEnd}</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {profile.term_end ? new Date(profile.term_end).toLocaleDateString() : t.common.notSet}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Needs Assessment Tab */}
      {activeTab === "needs-assessment" && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{st.needsAssessments}</h2>
              <button className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                {st.createAssessment}
              </button>
            </div>

            {needsAssessments.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{st.noNeedsAssessments}</p>
            ) : (
              <div className="space-y-3">
                {needsAssessments.map((assessment) => (
                  <div key={assessment.assessment_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">{assessment.assessment_name}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{(t.needsAssessment.assessmentTypeNames as Record<string, string>)[String(assessment.assessment_type).toUpperCase()] || assessment.assessment_type}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        assessment.status === 'COMPLETED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                        assessment.status === 'IN_PROGRESS' ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300' :
                        'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        {(t.common.statusNames as Record<string, string>)[String(assessment.status).toUpperCase()] || assessment.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{t.common.academicYear}: {assessment.academic_year}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{t.needsAssessment.createdAt.replace("{date}", new Date(assessment.created_at).toLocaleDateString())}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{st.schoolSelfAssessment}</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{st.selfAssessmentDesc}</p>
            <button className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition">
              {st.viewSelfAssessment}
            </button>
          </div>
        </div>
      )}

      {/* Partnerships Tab */}
      {activeTab === "partnerships" && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{st.schoolPartnerships}</h2>
              <button className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                {st.suggestPartner}
              </button>
            </div>

            {partnerships.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{st.noPartnerships}</p>
            ) : (
              <div className="space-y-3">
                {partnerships.map((partnership) => (
                  <div key={partnership.partnership_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">{partnership.partner_name}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{partnership.partner_type} • {partnership.partnership_type}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        partnership.status === 'ACTIVE' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                        partnership.status === 'PENDING' ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
                        partnership.status === 'INACTIVE' ? 'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300' :
                        'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300'
                      }`}>
                        {(t.common.statusNames as Record<string, string>)[String(partnership.status).toUpperCase()] || partnership.status}
                      </span>
                    </div>
                    {partnership.description && <p className="text-xs text-slate-600 dark:text-slate-400 mb-2">{partnership.description}</p>}
                    {partnership.contact_person && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{st.contact}: {partnership.contact_person}</p>
                    )}
                    <p className="text-xs text-slate-400 dark:text-slate-500">{st.started}: {new Date(partnership.start_date).toLocaleDateString()}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{st.partnershipTracking}</h2>
            <p className="text-sm text-slate-500 mb-4">{st.trackingDesc}</p>
            <button className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
              {st.viewTrackingReports}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
