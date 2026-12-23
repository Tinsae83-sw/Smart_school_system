import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
  StatCard,
  TText,
  TTextInput,
} from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v } from '@/lib/validation';
import { asArray, formatDisplayDate, letterGradeTone, type Row } from '../shared';

type TabType = 'grades' | 'performance' | 'transcript' | 'simulator';

const tabOptions: { id: TabType; label: string; icon: typeof commonIcons.chart }[] = [
  { id: 'grades', label: 'Subject Grades', icon: commonIcons.chart },
  { id: 'performance', label: 'Performance', icon: commonIcons.chart },
  { id: 'transcript', label: 'Transcript', icon: commonIcons.gradCap },
  { id: 'simulator', label: 'Grade Calculator', icon: commonIcons.percent },
];

type Grade = Row;
type SubmissionGrade = Row;

type SubjectGrades = {
  subject_name: string;
  subject_code: string;
  teacher_name: string;
  grades: Grade[];
  submissions: SubmissionGrade[];
};

type SimCourse = {
  id: string;
  name: string;
  credits: number;
  grade: string;
};

const gradeScale: Record<string, number> = {
  'A+': 4.0, 'A': 4.0, 'A-': 3.7,
  'B+': 3.3, 'B': 3.0, 'B-': 2.7,
  'C+': 2.3, 'C': 2.0, 'C-': 1.7,
  'D': 1.0, 'F': 0.0,
};

const gradeOptions = Object.keys(gradeScale);

function getTypeLabel(type: unknown): string {
  const labels: Record<string, string> = {
    TEST: 'Test',
    MID: 'Midterm',
    FINAL: 'Final Exam',
    ASSIGNMENT: 'Assignment',
    OTHER: 'Other',
  };
  return labels[String(type || '')] || String(type || '—');
}

