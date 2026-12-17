import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { Badge, Button, EmptyState, SectionHeader, StatCard, TText } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDate, studentName, type Row } from '../shared';
import { ChoiceChip, InfoRow, ListCard, useStudentTheme } from '../ui';

type ReportTab = 'class' | 'student';

function reportClassIdOf(item: Row | undefined) {
  if (!item) return null;
  return item.class_id || item.school_class?.class_id || item.class_subject_id || null;
}

function classReportText(report: Row) {
  const lines = [
    'OFFICIAL ACADEMIC SUMMARY REPORT',
    `${report.class_name || ''} — ${report.subject_name || ''}`,
    `Generated on: ${formatDisplayDate(report.generated_at || new Date())}`,
    '',
    `Class Average: ${report.class_average ?? '—'}%`,
    `Pass Rate: ${report.pass_rate ?? '—'}%`,
    `Total Enrolled: ${report.total_students ?? '—'}`,
  ];
  const performers = asArray<Row>(report.top_performers);
  if (performers.length) {
    lines.push('', 'Top Performing Students:');
    performers.forEach((tp, index) => {
      lines.push(`#${index + 1} ${tp.name || 'Student'} — Score: ${tp.average ?? '—'}%`);
    });
  }
  const subjects = asArray<Row>(report.subject_performance);
  if (subjects.length) {
    lines.push('', 'Subject Performance Distribution:');
    subjects.forEach((sp) => {
      lines.push(
        `${sp.subject || 'Subject'} — Avg: ${sp.average ?? '—'}%, High: ${sp.highest ?? '—'}%, Low: ${sp.lowest ?? '—'}%`,
      );
    });
  }
  return lines.join('\n');
}

function studentReportText(report: Row) {
  const lines = [
    'OFFICIAL STUDENT ACADEMIC TRANSCRIPT',
    `${report.student_name || 'Student'}`,
    `Student ID: ${report.student_number || '—'} · Class: ${report.class_name || '—'}`,
    `Date Issued: ${formatDisplayDate(report.generated_at || new Date())}`,
    '',
    `Cumulative Average: ${report.overall_average ?? '—'}%`,
    `Attendance: ${report.attendance_rate?.percentage ?? '100'}% (${report.attendance_rate?.present_days ?? 0} of ${report.attendance_rate?.total_days ?? 0} days present)`,
    `Conduct Grade: ${report.conduct?.grade || 'A'} (Rating: ${report.conduct?.rating ?? 5}/5 Stars)`,
  ];
  const grades = asArray<Row>(report.subject_grades);
  if (grades.length) {
    lines.push('', 'Coursework & Subject Marks:');
    grades.forEach((g) => {
      lines.push(`${g.subject || 'Subject'} — Score: ${g.score ?? '—'}, Grade: ${g.letter_grade || 'A'}`);
    });
  }
  if (report.conduct?.comments) {
    lines.push('', 'Conduct & Behavioral Evaluation Comments:', report.conduct.comments);
  }
  return lines.join('\n');
}

function SubHeading({ children }: { children: string }) {
  const { colors } = useStudentTheme();
  return (
    <TText style={{ color: colors.muted, fontSize: 13, fontWeight: '800', marginTop: 14, marginBottom: 8 }}>
      {children}
    </TText>
  );
}

function ReportTabButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useStudentTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        alignItems: 'center',
        paddingVertical: 11,
        paddingHorizontal: 8,
        opacity: pressed ? 0.8 : 1,
      })}>
      <TText
        style={{
          color: selected ? colors.primary : colors.muted,
          fontSize: 12.5,
          fontWeight: selected ? '800' : '600',
          textAlign: 'center',
        }}>
        {label}
      </TText>
      <View
        style={{
          marginTop: 6,
          height: 3,
          borderRadius: 2,
          width: '70%',
          backgroundColor: selected ? colors.primary : 'transparent',
        }}
      />
    </Pressable>
  );
}

