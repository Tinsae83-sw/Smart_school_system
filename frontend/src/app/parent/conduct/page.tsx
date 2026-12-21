"use client";

import { useState } from "react";
import { ShieldCheck, Users } from "lucide-react";
import { Badge, Card, Child, EmptyState, ForSelectedChild, LoadFailed, PageHeader, PageSkeleton, PercentBar, Tabs, Tone } from "../ui";
import { useParentData, useParentDates, useParentText } from "../useParentData";

type ConductRecord = {
  conduct_id: number;
  term: string;
  academic_year: string;
  graded_at: string;
  conduct: string;
  notes: string | null;
};
type PeerEvaluation = {
  evaluation_id: number;
  term: string;
  academic_year: string;
  average_score: number;
  results: { reviewer_name: string; is_anonymous: boolean; comments: string | null; score: number }[];
};

// Teachers give either a level or a letter
const TONES: Record<string, Tone> = {
  EXCELLENT: "good", GOOD: "good", SATISFACTORY: "info", NEEDS_IMPROVEMENT: "warning", POOR: "bad",
  A: "good", B: "good", C: "info", D: "warning", F: "bad",
};

export default function ConductPage() {
  return <ForSelectedChild page={Conduct} />;
}

function Conduct({ child }: { child: Child }) {
  const co = useParentText().conduct;
  const [tab, setTab] = useState<"conduct" | "peer">("conduct");
  const base = `/api/parent/children/${child.student_id}`;

  return (
    <div className="space-y-6">
      <PageHeader title={co.title} child={child} />
      <Tabs
        label={co.title}
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "conduct", label: co.conductGrade },
          { key: "peer", label: co.peerEvaluations },
        ]}
      />
      {tab === "conduct" ? <ConductGrades path={`${base}/conduct`} /> : <PeerReviews path={`${base}/peer-evaluations`} />}
    </div>
  );
}

function ConductGrades({ path }: { path: string }) {
  const co = useParentText().conduct;
  const dates = useParentDates();
  const { data, failed, reload } = useParentData<ConductRecord[]>(path);

  if (failed) return <LoadFailed onRetry={reload} />;
  if (!data) return <PageSkeleton />;
  if (data.length === 0) return <EmptyState message={co.noConductRecords} icon={<ShieldCheck aria-hidden className="w-10 h-10" />} />;

  const levels: Record<string, string> = co.levels;
  return (
    <ul className="space-y-3">
      {data.map((record) => (
        <li key={record.conduct_id}>
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">{record.term} &middot; {record.academic_year}</h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{dates.day(record.graded_at)}</p>
              </div>
              <Badge tone={TONES[record.conduct.toUpperCase()]}>{levels[record.conduct.toUpperCase()] ?? record.conduct}</Badge>
            </div>
            {record.notes && (
              <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 p-4">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{co.teacherNotes}</h3>
                <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700 dark:text-slate-200">{record.notes}</p>
              </div>
            )}
          </Card>
        </li>
      ))}
    </ul>
  );
}

function PeerReviews({ path }: { path: string }) {
  const co = useParentText().conduct;
  const { data, failed, reload } = useParentData<PeerEvaluation[]>(path);

  if (failed) return <LoadFailed onRetry={reload} />;
  if (!data) return <PageSkeleton />;
  if (data.length === 0) return <EmptyState message={co.noPeerEvaluations} icon={<Users aria-hidden className="w-10 h-10" />} />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">{co.peerIntro}</p>
      {data.map((evaluation) => (
        <Card key={evaluation.evaluation_id} className="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              {/* Reviews sent from the student page carry no term of their own */}
              {evaluation.term === "CURRENT" ? evaluation.academic_year : `${evaluation.term} · ${evaluation.academic_year}`}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {co.averagePeerScore}: <span className="font-bold text-slate-900 dark:text-white">{evaluation.average_score}/10</span>
            </p>
          </div>
          <div className="mt-2">
            <PercentBar percent={Math.round(evaluation.average_score * 10)} label={co.averagePeerScore} />
          </div>
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">
            {evaluation.results.map((result, index) => (
              <li key={index} className="flex items-start justify-between gap-3 py-3 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{result.is_anonymous ? co.anonymousClassmate : result.reviewer_name}</p>
                  {result.comments && <p className="mt-0.5 break-words text-sm text-slate-600 dark:text-slate-300">{result.comments}</p>}
                </div>
                <span className="flex-shrink-0 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{Number(result.score.toFixed(1))}/10</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
