import React from "react";
import RolePortalShell from "@/components/RolePortalShell";

export default function LeaveLayout({ children }: { children: React.ReactNode }) {
  return <RolePortalShell>{children}</RolePortalShell>;
}
