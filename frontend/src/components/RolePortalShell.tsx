"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getAuthenticatedRole,
  getPasswordChangeSession,
  type UserRole,
} from "@/lib/auth";
import AdminLayout from "@/app/admin/layout";
import DepartmentHeadLayout from "@/app/department-head/layout";
import FinanceLayout from "@/app/finance/layout";
import ParentLayout from "@/app/parent/layout";
import PrincipalLayout from "@/app/principal/layout";
import PtsaRepresentativeLayout from "@/app/ptsa-representative/layout";
import RegisteralLayout from "@/app/registeral/layout";
import SicMemberLayout from "@/app/sic-member/layout";
import StudentLayout from "@/app/student/layout";
import TeacherLayout from "@/app/teacher/layout";
import VpAcademicLayout from "@/app/vp-academic/layout";
import VpAdministrationLayout from "@/app/vp-administration/layout";

const ROLE_LAYOUTS: Record<UserRole, React.ComponentType<{ children: React.ReactNode }>> = {
  ADMIN: AdminLayout,
  DEPARTMENT_HEAD: DepartmentHeadLayout,
  FINANCIAL_OFFICER: FinanceLayout,
  PARENT: ParentLayout,
  PRINCIPAL: PrincipalLayout,
  PTSA_REPRESENTATIVE: PtsaRepresentativeLayout,
  REGISTRAR: RegisteralLayout,
  SIC_MEMBER: SicMemberLayout,
  STUDENT: StudentLayout,
  TEACHER: TeacherLayout,
  VP_ACADEMIC: VpAcademicLayout,
  VP_ADMINISTRATION: VpAdministrationLayout,
};

interface RolePortalShellProps {
  children: React.ReactNode;
  /** Keep the standalone centered card during a forced temporary-password change flow. */
  allowStandaloneIfPasswordChange?: boolean;
}

export default function RolePortalShell({
  children,
  allowStandaloneIfPasswordChange = false,
}: RolePortalShellProps) {
  const router = useRouter();
  const [role, setRole] = useState<UserRole | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (allowStandaloneIfPasswordChange && getPasswordChangeSession()) {
      setStandalone(true);
      setReady(true);
      return;
    }

    const currentRole = getAuthenticatedRole();
    if (!currentRole) {
      if (allowStandaloneIfPasswordChange) {
        setStandalone(true);
        setReady(true);
        return;
      }
      router.replace("/login");
      return;
    }

    setRole(currentRole);
    setReady(true);
  }, [allowStandaloneIfPasswordChange, router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
      </div>
    );
  }

  if (standalone) {
    return <>{children}</>;
  }

  if (!role) return null;

  const Layout = ROLE_LAYOUTS[role];
  return <Layout>{children}</Layout>;
}
