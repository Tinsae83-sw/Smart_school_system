"use client";

import { ReactNode, useState } from "react";
import { CalendarCheck, ChartColumn, ClipboardCheck, Download, FileText, Gauge, Lightbulb, MessageSquareQuote } from "lucide-react";
import { downloadAuthenticatedFile } from "@/lib/api";
import {
  Badge, Card, Child, EmptyState, ForSelectedChild, LoadFailed, PageHeader, PageSkeleton, PercentBar, StatCard, Tabs, Tone, toneForPercent,
} from "../ui";
import { letterFor, useParentData, useParentDates, useParentText } from "../useParentData";

type AssignmentGrade = {
  submission_id: number;
  assignment_title: string;
  subject: string;
  score: number | null;
  max_score: number;
  percent: number | null;
  grade: string | null;
  feedback: string | null;
  is_late: boolean;
  graded_at: string;
};

const MARK_COLUMNS = ["quiz", "test", "mid", "final", "assignment", "other", "attendance"] as const;

type StudentMark = {
  subject: string;
  class_name: string;
  percent: number | null;
  letter_grade: string | null;
} & Record<(typeof MARK_COLUMNS)[number], number | null>;

type Performance = {
  predicted_grade: string | null;
  risk_level: "LOW" | "MEDIUM" | "HIGH" | null;
  average_score: number | null;
  attendance_rate: number | null;
  graded_items: number;
  subjects: { subject: string; average: number; letter_grade: string; assessments: number }[];
};

type Transcript = {
  term: string | null;
  gpa: number | null;
  average_grade: number | null;
  subjects: { subject: string; grade: number; letter_grade: string; assessments: number }[];
  official_transcripts: { transcript_id: number; serial_number: string; issued_at: string; download_url: string }[];
};

type Section = "grades" | "marks" | "analysis" | "transcript";

const RISK_TONE: Record<string, Tone> = { LOW: "good", MEDIUM: "warning", HIGH: "bad" };

export default function GradesPage() {
  return <ForSelectedChild page={Grades} />;
}

function Grades({ child }: { child: Child }) {
  const t = useParentText();
  const g = t.grades;
  const [section, setSection] = useState<Section>("grades");
  const base = `/api/parent/children/${child.student_id}`;
  const grades = useParentData<{ assignment_grades: AssignmentGrade[]; student_marks: StudentMark[] }>(`${base}/grades`);
  const performance = useParentData<Performance>(`${base}/grade-distribution`);
  const transcript = useParentData<{ transcript: Transcript }>(`${base}/transcript`);

  const summary = performance.data;
  const riskLabel = { LOW: g.riskLow, MEDIUM: g.riskMedium, HIGH: g.riskHigh };

  return (
    <div className="space-y-6">
      <PageHeader title={g.title} child={child} />

      {performance.loading ? (
        <PageSkeleton />
      ) : performance.failed ? (
        <LoadFailed onRetry={performance.reload} />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              icon={<ChartColumn aria-hidden className="w-5 h-5" />}
              label={g.overallAverage}
              value={summary?.average_score == null ? null : `${summary.average_score}%`}
              hint={summary?.predicted_grade ? `${t.common.grade} ${summary.predicted_grade}` : t.dashboard.noGradesYet}
            />
            <StatCard
              icon={<Gauge aria-hidden className="w-5 h-5" />}
              label={g.standing}
              value={summary?.risk_level ? riskLabel[summary.risk_level] : null}
            />
            <StatCard icon={<ClipboardCheck aria-hidden className="w-5 h-5" />} label={g.gradedItems} value={summary?.graded_items ?? 0} />
            <StatCard
              href="/parent/attendance"
              icon={<CalendarCheck aria-hidden className="w-5 h-5" />}
              label={t.dashboard.attendance}
              value={summary?.attendance_rate == null ? null : `${summary.attendance_rate}%`}
              hint={t.dashboard.last3Months}
            />
          </div>

          <Tabs
            label={g.title}
            active={section}
            onChange={setSection}
            tabs={[
              { key: "grades", label: g.tabs.gradesBySubject },
              { key: "marks", label: g.tabs.studentMarks },
              { key: "analysis", label: g.tabs.academicAnalysis },
              { key: "transcript", label: g.tabs.transcript },
            ]}
          />

          {(section === "grades" || section === "marks") && (
            grades.failed ? <LoadFailed onRetry={grades.reload} />
              : !grades.data ? <PageSkeleton />
              : section === "grades" ? <GradesBySubject grades={grades.data.assignment_grades} />
              : <StudentMarks marks={grades.data.student_marks} />
          )}
          {section === "analysis" && summary && <Analysis performance={summary} grades={grades.data?.assignment_grades ?? []} />}
          {section === "transcript" && (
            transcript.failed ? <LoadFailed onRetry={transcript.reload} />
              : !transcript.data ? <PageSkeleton />
              : <TranscriptSection transcript={transcript.data.transcript} child={child} />
          )}
        </>
      )}
    </div>
  );
}

