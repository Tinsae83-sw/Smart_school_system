import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Avatar,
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
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { asArray, type Row } from '../shared';
import { commonIcons } from '../icons';
import { ListCard, useStudentTheme } from '../ui';

type RiskFilter = 'ALL' | 'AT_RISK' | 'AVERAGE' | 'TOP';

type StudentMarks = {
  test: number;
  mid: number;
  final: number;
  assignment: number;
  other: number;
  total: number;
};

type EvaluatedStudent = {
  student_id: number;
  student?: Row;
  marks: StudentMarks;
  total: number;
  average: number;
  letterGrade: string;
  isAtRisk: boolean;
  isTop: boolean;
  isAverage: boolean;
  riskLevel: 'HIGH_RISK' | 'MEDIUM_RISK' | 'ON_TRACK';
};

const emptyMarks = (): StudentMarks => ({ test: 0, mid: 0, final: 0, assignment: 0, other: 0, total: 0 });

function studentDisplayName(markData: EvaluatedStudent) {
  const student = markData.student;
  return student?.user?.full_name || student?.full_name || `Student #${markData.student_id}`;
}

function studentNumber(markData: EvaluatedStudent) {
  return markData.student?.student_number || `ID: ${markData.student_id}`;
}

function gradeTone(average: number): 'success' | 'info' | 'warning' | 'gold' | 'danger' {
  if (average >= 90) return 'success';
  if (average >= 80) return 'info';
  if (average >= 70) return 'warning';
  if (average >= 60) return 'gold';
  return 'danger';
}

function standingBadge(student: EvaluatedStudent) {
  if (student.isAtRisk) return <Badge tone="danger">⚠ At Risk</Badge>;
  if (student.isTop) return <Badge tone="success">★ Top</Badge>;
  return <Badge>On Track</Badge>;
}

function progressColor(colors: ReturnType<typeof useStudentTheme>['colors'], average: number) {
  if (average >= 80) return colors.success;
  if (average >= 60) return colors.warning;
  return colors.danger;
}

