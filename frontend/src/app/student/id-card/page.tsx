"use client";

import { useEffect, useState } from "react";
import { StudentIdCard, printIdCard, type IdCardStudent } from "@/app/registeral/components/StudentIdCard";
import { useStudent } from "../StudentContext";

type IdCardResponse = {
  student: IdCardStudent;
  className: string | null;
  academicYear: string | null;
  missingFields: string[];
};

export default function StudentIdCardPage() {
  const { authFetch } = useStudent();
  const [card, setCard] = useState<IdCardResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authFetch("/api/student/id-card")
      .then((data: IdCardResponse) => {
        if (active) setCard(data);
      })
      .catch((requestError: Error) => {
        if (active) setError(requestError.message || "Unable to load your ID card.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authFetch]);

  if (loading) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">Loading your ID card...</p>;
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        <h1 className="text-xl font-bold">Student ID Card</h1>
        <p className="mt-2">{error}</p>
      </section>
    );
  }

  if (!card) return null;

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">My Student ID Card</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Preview and print or save your card as a PDF.
        </p>
      </div>

      {card.missingFields.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="font-semibold">Some information is missing from your card:</p>
          <ul className="mt-1 list-inside list-disc">
            {card.missingFields.map((field) => <li key={field}>{field}</li>)}
          </ul>
          <p className="mt-2">Please contact the registrar to update these details.</p>
        </div>
      )}

      <StudentIdCard
        student={card.student}
        className={card.className}
        academicYear={card.academicYear}
      />

      <button
        type="button"
        onClick={() => printIdCard(card.student, card.className, card.academicYear)}
        className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
      >
        Download / Print ID Card
      </button>
    </section>
  );
}
