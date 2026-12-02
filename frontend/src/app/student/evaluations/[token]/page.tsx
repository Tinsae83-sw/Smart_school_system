"use client";

import React from "react";
import { useParams } from "next/navigation";
import StudentEvaluationForm from "@/components/StudentEvaluationForm";

export default function StudentEvaluationFormPage() {
  const params = useParams();
  const token = params.token as string;

  return <StudentEvaluationForm token={token} />;
}
