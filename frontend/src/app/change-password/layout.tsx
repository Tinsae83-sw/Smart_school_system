import React from "react";
import RolePortalShell from "@/components/RolePortalShell";

export default function ChangePasswordLayout({ children }: { children: React.ReactNode }) {
  return <RolePortalShell allowStandaloneIfPasswordChange>{children}</RolePortalShell>;
}