export function PerformanceSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL');

  const data = ctx.data;

  const evaluatedStudents = useMemo<EvaluatedStudent[]>(() => {
    const rawStudentList = asArray<Row>(data?.student_marks);
    const marksByStudent = new Map<number, StudentMarks>();
    for (const markData of rawStudentList) {
      const studentId = Number(markData?.student_id);
      if (!studentId) continue;
      marksByStudent.set(studentId, {
        test: Number(markData?.marks?.TEST) || 0,
        mid: Number(markData?.marks?.MID) || 0,
        final: Number(markData?.marks?.FINAL) || 0,
        assignment: Number(markData?.marks?.ASSIGNMENT) || 0,
        other: Number(markData?.marks?.OTHER) || 0,
        total: Number(markData?.total) || 0,
      });
    }
    return rawStudentList.map((markData) => {
      const studentId = Number(markData?.student_id);
      const marks = marksByStudent.get(studentId) || emptyMarks();
      const total = marks.total || 0;
      const average = total / 5;
      const letterGrade = average >= 90 ? 'A' : average >= 80 ? 'B' : average >= 70 ? 'C' : average >= 60 ? 'D' : 'F';
      const isAtRisk = total > 0 ? average < 60 || letterGrade === 'D' || letterGrade === 'F' : false;
      const isTop = average >= 80;
      const isAverage = !isAtRisk && !isTop;
      const riskLevel: EvaluatedStudent['riskLevel'] =
        average < 50 ? 'HIGH_RISK' : average < 60 ? 'MEDIUM_RISK' : 'ON_TRACK';
      return {
        student_id: studentId,
        student:
          markData?.student ??
          (ctx.students.find((s) => s.student_id === studentId) as Row | undefined),
        marks,
        total,
        average,
        letterGrade,
        isAtRisk,
        isTop,
        isAverage,
        riskLevel,
      };
    });
  }, [data, ctx.students]);

  const atRiskStudents = evaluatedStudents.filter((s) => s.isAtRisk);
  const topCount = evaluatedStudents.filter((s) => s.isTop).length;
  const averageCount = evaluatedStudents.filter((s) => s.isAverage).length;

  const displayedStudents = evaluatedStudents.filter((s) => {
    if (riskFilter === 'AT_RISK') return s.isAtRisk;
    if (riskFilter === 'TOP') return s.isTop;
    if (riskFilter === 'AVERAGE') return s.isAverage;
    return true;
  });

  const gradeDistribution = useMemo(() => {
    const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    for (const student of evaluatedStudents) {
      if (student.total > 0) counts[student.letterGrade] = (counts[student.letterGrade] || 0) + 1;
    }
    return (['A', 'B', 'C', 'D', 'F'] as const).map((grade) => ({
      grade,
      count: counts[grade],
      tone: gradeTone(grade === 'A' ? 95 : grade === 'B' ? 85 : grade === 'C' ? 75 : grade === 'D' ? 65 : 40),
    }));
  }, [evaluatedStudents]);

  const hasMarks = Boolean(data?.student_marks) && evaluatedStudents.length > 0;

  return (
    <View>
      <SectionHeader
        title="Performance Analytics"
        subtitle="Track student performance and class metrics"
      />

      {/* Metrics */}
      <View style={styles.metricGrid}>
        <StatCard
          label="Class Average"
          value={data?.average_grade ?? data?.average ?? 'N/A'}
          icon={commonIcons.chart}
          tint="primary"
        />
        <StatCard
          label="Top Performer"
          value={typeof data?.top_student === 'string' ? data.top_student : 'N/A'}
          icon={commonIcons.star}
          tint="gold"
        />
        <StatCard
          label="At Risk Students"
          value={atRiskStudents.length}
          icon={commonIcons.alert}
          tint="danger"
        />
        <StatCard
          label="Total Students"
          value={data?.total_students ?? evaluatedStudents.length}
          icon={commonIcons.users}
          tint="navy"
        />
        <StatCard
          label="Pass Rate"
          value={data?.pass_rate === undefined || data?.pass_rate === null ? 'N/A' : `${data.pass_rate}%`}
          icon={commonIcons.percent}
          tint="success"
        />
        <StatCard
          label="Assignments Graded"
          value={data?.assignments_graded ?? 0}
          icon={commonIcons.note}
          tint="warning"
        />
      </View>

      {/* Grade distribution */}
      {hasMarks ? (
        <Card style={{ marginBottom: 14 }}>
          <SectionHeader title="Grade Distribution" subtitle="Letter-grade counts across evaluated students" />
          <View style={{ gap: 10 }}>
            {gradeDistribution.map((item) => (
              <View key={item.grade} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>Grade {item.grade}</TText>
                  <TText style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{item.count} student{item.count === 1 ? '' : 's'}</TText>
                </View>
                <ProgressBar
                  value={evaluatedStudents.length ? (item.count / evaluatedStudents.length) * 100 : 0}
                  color={
                    item.tone === 'success'
                      ? colors.success
                      : item.tone === 'info'
                        ? colors.info
                        : item.tone === 'warning'
                          ? colors.warning
                          : item.tone === 'gold'
                            ? colors.gold
                            : colors.danger
                  }
                />
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* At-risk intervention alert */}
      {atRiskStudents.length > 0 ? (
        <ListCard style={{ borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: colors.dangerSoft,
                borderWidth: 1,
                borderColor: colors.dangerBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Icon {...commonIcons.alert} size={20} color={colors.danger} />
            </View>
            <View style={{ flex: 1 }}>
              <TText style={{ color: colors.danger, fontSize: 15, fontWeight: '800' }}>
                Academic Intervention Alert ({atRiskStudents.length} Students At Risk)
              </TText>
              <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2, lineHeight: 16 }}>
                Students with an overall average below 60% or failing marks (D/F) require immediate support.
              </TText>
            </View>
          </View>
          <View style={{ gap: 10 }}>
            {atRiskStudents.map((student) => (
              <View
                key={student.student_id}
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.dangerBorder,
                  padding: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}>
                <Avatar name={studentDisplayName(student)} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <TText numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                    {studentDisplayName(student)}
                  </TText>
                  <TText numberOfLines={1} style={{ color: colors.muted, fontSize: 11, fontFamily: 'monospace' }}>
                    {studentNumber(student)}
                  </TText>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 5, flexWrap: 'wrap' }}>
                    <Badge tone="danger">Avg: {student.average.toFixed(1)}% ({student.letterGrade})</Badge>
                    <TText style={{ color: colors.danger, fontSize: 11, fontWeight: '700', alignSelf: 'center' }}>
                      {student.average < 50 ? 'High Risk' : 'Moderate Risk'}
                    </TText>
                  </View>
                </View>
                <Button
                  label="Contact Parent"
                  variant="secondary"
                  onPress={() => ctx.navigate('messages')}
                  style={{ minHeight: 36, paddingHorizontal: 12 }}
                  labelStyle={{ fontSize: 11.5 }}
                />
              </View>
            ))}
          </View>
        </ListCard>
      ) : null}

      {/* Per-student performance */}
      {hasMarks ? (
        <Card>
          <SectionHeader
            title="Student Academic Performance"
            subtitle="Scores, letter grades, and standing"
            right={
              <Badge tone="neutral">
                {displayedStudents.length}/{evaluatedStudents.length}
              </Badge>
            }
          />
          <Chips
            options={[
              { id: 'ALL', label: `All (${evaluatedStudents.length})` },
              { id: 'AT_RISK', label: `⚠ At Risk (${atRiskStudents.length})` },
              { id: 'AVERAGE', label: `Average (${averageCount})` },
              { id: 'TOP', label: `Top (${topCount})` },
            ]}
            selected={riskFilter}
            onSelect={(id) => setRiskFilter(id as RiskFilter)}
          />
          {displayedStudents.length === 0 ? (
            <EmptyState
              icon={commonIcons.chart}
              title="No students match"
              message="No students fall into the selected standing filter."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {displayedStudents.map((student) => {
                const marks = student.marks;
                return (
                  <View
                    key={student.student_id}
                    style={{
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceAlt,
                      padding: 12,
                      gap: 10,
                    }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Avatar name={studentDisplayName(student)} size={38} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <TText numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                          {studentDisplayName(student)}
                        </TText>
                        <TText numberOfLines={1} style={{ color: colors.muted, fontSize: 11 }}>{studentNumber(student)}</TText>
                      </View>
                      {student.total > 0 ? (
                        <Badge tone={gradeTone(student.average)}>{student.letterGrade}</Badge>
                      ) : (
                        <TText style={{ color: colors.faint, fontSize: 12 }}>—</TText>
                      )}
                      {standingBadge(student)}
                    </View>
                    <View style={styles.markGrid}>
                      {(
                        [
                          ['Test', marks.test],
                          ['Mid', marks.mid],
                          ['Final', marks.final],
                          ['Assign', marks.assignment],
                          ['Other', marks.other],
                        ] as const
                      ).map(([label, value]) => (
                        <View key={label} style={styles.markCell}>
                          <TText style={{ color: colors.faint, fontSize: 10, fontWeight: '700' }}>{label}</TText>
                          <TText style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{value || 0}</TText>
                        </View>
                      ))}
                      <View style={styles.markCell}>
                        <TText style={{ color: colors.faint, fontSize: 10, fontWeight: '700' }}>Total</TText>
                        <TText style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
                          {student.total > 0 ? student.total.toFixed(1) : '—'}
                        </TText>
                      </View>
                    </View>
                    <View style={{ gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <TText style={{ color: colors.muted, fontSize: 11, fontWeight: '600' }}>Average</TText>
                        <TText style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                          {student.total > 0 ? `${student.average.toFixed(1)}%` : '—'}
                        </TText>
                      </View>
                      <ProgressBar
                        value={student.average}
                        color={progressColor(colors, student.average)}
                        height={6}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={commonIcons.chart}
            title="No performance data"
            message="Grades and marks for this class will appear here once recorded."
          />
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  markGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  markCell: {
    flexGrow: 1,
    flexBasis: '16%',
    minWidth: 52,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(148,163,196,0.16)',
    backgroundColor: 'rgba(148,163,196,0.08)',
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 1,
  },
});
