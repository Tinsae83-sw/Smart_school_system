"use client";

import { useState } from "react";
import { ChevronDown, ClipboardList, FileText, MessageSquareText, TriangleAlert } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { getFileName } from "@/lib/fileName";
import { Badge, Card, Child, EmptyState, ForSelectedChild, LoadFailed, PageHeader, PageSkeleton, Tabs, Tone, toneForPercent } from "../ui";
import { useParentData, useParentDates, useParentText } from "../useParentData";

type Status = "OPEN" | "SUBMITTED" | "GRADED" | "CLOSED";
type Assignment = {
  assignment_id: number;
  title: string;
  subject: string;
  teacher_name: string;
  due_date: string;
  max_score: number;
  description: string | null;
  attachments: string[] | null;
  status: Status;
  submission: {
    submitted_at: string;
    is_late: boolean;
    score: number | null;
    percent: number | null;
    grade: string | null;
    feedback: string | null;
    file_url: string | null;
  } | null;
};

const STATUS_TONES: Record<Status, Tone> = { OPEN: "info", SUBMITTED: "warning", GRADED: "good", CLOSED: "bad" };

export default function AssignmentsPage() {
  return <ForSelectedChild page={Assignments} />;
}

function Assignments({ child }: { child: Child }) {
  const t = useParentText();
  const a = t.assignments;
  const [filter, setFilter] = useState<Status | "ALL">("ALL");
  const { data, failed, reload } = useParentData<Assignment[]>(`/api/parent/children/${child.student_id}/assignments`);

  if (failed) {
    return (
      <div className="space-y-6">
        <PageHeader title={a.title} child={child} />
        <LoadFailed onRetry={reload} />
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  // CLOSED means the due date has passed and nothing was handed in
  const labels: Record<Status, string> = {
    OPEN: t.common.open,
    SUBMITTED: t.common.submitted,
    GRADED: t.common.graded,
    CLOSED: a.notSubmitted,
  };
  const count = (status: Status) => data.filter((item) => item.status === status).length;
  const missed = data.filter((item) => item.status === "CLOSED");

  // What still has to be done comes first, nearest date on top; then the latest work
  const open = data.filter((item) => item.status === "OPEN");
  const done = data.filter((item) => item.status !== "OPEN").sort((x, y) => y.due_date.localeCompare(x.due_date));
  const visible = [...open, ...done].filter((item) => filter === "ALL" || item.status === filter);

  return (
    <div className="space-y-6">
      <PageHeader title={a.title} child={child} />

      {missed.length > 0 && (
        <section className="flex items-start gap-3 rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-5">
          <TriangleAlert aria-hidden className="w-6 h-6 flex-shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <h2 className="font-semibold text-red-800 dark:text-red-300">{a.missedDeadlines}</h2>
            <p className="mt-1 text-sm text-red-700 dark:text-red-300">{a.missedDeadlinesMsg.replace("{count}", String(missed.length))}</p>
          </div>
        </section>
      )}

      <Tabs
        label={a.title}
        active={filter}
        onChange={setFilter}
        tabs={[
          { key: "ALL" as const, label: `${t.common.all} (${data.length})` },
          ...(["OPEN", "SUBMITTED", "GRADED", "CLOSED"] as const).map((status) => ({ key: status, label: `${labels[status]} (${count(status)})` })),
        ]}
      />

      {visible.length === 0 ? (
        <EmptyState message={a.noAssignmentsFilter} icon={<ClipboardList aria-hidden className="w-10 h-10" />} />
      ) : (
        <ul className="space-y-3">
          {visible.map((item) => (
            <li key={item.assignment_id}>
              <AssignmentCard item={item} statusLabel={labels[item.status]} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AssignmentCard({ item, statusLabel }: { item: Assignment; statusLabel: string }) {
  const t = useParentText();
  const a = t.assignments;
  const dates = useParentDates();
  const { submission } = item;

  return (
    <Card className="overflow-hidden">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-5 py-4 transition hover:bg-slate-50 dark:hover:bg-slate-700/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500 [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1 sm:flex sm:items-start sm:justify-between sm:gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold text-slate-900 dark:text-white break-words">{item.title}</h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {item.subject} &middot; {item.teacher_name}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {t.common.due}: {dates.day(item.due_date)}
                {item.status === "OPEN" && <span className="font-semibold"> ({dates.fromToday(item.due_date)})</span>}
              </p>
            </div>
            <div className="mt-2 flex flex-shrink-0 gap-2 sm:mt-0">
              {submission?.percent != null && <Badge tone={toneForPercent(submission.percent)}>{submission.percent}%</Badge>}
              <Badge tone={STATUS_TONES[item.status]}>{statusLabel}</Badge>
            </div>
          </div>
          <ChevronDown aria-hidden className="w-5 h-5 flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
        </summary>

        <div className="space-y-4 border-t border-slate-100 dark:border-slate-700 px-5 py-4">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.common.description}</h3>
            <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700 dark:text-slate-300">{item.description || a.noDescription}</p>
          </div>

          {item.attachments && item.attachments.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{a.attachments}</h3>
              <ul className="mt-1 space-y-1">
                {item.attachments.map((url) => <li key={url}><FileLink url={url} /></li>)}
              </ul>
            </div>
          )}

          {submission ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{a.submission}</h3>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  {dates.dateTime(submission.submitted_at)}
                  {submission.is_late && <Badge tone="bad">{t.common.late}</Badge>}
                </p>
                {submission.file_url && <div className="mt-1"><FileLink url={submission.file_url} /></div>}
              </div>
              {submission.score != null && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.common.score}</h3>
                  <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                    {submission.score}/{item.max_score}
                    {submission.grade && <span className="ml-2 text-sm font-semibold text-slate-500 dark:text-slate-400">{submission.grade}</span>}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{a.maxScore} {item.max_score} {a.pts}</p>
          )}

          {submission?.feedback && (
            <div className="flex items-start gap-3 rounded-xl border border-blue-100 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/30 p-4">
              <MessageSquareText aria-hidden className="w-5 h-5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-blue-700 dark:text-blue-300">{a.teacherFeedback}</h3>
                <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700 dark:text-slate-200">{submission.feedback}</p>
              </div>
            </div>
          )}
        </div>
      </details>
    </Card>
  );
}

function FileLink({ url }: { url: string }) {
  return (
    <a
      href={resolveFileUrl(url) ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 break-all text-sm font-medium text-orange-700 dark:text-orange-400 hover:underline"
    >
      <FileText aria-hidden className="w-4 h-4 flex-shrink-0" />
      {getFileName(url)}
    </a>
  );
}
