"use client";

import React from "react";
import { useParams } from "next/navigation";
import StudentEvaluationForm from "@/components/StudentEvaluationForm";

export default function StudentEvaluationPage() {
  const params = useParams();
  const token = params.token as string;

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="mx-auto max-w-4xl">
        <StudentEvaluationForm token={token} />
      </div>
    </div>
  );
}