function GradesBySubject({ grades }: { grades: AssignmentGrade[] }) {
  const t = useParentText();
  const g = t.grades;
  const dates = useParentDates();
  if (grades.length === 0) return <EmptyState message={g.noGradeRecords} />;

  const bySubject = new Map<string, AssignmentGrade[]>();
  for (const grade of grades) bySubject.set(grade.subject, [...(bySubject.get(grade.subject) ?? []), grade]);

  return (
    <div className="grid gap-4 xl:grid-cols-2 items-start">
      {[...bySubject.entries()].map(([subject, items]) => {
        const percents = items.map((item) => item.percent).filter((percent) => percent != null);
        const average = percents.length ? Math.round(percents.reduce((sum, percent) => sum + percent, 0) / percents.length) : null;
        return (
          <Card key={subject} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900 dark:text-white">{subject}</h2>
              {average != null && <Badge tone={toneForPercent(average)}>{average}% &middot; {letterFor(average)}</Badge>}
            </div>
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-700">
              {items.map((item) => (
                <li key={item.submission_id} className="py-3 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{item.assignment_title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {dates.day(item.graded_at)}
                        {item.is_late && <span className="text-red-600 dark:text-red-400"> &middot; {t.common.late}</span>}
                      </p>
                    </div>
                    <p className="text-right text-sm whitespace-nowrap">
                      <span className="font-semibold text-slate-900 dark:text-white">{item.score ?? "—"}/{item.max_score}</span>
                      {item.percent != null && (
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {item.percent}%{item.grade?.trim() ? ` · ${item.grade.trim()}` : ""}
                        </span>
                      )}
                    </p>
                  </div>
                  {item.feedback && (
                    <p className="mt-2 flex gap-2 rounded-lg bg-slate-50 dark:bg-slate-700/50 px-3 py-2 text-sm text-slate-600 dark:text-slate-300">
                      <MessageSquareQuote aria-label={g.teacherFeedback} className="w-4 h-4 mt-0.5 flex-shrink-0 text-slate-400" />
                      {item.feedback}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

function StudentMarks({ marks }: { marks: StudentMark[] }) {
  const g = useParentText().grades;
  const c = useParentText().common;
  if (marks.length === 0) return <EmptyState message={g.noStudentMarks} />;

  const labels = {
    quiz: g.colQuiz, test: g.colTest, mid: g.colMid, final: g.colFinal, assignment: g.colAssignment, other: g.colOther, attendance: g.colAttendance,
  };
  const columns = MARK_COLUMNS.filter((column) => marks.some((mark) => mark[column] != null));

  return (
    <Card className="overflow-hidden">
      <p className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">{g.studentMarksDesc}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-300">
              <th scope="col" className="px-5 py-3 text-left font-semibold">{c.subject}</th>
              {columns.map((column) => <th key={column} scope="col" className="px-3 py-3 text-right font-semibold">{labels[column]}</th>)}
              <th scope="col" className="px-3 py-3 text-right font-semibold">{g.colAverage}</th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">{g.colGrade}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {marks.map((mark) => (
              <tr key={mark.subject}>
                <th scope="row" className="px-5 py-3 text-left font-medium text-slate-900 dark:text-white">
                  {mark.subject}
                  <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{mark.class_name}</span>
                </th>
                {columns.map((column) => (
                  <td key={column} className="px-3 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{mark[column] ?? "—"}</td>
                ))}
                <td className="px-3 py-3 text-right tabular-nums font-semibold text-slate-900 dark:text-white">{mark.percent == null ? "—" : `${mark.percent}%`}</td>
                <td className="px-5 py-3 text-right">
                  {mark.letter_grade ? <Badge tone={toneForPercent(mark.percent)}>{mark.letter_grade.trim()}</Badge> : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Analysis({ performance, grades }: { performance: Performance; grades: AssignmentGrade[] }) {
  const g = useParentText().grades;
  if (performance.average_score == null || !performance.risk_level) return <EmptyState message={g.noPrediction} />;

  const advice = { LOW: g.adviceLow, MEDIUM: g.adviceMedium, HIGH: g.adviceHigh }[performance.risk_level];
  const level = { LOW: g.riskLow, MEDIUM: g.riskMedium, HIGH: g.riskHigh }[performance.risk_level];
  const graded = grades.filter((grade) => grade.percent != null).sort((a, b) => b.percent! - a.percent!);
  const strong = graded.filter((grade) => grade.percent! >= 80).slice(0, 5);
  const weak = graded.filter((grade) => grade.percent! < 70).reverse().slice(0, 5);

  return (
    <div className="space-y-4">
      <Card className="p-5 flex gap-3">
        <Lightbulb aria-hidden className="w-5 h-5 mt-0.5 flex-shrink-0 text-orange-600 dark:text-orange-400" />
        <div>
          <Badge tone={RISK_TONE[performance.risk_level]}>{level}</Badge>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{advice}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{g.adviceBasis.replace("{count}", String(performance.graded_items))}</p>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold text-slate-900 dark:text-white">{g.averageBySubject}</h2>
        <ul className="mt-4 space-y-4">
          {performance.subjects.map((subject) => (
            <li key={subject.subject}>
              <p className="mb-1 flex justify-between gap-3 text-sm text-slate-700 dark:text-slate-300">
                <span>{subject.subject}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{g.assessments.replace("{count}", String(subject.assessments))}</span>
              </p>
              <PercentBar percent={subject.average} label={subject.subject} />
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 items-start">
        <WorkList title={g.strengths} empty={g.noHighScores} items={strong} />
        <WorkList title={g.areasForImprovement} empty={g.noLowScores} items={weak} />
      </div>
    </div>
  );
}

function WorkList({ title, empty, items }: { title: string; empty: string; items: AssignmentGrade[] }) {
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-slate-900 dark:text-white">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li key={item.submission_id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 text-slate-700 dark:text-slate-300">
                {item.assignment_title}
                <span className="block text-xs text-slate-500 dark:text-slate-400">{item.subject}</span>
              </span>
              <Badge tone={toneForPercent(item.percent)}>{item.percent}%</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TranscriptSection({ transcript, child }: { transcript: Transcript; child: Child }) {
  const t = useParentText();
  const g = t.grades;
  const dates = useParentDates();
  const [downloading, setDownloading] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  async function download(item: Transcript["official_transcripts"][number]) {
    setDownloading(item.transcript_id);
    setFailed(false);
    try {
      await downloadAuthenticatedFile(item.download_url, `${item.serial_number}.pdf`);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 items-start">
      <Card className="p-5">
        <h2 className="font-semibold text-slate-900 dark:text-white">{g.officialTranscript}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{g.officialTranscriptHint.replace("{name}", child.full_name)}</p>
        {failed && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{g.downloadFailed}</p>}
        {transcript.official_transcripts.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 p-4 text-sm text-slate-600 dark:text-slate-300">{g.transcriptNotGenerated}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {transcript.official_transcripts.map((item) => (
              <li key={item.transcript_id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <FileText aria-hidden className="w-5 h-5 text-slate-400" />
                <p className="flex-1 min-w-0 text-sm font-medium text-slate-900 dark:text-white break-all">
                  {item.serial_number}
                  <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{g.issuedOn.replace("{date}", dates.day(item.issued_at))}</span>
                </p>
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => download(item)}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-800"
                >
                  <Download aria-hidden className="w-4 h-4" />
                  {downloading === item.transcript_id ? t.common.loading : g.downloadPdf}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold text-slate-900 dark:text-white">{g.averagesSoFar}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {transcript.term ? `${transcript.term} · ` : ""}{g.averagesSoFarHint}
        </p>
        {transcript.subjects.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{g.noPrediction}</p>
        ) : (
          <table className="mt-4 w-full text-sm">
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {transcript.subjects.map((subject) => (
                <Row key={subject.subject} label={subject.subject} value={`${subject.grade}%`} extra={subject.letter_grade} />
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 dark:border-slate-600 font-semibold">
              <Row label={g.overallAverage} value={`${transcript.average_grade}%`} extra={`GPA ${transcript.gpa?.toFixed(2)}`} />
            </tfoot>
          </table>
        )}
      </Card>
    </div>
  );
}

function Row({ label, value, extra }: { label: string; value: string; extra: ReactNode }) {
  return (
    <tr className="text-slate-700 dark:text-slate-300">
      <th scope="row" className="py-2 text-left [font-weight:inherit]">{label}</th>
      <td className="py-2 text-right tabular-nums text-slate-900 dark:text-white">{value}</td>
      <td className="py-2 pl-3 text-right w-24">{extra}</td>
    </tr>
  );
}
