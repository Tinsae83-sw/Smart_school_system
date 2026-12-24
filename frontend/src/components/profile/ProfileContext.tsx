"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { profileApi } from "@/lib/api";
import { getAuthenticatedRole, updateStoredUser } from "@/lib/auth";
import { readError } from "@/app/registeral/components/shared";

export type Profile = {
  user_id: number;
  full_name: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  email: string;
  phone_number: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  last_login: string | null;
  profile_picture_url: string | null;
};

type ProfileContextValue = {
  profile: Profile | null;
  error: string;
  reload: () => Promise<void>;
  setProfile: (profile: Profile) => void;
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "System Administrator",
  PRINCIPAL: "Principal",
  REGISTRAR: "Registrar",
};

export function roleLabel(role?: string | null): string {
  return (role && ROLE_LABELS[role]) || "Registrar";
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error("useProfile must be used inside ProfileProvider");
  return value;
}

/** Holds the signed-in user's profile so the sidebar and profile page stay in sync. */
export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  const setProfile = useCallback((next: Profile) => {
    setProfileState(next);
    const role = getAuthenticatedRole();
    if (role) {
      updateStoredUser(role, { full_name: next.full_name, phone_number: next.phone_number });
    }
  }, []);

  const reload = useCallback(async () => {
    setError("");
    try {
      const response = await profileApi.get();
      if (!response.ok) {
        setError(await readError(response, "Unable to load your profile."));
        return;
      }
      setProfile((await response.json()).data);
    } catch {
      setError("Unable to connect to the server. Check your connection and try again.");
    }
  }, [setProfile]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <ProfileContext.Provider value={{ profile, error, reload, setProfile }}>
      {children}
    </ProfileContext.Provider>
  );
}