function scoreBarColor(score: number, colors: ReturnType<typeof useStudentTheme>['colors']) {
  if (score >= 80) return colors.success;
  if (score >= 60) return colors.info;
  if (score >= 50) return colors.warning;
  return colors.danger;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function GradesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [activeTab, setActiveTab] = useState<TabType>('grades');
  const [targetGpa, setTargetGpa] = useState('3.80');
  const [targetGpaError, setTargetGpaError] = useState('');
  const [simCourses, setSimCourses] = useState<SimCourse[]>([
    { id: '1', name: 'Mathematics', credits: 4, grade: 'A' },
    { id: '2', name: 'English Language', credits: 3, grade: 'A' },
    { id: '3', name: 'Physics / Chemistry', credits: 4, grade: 'B+' },
    { id: '4', name: 'Biology / Social Studies', credits: 3, grade: 'A' },
  ]);

  const gradesPayload = ctx.data?.grades as Row | Row[] | undefined;
  const performance = (ctx.data?.performance ?? null) as Row | null;
  const transcript = (ctx.data?.transcript ?? null) as Row | null;

  // Group marks and submissions by subject, mirroring the web page.
  const subjectGrades = useMemo<SubjectGrades[]>(() => {
    const map = new Map<string, SubjectGrades>();
    const studentMarks = Array.isArray(gradesPayload)
      ? []
      : asArray<Grade>((gradesPayload as Row | undefined)?.studentMarks ?? (gradesPayload as Row | undefined)?.student_marks);
    const submissions = Array.isArray(gradesPayload)
      ? []
      : asArray<SubmissionGrade>((gradesPayload as Row | undefined)?.submissions);

    studentMarks.forEach((mark) => {
      const key = `${mark.subject_code ?? mark.subject}-${mark.teacher_name ?? ''}`;
      if (!map.has(key)) {
        map.set(key, {
          subject_name: String(mark.subject ?? 'Subject'),
          subject_code: String(mark.subject_code ?? ''),
          teacher_name: String(mark.teacher_name ?? ''),
          grades: [],
          submissions: [],
        });
      }
      map.get(key)!.grades.push(mark);
    });
    submissions.forEach((sub) => {
      const key = `${sub.subject ?? ''}-${sub.teacher_name ?? ''}`;
      if (!map.has(key)) {
        map.set(key, {
          subject_name: String(sub.subject ?? 'Subject'),
          subject_code: '',
          teacher_name: String(sub.teacher_name ?? ''),
          grades: [],
          submissions: [],
        });
      }
      map.get(key)!.submissions.push(sub);
    });
    return Array.from(map.values());
  }, [gradesPayload]);

  const summary = (transcript?.academic_summary ?? {}) as Row;
  const averageGrade = summary.average_grade ?? summary.cumulative_average ?? 85;
  const transcriptSubjects = asArray<Row>(transcript?.subjects);
  const attendance = (transcript?.attendance ?? {}) as Row;
  const conduct = (transcript?.conduct ?? {}) as Row;
  const student = (transcript?.student ?? {}) as Row;

  // GPA simulator derivations
  const totalSimCredits = simCourses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0);
  const totalSimPoints = simCourses.reduce(
    (sum, c) => sum + (Number(c.credits) || 0) * (gradeScale[c.grade] ?? 0),
    0,
  );
  const simSemesterGpa = totalSimCredits > 0 ? (totalSimPoints / totalSimCredits).toFixed(2) : '0.00';
  const currentCredits = num(summary.total_credit_hours);
  const currentPoints = num(summary.cumulative_gpa) * currentCredits;
  const projectedTotalCredits = currentCredits + totalSimCredits;
  const projectedCumulativeGpa =
    projectedTotalCredits > 0
      ? ((currentPoints + totalSimPoints) / projectedTotalCredits).toFixed(2)
      : simSemesterGpa;
  const target = parseFloat(targetGpa) || 3.8;
  const targetGpaValidator = v.number({ label: 'Target GPA', min: 0, max: 4 });
  const requiredPoints = target * projectedTotalCredits - currentPoints;
  const requiredAvg = totalSimCredits > 0 ? (requiredPoints / totalSimCredits).toFixed(2) : 'N/A';
  const projectedGpaNum = Number(projectedCumulativeGpa);
  const honorsLabel =
    projectedGpaNum >= 3.8 ? 'High Honors' : projectedGpaNum >= 3.5 ? 'Honors' : projectedGpaNum >= 2.0 ? 'Good Standing' : 'Academic Warning';

  const updateCourse = (id: string, field: keyof SimCourse, value: string | number) => {
    setSimCourses((current) => current.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
  };
  const addCourse = () => {
    setSimCourses((current) => [
      ...current,
      { id: `sim-${Date.now()}`, name: `Course ${current.length + 1}`, credits: 3, grade: 'A' },
    ]);
  };
  const removeCourse = (id: string) => {
    setSimCourses((current) => current.filter((c) => c.id !== id));
  };
  const loadFromTranscript = () => {
    if (!transcriptSubjects.length) return;
    setSimCourses(
      transcriptSubjects.map((s, index) => ({
        id: `t-${index}`,
        name: String(s.subject_name ?? `Course ${index + 1}`),
        credits: num(s.credit_hour) || 3,
        grade: String(s.letter_grade ?? 'A'),
      })),
    );
  };

  return (
    <View>
      <SectionHeader
        title="Grades & Academic Record"
        subtitle="View your course grades, cumulative average, class rank, and official transcript."
      />

      {transcript ? (
        <Card style={styles.summaryBanner}>
          <View style={styles.summaryGrid}>
            <View style={{ flex: 1, minWidth: '40%' }}>
              <TText style={styles.bannerLabel}>Average Grade</TText>
              <TText style={styles.bannerValue}>{averageGrade}%</TText>
              <TText style={styles.bannerSub}>From total marks to date</TText>
            </View>
            <View style={{ flex: 1, minWidth: '40%' }}>
              <TText style={styles.bannerLabel}>Class Rank</TText>
              <TText style={styles.bannerValue}>#{summary.class_rank ?? '—'}</TText>
              <TText style={styles.bannerSub}>of {summary.total_class_students ?? '—'} students</TText>
            </View>
            <View style={{ flex: 1, minWidth: '40%' }}>
              <TText style={styles.bannerLabel}>Credit Hours</TText>
              <TText style={styles.bannerValue}>{summary.total_credit_hours ?? '—'}</TText>
              <TText style={styles.bannerSub}>Total credits</TText>
            </View>
            <View style={{ flex: 1, minWidth: '40%' }}>
              <TText style={styles.bannerLabel}>Academic Standing</TText>
              <TText style={[styles.bannerValue, { fontSize: 16 }]} numberOfLines={2}>
                {summary.academic_standing ?? '—'}
              </TText>
            </View>
          </View>
        </Card>
      ) : null}

      <Chips
        options={tabOptions.map((tab) => ({ id: tab.id, label: tab.label, icon: tab.icon }))}
        selected={activeTab}
        onSelect={(id) => setActiveTab(id as TabType)}
      />

      {/* ── GRADES TAB ── */}
      {activeTab === 'grades' ? (
        subjectGrades.length === 0 ? (
          <Card>
            <EmptyState
              icon={commonIcons.chart}
              title="No Grades Available"
              message="Your grades will appear here once they are posted by your teachers."
            />
          </Card>
        ) : (
          subjectGrades.map((subject, index) => {
            const totalCount = subject.grades.length + subject.submissions.length;
            return (
              <Card key={`${subject.subject_code}-${index}`} style={{ marginBottom: 12 }}>
                <View style={[styles.subjectHeader, { backgroundColor: colors.primary }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText style={styles.subjectTitle}>{subject.subject_name}</TText>
                    <TText style={styles.subjectSub}>
                      {[subject.subject_code, subject.teacher_name].filter(Boolean).join(' • ') || '—'}
                    </TText>
                  </View>
                  <TText style={styles.subjectCount}>
                    {totalCount} Grade{totalCount !== 1 ? 's' : ''}
                  </TText>
                </View>
                <View style={{ paddingTop: 12 }}>
                  {subject.grades.length > 0 ? (
                    <View style={{ marginBottom: 12 }}>
                      <TText style={[styles.groupLabel, { color: colors.muted }]}>ASSESSMENT GRADES</TText>
                      {subject.grades.map((grade) => (
                        <View
                          key={grade.mark_id ?? `${grade.type}-${grade.score}`}
                          style={[styles.gradeRow, { borderBottomColor: colors.border }]}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Badge tone="neutral">{getTypeLabel(grade.type)}</Badge>
                          </View>
                          <TText style={{ color: colors.text, fontSize: 13, fontWeight: '700', width: 60, textAlign: 'right' }}>
                            {grade.score != null ? Number(grade.score).toFixed(2) : 'N/A'}
                          </TText>
                          <View style={{ width: 56, alignItems: 'flex-end' }}>
                            {grade.letter_grade ? (
                              <Badge tone={letterGradeTone(grade.letter_grade)}>{String(grade.letter_grade)}</Badge>
                            ) : (
                              <TText style={{ color: colors.faint, fontSize: 12 }}>—</TText>
                            )}
                          </View>
                          <TText style={{ color: colors.muted, fontSize: 11, width: 76, textAlign: 'right' }}>
                            {formatDisplayDate(grade.graded_at)}
                          </TText>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {subject.submissions.length > 0 ? (
                    <View>
                      <TText style={[styles.groupLabel, { color: colors.muted }]}>ASSIGNMENT GRADES</TText>
                      {subject.submissions.map((sub) => (
                        <View
                          key={sub.submission_id ?? sub.assignment_title}
                          style={[styles.submissionRow, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                              {sub.assignment_title ?? '—'}
                            </TText>
                            <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
                              Score:{' '}
                              {sub.score != null ? Number(sub.score).toFixed(2) : 'N/A'} /{' '}
                              {sub.max_score != null ? Number(sub.max_score).toFixed(2) : 'N/A'}
                            </TText>
                            {sub.feedback ? (
                              <TText style={{ color: colors.muted, fontSize: 11.5, fontStyle: 'italic', marginTop: 4 }} numberOfLines={2}>
                                Feedback: “{sub.feedback}”
                              </TText>
                            ) : null}
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 4 }}>
                            {sub.grade ? (
                              <Badge tone={letterGradeTone(sub.grade)}>{String(sub.grade)}</Badge>
                            ) : (
                              <TText style={{ color: colors.faint, fontSize: 11.5 }}>Pending</TText>
                            )}
                            <TText style={{ color: colors.faint, fontSize: 10.5 }}>
                              {formatDisplayDate(sub.submitted_at)}
                            </TText>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {totalCount === 0 ? (
                    <TText style={{ color: colors.muted, fontSize: 12.5, textAlign: 'center', paddingVertical: 16 }}>
                      No grades posted yet for this subject.
                    </TText>
                  ) : null}
                </View>
              </Card>
            );
          })
        )
      ) : null}

      {/* ── PERFORMANCE TAB ── */}
      {activeTab === 'performance' ? (
        performance ? (
          <View>
            <View style={styles.statsGrid}>
              <StatCard
                label="Overall Average"
                value={`${performance.average_score ?? performance.average_grade ?? averageGrade}%`}
                icon={commonIcons.chart}
                tint="primary"
              />
              <StatCard
                label="Class Rank"
                value={`#${performance.class_rank || summary.class_rank || 'N/A'}`}
                icon={commonIcons.trophy}
                tint="warning"
              />
              <StatCard
                label="Attendance Rate"
                value={`${performance.attendance_rate || attendance.percentage || 0}%`}
                icon={commonIcons.calendar}
                tint="success"
              />
              <StatCard
                label="Subjects Passing"
                value={`${performance.subjects_passing || transcriptSubjects.length}/${performance.total_subjects || transcriptSubjects.length}`}
                icon={commonIcons.gradCap}
                tint="navy"
              />
            </View>

            {transcriptSubjects.length > 0 ? (
              <Card>
                <TText style={[styles.cardTitle, { color: colors.text }]}>Subject Performance Overview</TText>
                {transcriptSubjects.map((subj, index) => {
                  const finalScore = num(subj.final_score);
                  return (
                    <View key={subj.subject_id ?? index} style={[styles.perfRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 12 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                            {subj.subject_name ?? '—'}
                          </TText>
                          <TText style={{ color: colors.muted, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                            {subj.teacher_name ?? ''}
                          </TText>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          {subj.letter_grade ? (
                            <Badge tone={letterGradeTone(subj.letter_grade)}>{String(subj.letter_grade)}</Badge>
                          ) : null}
                          <TText style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{finalScore}%</TText>
                        </View>
                      </View>
                      <ProgressBar
                        value={Math.min(finalScore, 100)}
                        color={scoreBarColor(finalScore, colors)}
                        height={8}
                      />
                    </View>
                  );
                })}
              </Card>
            ) : null}
          </View>
        ) : (
          <Card>
            <EmptyState
              icon={commonIcons.chart}
              title="Performance data unavailable"
              message="Performance data unavailable at this time."
            />
          </Card>
        )
      ) : null}

      {/* ── TRANSCRIPT TAB ── */}
      {activeTab === 'transcript' ? (
        transcript ? (
          <Card style={styles.transcriptCard}>
            <View style={[styles.transcriptHeader, { borderBottomColor: colors.border }]}>
              <Icon ios="graduationcap" android="school" size={22} color={colors.gold} />
              <TText style={[styles.transcriptTitle, { color: colors.text }]}>Official Academic Transcript</TText>
              <TText style={{ color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginTop: 3 }}>
                SMART SCHOOL SYSTEM · OFFICE OF THE REGISTRAR
              </TText>
            </View>

            <View style={styles.transcriptBody}>
              <View style={[styles.infoGrid, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TranscriptField label="Student Name" value={student.name} />
                <TranscriptField label="Student ID" value={student.student_number} />
                <TranscriptField label="Class / Grade" value={student.class} />
                <TranscriptField label="Academic Year" value="2026/2027" />
              </View>

              {transcriptSubjects.length > 0 ? (
                <View style={[styles.tableWrap, { borderColor: colors.border }]}>
                  <View style={[styles.tableHeaderRow, { backgroundColor: colors.surfaceAlt, borderBottomColor: colors.border }]}>
                    <TText style={[styles.thCell, styles.thSubject, { color: colors.muted }]}>SUBJECT</TText>
                    <TText style={[styles.thCell, { color: colors.muted }]}>CODE</TText>
                    <TText style={[styles.thCell, { color: colors.muted }]}>CR</TText>
                    <TText style={[styles.thCell, { color: colors.muted }]}>AVG</TText>
                    <TText style={[styles.thCell, { color: colors.muted }]}>GRD</TText>
                  </View>
                  {transcriptSubjects.map((subj, index) => (
                    <View
                      key={subj.subject_id ?? index}
                      style={[
                        styles.tableRow,
                        { borderBottomColor: colors.border, backgroundColor: index % 2 === 0 ? 'transparent' : colors.surfaceAlt },
                      ]}>
                      <TText style={[styles.tdCell, styles.tdSubject, { color: colors.text }]} numberOfLines={2}>
                        {subj.subject_name ?? '—'}
                      </TText>
                      <TText style={[styles.tdCell, { color: colors.muted }]}>{subj.subject_code ?? '—'}</TText>
                      <TText style={[styles.tdCell, { color: colors.text }]}>{subj.credit_hour ?? '—'}</TText>
                      <TText style={[styles.tdCell, { color: colors.text, fontWeight: '700' }]}>{subj.final_score}%</TText>
                      <TText style={[styles.tdCell, { color: colors.text, fontWeight: '800' }]}>{subj.letter_grade ?? '—'}</TText>
                      <TText style={[styles.tdCell, styles.tdTeacher, { color: colors.muted }]} numberOfLines={1}>
                        {subj.teacher_name ?? '—'}
                      </TText>
                    </View>
                  ))}
                  <View style={[styles.tableRow, styles.tableFooter, { backgroundColor: colors.surfaceAlt, borderTopColor: colors.border }]}>
                    <TText style={[styles.tdCell, styles.tdSubject, { color: colors.text, fontWeight: '800' }]}>Cumulative Summary</TText>
                    <TText style={[styles.tdCell, { color: colors.muted }]}>—</TText>
                    <TText style={[styles.tdCell, { color: colors.text, fontWeight: '700' }]}>{summary.total_credit_hours ?? '—'}</TText>
                    <TText style={[styles.tdCell, { color: colors.text, fontWeight: '700' }]}>{averageGrade}%</TText>
                    <TText style={[styles.tdCell, { color: colors.text, fontWeight: '800' }]}>
                      {num(averageGrade) >= 90 ? 'A' : num(averageGrade) >= 80 ? 'B' : 'C'}
                    </TText>
                    <TText style={[styles.tdCell, styles.tdTeacher, { color: colors.muted }]} numberOfLines={1}>
                      Official Recorded Result
                    </TText>
                  </View>
                </View>
              ) : null}

              <View style={styles.summaryCards}>
                <View style={[styles.summaryCell, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <TText style={[styles.summaryLabel, { color: colors.muted }]}>Overall Average</TText>
                  <TText style={[styles.summaryValue, { color: colors.text }]}>{averageGrade}%</TText>
                </View>
                <View style={[styles.summaryCell, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <TText style={[styles.summaryLabel, { color: colors.muted }]}>Class Standing</TText>
                  <TText style={[styles.summaryValue, { color: colors.text }]} numberOfLines={1}>
                    #{summary.class_rank ?? '—'} of {summary.total_class_students ?? '—'}
                  </TText>
                </View>
                <View style={[styles.summaryCell, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <TText style={[styles.summaryLabel, { color: colors.muted }]}>Attendance Rate</TText>
                  <TText style={[styles.summaryValue, { color: colors.text }]}>
                    {attendance.percentage ?? '—'}% ({attendance.present ?? '—'}/{attendance.total ?? '—'} days)
                  </TText>
                </View>
                <View style={[styles.summaryCell, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <TText style={[styles.summaryLabel, { color: colors.muted }]}>Conduct Rating</TText>
                  <TText style={[styles.summaryValue, { color: colors.text }]} numberOfLines={1}>
                    {conduct.conduct || 'Excellent'}
                  </TText>
                </View>
              </View>

              <View style={[styles.signatureRow, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <View style={[styles.signatureLine, { borderBottomColor: colors.faint }]} />
                  <TText style={{ color: colors.text, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
                    Principal / Head of School
                  </TText>
                  <TText style={{ color: colors.faint, fontSize: 9.5, marginTop: 2 }}>Signature & Official Stamp</TText>
                </View>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <View style={[styles.signatureLine, { borderBottomColor: colors.faint }]} />
                  <TText style={{ color: colors.text, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
                    Office of the Registrar
                  </TText>
                  <TText style={{ color: colors.faint, fontSize: 9.5, marginTop: 2 }}>Authorized Signature</TText>
                </View>
              </View>

              <View style={[styles.verifyRow, { borderTopColor: colors.border }]}>
                <TText style={{ color: colors.muted, fontSize: 10.5 }}>
                  Verification Code:{' '}
                  <TText style={{ color: colors.text, fontWeight: '700' }}>{transcript.verification_code ?? '—'}</TText>
                </TText>
                <TText style={{ color: colors.muted, fontSize: 10.5 }}>
                  Issued: {formatDisplayDate(transcript.generated_at)}
                </TText>
              </View>
            </View>
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={commonIcons.file}
              title="Transcript Unavailable"
              message="Your official transcript will be available once grades are recorded."
            />
          </Card>
        )
      ) : null}

      {/* ── SIMULATOR TAB ── */}
      {activeTab === 'simulator' ? (
        <View>
          <Card style={styles.summaryBanner}>
            <View style={styles.summaryGrid}>
              <View style={{ flex: 1, minWidth: '40%' }}>
                <TText style={styles.bannerLabel}>Simulated Term GPA</TText>
                <TText style={styles.bannerValue}>{simSemesterGpa}</TText>
                <TText style={styles.bannerSub}>From {totalSimCredits} credits</TText>
              </View>
              <View style={{ flex: 1, minWidth: '40%' }}>
                <TText style={styles.bannerLabel}>Projected Cumulative</TText>
                <TText style={styles.bannerValue}>{projectedCumulativeGpa}</TText>
                <TText style={styles.bannerSub}>/ 4.00 Scale</TText>
              </View>
              <View style={{ flex: 1, minWidth: '40%' }}>
                <TText style={styles.bannerLabel}>Target Goal GPA</TText>
                <TTextInput
                  value={targetGpa}
                  onChangeText={(value) => {
                    // Allow only digits and a single decimal point while typing.
                    const sanitized = value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
                    setTargetGpa(sanitized);
                    setTargetGpaError(targetGpaValidator(sanitized, {}) ?? '');
                  }}
                  keyboardType="decimal-pad"
                  style={[styles.targetInput, { color: '#FFFFFF', borderColor: targetGpaError ? '#FCA5A5' : 'rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.15)' }]}
                />
                {targetGpaError ? (
                  <TText style={{ color: '#FECACA', fontSize: 9.5, marginTop: 3 }}>{targetGpaError}</TText>
                ) : null}
                <TText style={styles.bannerSub}>
                  Req. Term Avg: <TText style={{ color: '#FFFFFF', fontWeight: '800' }}>{requiredAvg}</TText>
                </TText>
              </View>
              <View style={{ flex: 1, minWidth: '40%' }}>
                <TText style={styles.bannerLabel}>Projected Honors</TText>
                <TText style={[styles.bannerValue, { fontSize: 16 }]}>{honorsLabel}</TText>
              </View>
            </View>
          </Card>

          <Card style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <View style={{ flex: 1, minWidth: 180 }}>
                <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }}>What-If Grade Simulator</TText>
                <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
                  Experiment with different grade combinations to plan your semester target.
                </TText>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {transcriptSubjects.length > 0 ? (
                  <Button label="Load My Courses" variant="secondary" icon={commonIcons.book} onPress={loadFromTranscript} />
                ) : null}
                <Button label="Add Course" icon={commonIcons.plus} onPress={addCourse} />
              </View>
            </View>
          </Card>

          <Card>
            <TText style={[styles.groupLabel, { color: colors.muted }]}>SIMULATED COURSES</TText>
            {simCourses.map((course) => (
              <View key={course.id} style={[styles.simCourse, { borderColor: colors.border }]}>
                <TTextInput
                  value={course.name}
                  onChangeText={(value) => updateCourse(course.id, 'name', value)}
                  placeholder="Course name"
                  placeholderTextColor={colors.faint}
                  maxLength={100}
                  style={[styles.simNameInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
                />
                <View style={styles.simControls}>
                  <View style={{ flex: 1 }}>
                    <TText style={{ color: colors.faint, fontSize: 10, fontWeight: '700', marginBottom: 4 }}>CREDITS</TText>
                    <TTextInput
                      value={String(course.credits)}
                      onChangeText={(value) => {
                        const parsed = parseInt(value, 10);
                        updateCourse(course.id, 'credits', Number.isNaN(parsed) ? 1 : Math.min(20, Math.max(1, parsed)));
                      }}
                      keyboardType="numeric"
                      maxLength={2}
                      style={[styles.simSmallInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <TText style={{ color: colors.faint, fontSize: 10, fontWeight: '700', marginBottom: 4 }}>GRADE</TText>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                      {gradeOptions.map((g) => {
                        const active = course.grade === g;
                        return (
                          <Pressable
                            key={g}
                            onPress={() => updateCourse(course.id, 'grade', g)}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: active ? colors.primary : colors.border,
                              backgroundColor: active ? colors.primary : colors.surfaceAlt,
                            }}>
                            <TText style={{ color: active ? colors.onPrimary : colors.text, fontSize: 11, fontWeight: '800' }}>
                              {g}
                            </TText>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                  <View style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
                    <TText style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>PTS</TText>
                    <TText style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
                      {((Number(course.credits) || 0) * (gradeScale[course.grade] ?? 0)).toFixed(2)}
                    </TText>
                    <Pressable onPress={() => removeCourse(course.id)} hitSlop={8} accessibilityLabel="Remove course">
                      <Icon {...commonIcons.trash} size={16} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}

            <View style={[styles.simFooter, { borderTopColor: colors.border }]}>
              <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '800' }}>Total Simulated</TText>
              <TText style={{ color: colors.muted, fontSize: 11.5 }}>{totalSimCredits} credits</TText>
              <TText style={{ color: colors.success, fontSize: 12.5, fontWeight: '800' }}>
                Term GPA: {simSemesterGpa}
              </TText>
              <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '800' }}>{totalSimPoints.toFixed(2)} pts</TText>
            </View>
          </Card>
        </View>
      ) : null}
    </View>
  );
}

function TranscriptField({ label, value }: { label: string; value: unknown }) {
  const { colors } = useStudentTheme();
  return (
    <View style={{ flex: 1, minWidth: '45%' }}>
      <TText style={{ color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 }}>{label}</TText>
      <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>
        {value === null || value === undefined || value === '' ? '—' : String(value)}
      </TText>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryBanner: {
    backgroundColor: '#0F5257',
    borderColor: '#0F5257',
    marginBottom: 14,
    borderWidth: 0,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  bannerLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  bannerValue: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    marginTop: 4,
  },
  bannerSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10.5,
    marginTop: 3,
  },
  targetInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 4,
    width: 76,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    marginHorizontal: -18,
    marginTop: -18,
    marginBottom: 14,
  },
  subjectTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  subjectSub: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11.5,
    marginTop: 3,
  },
  subjectCount: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  groupLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  submissionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  perfRow: {
    marginBottom: 12,
  },
  transcriptCard: {
    borderWidth: 2,
  },
  transcriptHeader: {
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    marginHorizontal: -18,
    marginTop: -18,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  transcriptTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  transcriptBody: {
    paddingTop: 14,
    gap: 14,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  tableWrap: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  thCell: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  thSubject: { flex: 2.2 },
  tdCell: {
    fontSize: 10,
    flex: 1,
    paddingRight: 4,
  },
  tdSubject: {
    fontWeight: '700',
  },
  tdTeacher: {
    flex: 1.6,
    fontSize: 9.5,
  },
  summaryCards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryCell: {
    flex: 1,
    minWidth: '45%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  summaryLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 4,
  },
  signatureRow: {
    flexDirection: 'row',
    gap: 16,
    borderTopWidth: 1,
    paddingTop: 16,
    marginTop: 4,
  },
  signatureLine: {
    width: '80%',
    borderBottomWidth: 1,
    height: 26,
    marginBottom: 4,
  },
  verifyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  simCourse: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  simNameInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 8,
  },
  simControls: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  simSmallInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    width: 56,
  },
  simFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
    paddingTop: 10,
  },
});