export function ReportsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [activeTab, setActiveTab] = useState<ReportTab>('class');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [classReport, setClassReport] = useState<Row | null>(null);
  const [studentReport, setStudentReport] = useState<Row | null>(null);
  const [generating, setGenerating] = useState(false);

  const reportClass = ctx.activeClass ?? ctx.classes[0];
  const reportClassId = reportClassIdOf(reportClass);
  const reportClassName = reportClass
    ? `${reportClass.school_class?.class_name || `Class ${reportClass.class_id}`} — ${reportClass.subject?.subject_name || 'Subject'}`
    : 'No class selected';

  // Default the student picker to the first roster student whenever the class changes.
  useEffect(() => {
    queueMicrotask(() => {
      if (ctx.students.length > 0) {
        setSelectedStudentId((current) =>
          current && ctx.students.some((student) => student.student_id === current)
            ? current
            : ctx.students[0].student_id,
        );
      } else {
        setSelectedStudentId(null);
      }
    });
  }, [ctx.students]);

  async function generateReport() {
    if (!reportClassId) {
      ctx.notify('Please select a class.', 'error');
      return;
    }
    if (activeTab === 'student' && !selectedStudentId) {
      ctx.notify('Please select a student for the individual academic report.', 'error');
      return;
    }
    setGenerating(true);
    try {
      if (activeTab === 'class') {
        const data = await ctx.request(`/teacher/reports/class/${reportClassId}`, 'GET');
        setClassReport(data as Row);
        setStudentReport(null);
        ctx.notify('Class academic report generated!', 'success');
      } else {
        const data = await ctx.request(`/teacher/reports/student/${selectedStudentId}`, 'GET');
        setStudentReport(data as Row);
        setClassReport(null);
        ctx.notify('Student academic transcript report generated!', 'success');
      }
    } catch (error) {
      await ctx.handleError(error);
    } finally {
      setGenerating(false);
    }
  }

  async function shareReport() {
    const text =
      activeTab === 'class' && classReport
        ? classReportText(classReport)
        : activeTab === 'student' && studentReport
          ? studentReportText(studentReport)
          : null;
    if (!text) return;
    try {
      await Share.share({ message: text });
    } catch {
      ctx.notify('Could not share the report', 'error');
    }
  }

  const hasReport = (activeTab === 'class' && classReport) || (activeTab === 'student' && studentReport);

  return (
    <View>
      {/* Report type tabs */}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <ReportTabButton
          label="Class Report"
          selected={activeTab === 'class'}
          onPress={() => {
            setActiveTab('class');
            setClassReport(null);
            setStudentReport(null);
          }}
        />
        <ReportTabButton
          label="Student Transcript"
          selected={activeTab === 'student'}
          onPress={() => {
            setActiveTab('student');
            setClassReport(null);
            setStudentReport(null);
          }}
        />
      </View>

      {/* Generator card — the class itself is chosen via the header class picker */}
      <ListCard>
        <SectionHeader title="Generate Official Report" subtitle={reportClassName} />

        {activeTab === 'student' ? (
          <>
            <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>
              Select Student *
            </TText>
            <View style={styles.chipWrap}>
              {ctx.students.map((student) => (
                <ChoiceChip
                  key={student.student_id}
                  label={`${studentName(student)}${student.student_number ? ` (${student.student_number})` : ''}`}
                  selected={selectedStudentId === student.student_id}
                  onPress={() => setSelectedStudentId(student.student_id)}
                />
              ))}
            </View>
            {ctx.students.length === 0 ? (
              <TText style={{ color: colors.muted, fontSize: 12.5 }}>No students in this class roster.</TText>
            ) : null}
          </>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            label={generating ? 'Analyzing...' : 'Generate Report'}
            icon={{ ios: 'doc.text.magnifyingglass', android: 'analytics' }}
            onPress={() => void generateReport()}
            disabled={generating || !reportClassId}
            loading={generating}
            style={{ flex: 1 }}
          />
          {hasReport ? (
            <Button
              label="Share"
              variant="secondary"
              icon={commonIcons.send}
              onPress={() => void shareReport()}
              style={{ minHeight: 46, paddingHorizontal: 16 }}
              labelStyle={{ fontSize: 13 }}
            />
          ) : null}
        </View>
      </ListCard>

      {/* ── CLASS REPORT ─────────────────────────────────────────────── */}
      {activeTab === 'class' && classReport ? (
        <ListCard>
          <SectionHeader
            title={`${classReport.class_name || ''} — ${classReport.subject_name || ''}`}
            subtitle={`Official Academic Summary Report · Generated ${formatDisplayDate(classReport.generated_at || new Date())}`}
            right={<Badge tone="success">Active Term Report</Badge>}
          />

          <View style={styles.statRow}>
            <StatCard label="Class Average" value={`${classReport.class_average ?? '—'}%`} icon={commonIcons.chart} tint="primary" />
            <StatCard label="Pass Rate" value={`${classReport.pass_rate ?? '—'}%`} icon={commonIcons.trophy} tint="success" />
            <StatCard label="Total Enrolled" value={classReport.total_students ?? '—'} icon={commonIcons.users} tint="navy" />
          </View>

          {asArray<Row>(classReport.top_performers).length > 0 ? (
            <>
              <SubHeading>Top Performing Students</SubHeading>
              {asArray<Row>(classReport.top_performers).map((tp, index) => (
                <View key={index} style={styles.perfRow}>
                  <View style={[styles.rankBadge, { backgroundColor: colors.goldSoft }]}>
                    <TText style={{ color: colors.mode === 'dark' ? colors.gold : '#8a5b00', fontSize: 11, fontWeight: '800' }}>
                      #{index + 1}
                    </TText>
                  </View>
                  <View style={{ flex: 1 }}>
                    <TText numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                      {tp.name}
                    </TText>
                    <TText style={{ color: colors.muted, fontSize: 11.5 }}>Score: {tp.average ?? '—'}%</TText>
                  </View>
                </View>
              ))}
            </>
          ) : null}

          {asArray<Row>(classReport.subject_performance).length > 0 ? (
            <>
              <SubHeading>Subject Performance Distribution</SubHeading>
              {asArray<Row>(classReport.subject_performance).map((sp, index) => (
                <ListCard key={index} style={{ marginBottom: 8 }}>
                  <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>{sp.subject}</TText>
                  <InfoRow label="Average" value={`${sp.average ?? '—'}%`} />
                  <InfoRow label="Highest" value={`${sp.highest ?? '—'}%`} />
                  <InfoRow label="Lowest" value={`${sp.lowest ?? '—'}%`} />
                </ListCard>
              ))}
            </>
          ) : null}
        </ListCard>
      ) : null}

      {/* ── STUDENT TRANSCRIPT ───────────────────────────────────────── */}
      {activeTab === 'student' && studentReport ? (
        <ListCard>
          <SectionHeader
            title={studentReport.student_name || 'Student'}
            subtitle={`Student ID: ${studentReport.student_number || '—'} · Class: ${studentReport.class_name || '—'} · Issued ${formatDisplayDate(studentReport.generated_at || new Date())}`}
          />

          <View style={styles.statRow}>
            <StatCard label="Cumulative Average" value={`${studentReport.overall_average ?? '—'}%`} icon={commonIcons.percent} tint="success" />
            <StatCard
              label="Attendance"
              value={`${studentReport.attendance_rate?.percentage ?? '100'}%`}
              icon={commonIcons.check}
              tint="primary"
            />
            <StatCard label="Conduct Grade" value={studentReport.conduct?.grade || 'A'} icon={commonIcons.star} tint="gold" />
          </View>
          <TText style={{ color: colors.muted, fontSize: 11.5, marginBottom: 10 }}>
            {studentReport.attendance_rate?.present_days ?? 0} of {studentReport.attendance_rate?.total_days ?? 0} days present ·
            Rating: {studentReport.conduct?.rating ?? 5}/5 Stars
          </TText>

          {asArray<Row>(studentReport.subject_grades).length > 0 ? (
            <>
              <SubHeading>Coursework & Subject Marks</SubHeading>
              {asArray<Row>(studentReport.subject_grades).map((grade, index) => (
                <View
                  key={index}
                  style={[styles.gradeRow, { borderTopColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>{grade.subject}</TText>
                    <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>Score: {grade.score ?? '—'}</TText>
                  </View>
                  <Badge tone="success">{grade.letter_grade || 'A'}</Badge>
                </View>
              ))}
            </>
          ) : null}

          {studentReport.conduct?.comments ? (
            <View
              style={{
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surfaceAlt,
                padding: 12,
                marginTop: 8,
              }}>
              <TText style={{ color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 }}>
                Conduct & Behavioral Evaluation Comments
              </TText>
              <TText style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>
                {studentReport.conduct.comments}
              </TText>
            </View>
          ) : null}
        </ListCard>
      ) : null}

      {!hasReport ? (
        <ListCard padded={false}>
          <EmptyState
            icon={commonIcons.file}
            title={activeTab === 'class' ? 'No class report yet' : 'No transcript yet'}
            message="Pick a class and student, then tap Generate Report to build the official summary."
          />
        </ListCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 6,
  },
  perfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
