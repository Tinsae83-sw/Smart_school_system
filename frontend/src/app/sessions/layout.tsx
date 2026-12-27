import React from "react";
import RolePortalShell from "@/components/RolePortalShell";

export default function SessionsLayout({ children }: { children: React.ReactNode }) {
  return <RolePortalShell>{children}</RolePortalShell>;
}
